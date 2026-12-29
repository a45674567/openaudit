"""Two profiles exercise an acknowledged inventory list and its offline receipts."""
import base64, hashlib, json, os, secrets, shutil, subprocess
from tempfile import TemporaryDirectory
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from reportlab.pdfgen.canvas import Canvas

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(os.getenv("OA45_OUTPUT", tmp))
    root.mkdir(exist_ok=True)
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    staff, client = browser.new_page(), browser.new_page()
    errors = []
    for p in (staff, client):
        p.set_default_timeout(18000)
        p.on("pageerror", lambda error: errors.append(str(error)))

    def click(page, name):
        page.get_by_role("button", name=name, exact=True).click()

    def save(page, name, dest):
        with page.expect_download() as dl:
            click(page, name)
        dl.value.save_as(root / dest)

    staff.goto("http://127.0.0.1:4173/")
    staff.locator("mark").wait_for()
    click(staff, "Local workspace")
    eng = staff.locator("[name=id]").input_value()
    users = [dict(name=name, token=secrets.token_hex(24), role=role, engagements=[eng])
             for name, role in [("Alex", "preparer"), ("Sample Warehouse", "client")]]
    server = subprocess.Popen(["node", "server.mjs"], stdout=subprocess.PIPE,
        env=dict(os.environ, PORT="0", HOST="127.0.0.1", AUDIT_DB=":memory:",
            AUDIT_ORIGINS="http://127.0.0.1:4173", AUDIT_USERS=json.dumps(users),
            AUDIT_DATA_KEY=os.environ.get("AUDIT_DATA_KEY") or base64.b64encode(secrets.token_bytes(32)).decode()))
    try:
        url = "http://127.0.0.1:" + server.stdout.readline().decode().split()[-1]
        staff.locator("[name=url]").fill(url)
        staff.locator("[name=token]").fill(users[0]["token"])
        click(staff, "Connect and sync")
        staff.get_by_text("Synced").wait_for()
        click(staff, "Requests")
        staff.get_by_role("combobox", name="Request type").select_option("list")
        title = "Inventory count sheets"
        titles = staff.get_by_label("Document titles", exact=False)
        titles.fill(title+"\nInventory valuation schedule")
        save(staff, "Save list", "Inventory.json")
        template = json.loads((root / "Inventory.json").read_text())
        assert set(template) == {"format","titles"} and len(template["titles"]) == 2
        titles.fill("Replacement")
        staff.get_by_label("Load list").set_input_files(root / "Inventory.json")
        expect(titles).to_have_value("\n".join(template["titles"]))
        staff.locator("[name=recipient]").fill(users[1]["name"])
        staff.locator("[name=due]").fill("2027-07-10")
        staff.locator("[name=requireAcknowledgement]").check()
        click(staff, "Create request list")
        a = staff.get_by_role("region", name=title)
        b = client.get_by_role("region", name=title)
        a.get_by_text("Prepare reminder").click()
        click(a,"Log manual reminder")
        a.get_by_text("Logged by Alex", exact=False).wait_for()
        client.goto(url+"/#client")
        client.locator("[name=token]").fill(users[1]["token"])
        click(client, "View requests")
        b.get_by_text("Logged by Alex", exact=False).wait_for()
        client.get_by_label("Find requests").fill("sheets")
        expect(client.locator(".request-card")).to_have_count(1)
        b.get_by_text("Shared discussion", exact=False).click()
        b.locator("[name=text]").fill("Include both locations?")
        click(b, "Post message")
        b.get_by_text("Include both locations?").wait_for()
        click(staff, "Refresh")
        a.get_by_text("Shared discussion · 1").click()
        a.locator("[name=text]").fill("Yes, one file for each site.")
        click(a,"Post message")
        a.get_by_text("Yes, one file for each site.").wait_for()
        click(client,"Refresh")
        b.get_by_text("Yes, one file for each site.").wait_for()
        files = []
        for site in ["North", "South"]:
            path = root / (site+".pdf")
            canvas = Canvas(str(path))
            canvas.drawString(60,720,"Synthetic training only")
            canvas.drawString(60,660,"Inventory count sheet / "+site)
            canvas.drawString(60,610,"Stock A - 15 units")
            canvas.save()
            files.append(path)
        b.locator("[name=files]").set_input_files(files)
        b.locator("[name=signedBy]").fill(users[1]["name"])
        b.locator("[name=confirm]").check()
        click(b, "Acknowledge and upload")
        b.get_by_text("Acknowledged by Sample Warehouse").wait_for()
        click(staff,"Refresh")
        a.get_by_text("Files and receipt · 2").click()
        save(staff, "Save PDF 2 for inspection", "Inspection.pdf")
        assert (root / "Inspection.pdf").read_bytes() == files[1].read_bytes()
        (root / "Inspection.pdf").unlink()
        click(a,"Import into evidence")
        a.get_by_text("Accepted by Alex", exact=False).wait_for()
        click(client,"Refresh")
        b.get_by_text("Accepted by Alex", exact=False).wait_for()
        b.get_by_text("Files and receipt · 2").click()
        save(client,"Save receipt","Receipt.json")
        record = json.loads((root / "Receipt.json").read_text())["request"]
        assert record["acknowledgement"]["by"] == users[1]["name"]
        assert record["files"] == [dict(name=p.name,hash=hashlib.sha256(p.read_bytes()).hexdigest()) for p in files]
        assert not b.locator("[name=text]").count() and not b.locator("[name=files]").count()
        assert all(u["token"] not in json.dumps(record) for u in users)
        if os.getenv("OA45_OUTPUT"):
            b.screenshot(path=root / "Receipt.png")
        click(staff,"Export")
        save(staff,"Verified portable 2.0","Inventory.audit")
        for cmd in [["node","validate.mjs"],["python","specifications/portable.py"]]:
            subprocess.run([*cmd,str(root / "Inventory.audit")],check=True)
        import sys
        sys.path.insert(0, str(Path("specifications").resolve()))
        from portable import read, check_receipts
        log, blobs = read(root / "Inventory.audit")
        linked = [e for e in log if "org.openaudit.request-receipt" in e.get("extensions", {})]
        assert len(linked) == 2
        for e in linked:
            receipt = e["extensions"]["org.openaudit.request-receipt"]
            assert receipt["submission"] == record["submission"] and receipt["files"] == record["files"]
            assert "messages" not in receipt
            assert blobs["evidence/originals/"+e["target"]+".pdf"] in [p.read_bytes() for p in files]
        try:
            check_receipts(linked[:1])
        except ValueError:
            pass
        else:
            raise AssertionError("Incomplete client response accepted")
        assert not errors, errors
        print("Request lists, discussion, acknowledgement, inspection and accepted files passed")
    finally:
        server.terminate()
        server.wait()
        browser.close()

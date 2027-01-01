"""Offline purchase-cycle replay with independently mapped settlement records."""
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import json
import os
import shutil
import subprocess
from playwright.sync_api import expect, sync_playwright

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(os.getenv("OA79_OUTPUT", tmp))
    root.mkdir(exist_ok=True)
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    errors = []
    purchases = Path("examples/purchases.csv")
    settlements = Path("examples/purchase-settlements.csv")

    def fresh():
        p = browser.new_page(viewport={"width":1440,"height":980}, reduced_motion="reduce")
        p.set_default_timeout(15000)
        p.on("pageerror", lambda err: errors.append(str(err)))
        p.goto("http://127.0.0.1:4173")
        p.locator("mark").wait_for()
        p.wait_for_function("!!navigator.serviceWorker.controller")
        p.context.set_offline(True)
        p.get_by_role("button", name="Analytics", exact=True).click()
        p.locator("summary").filter(has_text="Cycle testing").click()
        return p

    def label(text):
        return page.get_by_label(text,exact=True)

    def click(text):
        page.get_by_role("button",name=text,exact=True).click()

    def wait(text):
        page.get_by_text(text,exact=False).first.wait_for()

    def expand(text):
        page.locator("summary").filter(has_text=text).first.click()

    def save(button,name):
        with page.expect_download() as d:
            click(button)
        d.value.save_as(root/name)

    def review(reason, support):
        page.locator(".cycleFollow [name=decision]").select_option("Explained")
        label("Evidence reference").fill(support)
        label("Follow-up reason").fill(reason)
        click("Record response")

    page = fresh()
    label("Join a second CSV listing").check()
    expand("Map listing B")
    label("Read listing B headings").set_input_files(settlements)
    for k,v in zip(["reference","party","stage","date","amount","sequence"],["Ref","Name","Step","Day","AUD","No"]):
        page.locator(".cycleDesk label").filter(has_text="Listing B · Map "+k).locator("select").select_option(v)
    page.get_by_label("Listing B date format").select_option("DMY")
    expand("Map listing B")
    label("Listing B CSV").set_input_files(settlements)
    label("Upper band AUD").fill("100")
    label("Remind on next visit after").fill("2026-07-01")
    label("Unflagged groups to sample").fill("1")
    label("Selection seed").fill("Inventory 2026")
    label("Repeat every (days)").fill("7")
    label("Run cycle CSV").set_input_files(purchases)
    wait("1 of 2 groups flagged")
    save("Export local job","Job.json")
    save("Export cycle results","Results.json")
    assert json.loads((root/"Job.json").read_text())==json.loads(Path("examples/purchase-join.json").read_text())
    subprocess.run(["node","analytics/cycle.mjs","-i",str(purchases),"-s",str(settlements),"-j",str(root/"Job.json"),"-o",tmp+"/run.json"],check=True)
    run = json.loads(Path(tmp+"/run.json").read_text())
    result = json.loads((root/"Results.json").read_text())
    for field in ["digest","job","analysis","queue","selected"]:
        assert result[field]==run[field]
    shade=page.locator(".cycleMeter span").evaluate("el=>getComputedStyle(el).backgroundColor")
    assert shade.startswith("rgb(") and len(set(shade[4:-1].split(", ")))==1
    assert page.locator(".cycleGroups th").first.evaluate("el=>getComputedStyle(el).whiteSpace==='nowrap'")
    page.locator(".ageBands").evaluate("el=>el.scrollIntoView({block:'center'})")
    if os.getenv("OA79_OUTPUT"):
        page.screenshot(path=root/"dashboard.png")
    page.locator(".ageBands button").first.click()
    wait("0 matching")
    expand("Follow-up · 3 pending")
    label("Find follow-up").fill("P01")
    wait("Sample · P01")
    label("Find follow-up").fill("")
    wait("Flagged group · P02")
    expect(page.locator(".cycleFollow table")).to_contain_text("B3")
    expect(page.get_by_role("button",name="Save findings draft")).to_be_disabled()
    page.locator(".cycleFollow [name=decision]").select_option("Escalated")
    page.locator(".cycleFollow input[type=file]").first.set_input_files(settlements)
    wait("Fingerprint ready")
    label("Follow-up reason").fill("AUD 10 remains open after the 1 June settlement. Request a subsequent payment record.")
    box=page.locator(".cycleFollow")
    box.evaluate("el=>el.scrollIntoView({block:'center'})")
    if os.getenv("OA79_OUTPUT"):
        page.screenshot(path=root/"follow-up.png")
    click("Record response")
    wait("Invoice missing 2")
    save("Download follow-up","Partial.json")
    page.close()

    page=fresh()
    label("Load cycle job").set_input_files(root/"Job.json")
    wait("Job loaded.")
    label("Listing B CSV").set_input_files(settlements)
    label("Run cycle CSV").set_input_files(purchases)
    expand("Follow-up · 3 pending")
    label("Resume follow-up").set_input_files(root/"Partial.json")
    wait("Restored 1 responses")
    review("Invoice 2 was cancelled. Confirmed on the synthetic register.","Training register 2")
    wait("Sample · P01")
    review("Order matches the two settlements totalling AUD 150.","A2 through A6")
    wait("0 pending · 1 escalated")
    save("Download follow-up","Responses.json")
    responses = json.loads((root/"Responses.json").read_text())
    assert responses["digest"]==run["digest"]
    assert responses["entries"][0]["evidence"]=="SHA-256 "+sha256(settlements.read_bytes()).hexdigest()
    checked=subprocess.run(["node","analytics/cycle.mjs","-i",str(purchases),"-s",str(settlements),"-j",str(root/"Job.json"),"--check-follow-up",str(root/"Responses.json"),"--expected",sha256((root/"Responses.json").read_bytes()).hexdigest()],capture_output=True,text=True,check=True)
    assert run["digest"] in checked.stdout and "1 escalated" in checked.stdout
    click("Save findings draft")
    wait("Findings saved")
    click("Export")
    save("Verified portable 2.0","Purchases.audit")
    with ZipFile(root/"Purchases.audit") as z:
        events=[json.loads(line) for line in z.read("audit-trail.jsonl").splitlines()]
    paper=next(e for e in events if "org.openaudit.cycle-job" in e.get("extensions",{}))
    assert paper["extensions"]["org.openaudit.cycle-job"]==run["job"]
    assert sha256((root/"Responses.json").read_bytes()).hexdigest() in paper["payload"]["procedure"]
    for tool in [["node","validate.mjs"],["python","specifications/portable.py"]]:
        subprocess.run([*tool,str(root/"Purchases.audit")],check=True)
    click("Reuse Purchases · 2026-06-30 · next 2026-07-01")
    label("Listing B CSV").set_input_files(settlements)
    label("Run cycle CSV").set_input_files({"name":"Changed.csv","buffer":purchases.read_bytes()+b"\n","mimeType":"text/csv"})
    expand("Follow-up · 3 pending")
    label("Resume follow-up").set_input_files(root/"Responses.json")
    wait("different run")
    page.set_viewport_size({"width":410,"height":820})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors,errors
    browser.close()
    print("Offline cycle mapping, sample, exception evidence, local replay, draft and changed-source rejection passed.")

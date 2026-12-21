"""Offline ASA 505 requests, direct and alternative evidence, review and interchange."""
from io import BytesIO
import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import openpyxl
from playwright.sync_api import sync_playwright
from reportlab.pdfgen.canvas import Canvas

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    errors = []

    def workspace():
        page = browser.new_page(viewport={"width": 1320, "height": 880})
        page.set_default_timeout(14000)
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.goto("http://127.0.0.1:4173")
        page.locator("mark").wait_for()
        page.wait_for_function("!!navigator.serviceWorker.controller")
        page.context.set_offline(True)
        return page

    def click(name):
        page.get_by_role("button", name=name, exact=True).click()

    def fill(name, value):
        page.locator("[name="+name+"]").fill(value)

    def select(name, value):
        page.locator("[name="+name+"]").select_option(value)

    def actor(name):
        click("Settings")
        fill("name", name)
        click("Save")

    def review():
        page.get_by_text("Another auditor", exact=False).wait_for()
        actor("Reviewer")
        fill("scope", "Checked recipient, request, evidence and follow-up")
        click("Approve revision")
        page.get_by_text("Reviewed by Reviewer", exact=False).wait_for()
        actor("Preparer")

    def export(name, path):
        click("Export")
        with page.expect_download() as download:
            click(name)
        download.value.save_as(Path(tmp)/path)
        return Path(tmp)/path

    def create(party, mode):
        click("New request")
        fill("party", party)
        fill("address", "finance@example.invalid")
        fill("replyTo", "audit@example.invalid")
        fill("book", "1250.60")
        fill("asOf", "2026-06-30")
        fill("due", "2026-07-10")
        fill("verification", "Recipient independently verified against directory")
        fill("selection", "Test existence and accuracy at year end")
        if mode == "Negative":
            select("side", "Creditor")
            select("mode", mode)
            fill("negativeBasis", "Low risk, effective controls and similar small balances. Few exceptions expected. Recipients routinely act.")
        click("Create request")
        with page.expect_download() as d:
            click("Download letter")
        path = Path(tmp)/(mode+".pdf")
        d.value.save_as(path)
        assert path.read_bytes().startswith(b"%PDF")
        if shutil.which("pdftotext"):
            text = subprocess.check_output(["pdftotext", path, "-"], text=True)
            assert party in text and mode+" balance confirmation" in text
            assert "1,250.60" in text and "audit@example.invalid" in text
            assert ("only if you disagree" in text) == (mode=="Negative")
        click("Record dispatch or outcome")
        fill("sent", "2026-07-01")
        fill("dispatch", "Auditor-controlled secure mail, receipt 45")
        click("Save progress")
        page.get_by_text("Awaiting reply", exact=True).first.wait_for()
        click("Update outcome")

    def upload(name, text):
        path = Path(tmp)/name
        pdf = Canvas(str(path))
        pdf.drawString(60,740,"Synthetic training record")
        pdf.drawString(60,700,text)
        pdf.showPage()
        pdf.drawString(60,740,"Supporting reconciliation details")
        pdf.drawString(60,700,"Transfer dated 30 June 2026, AUD 50.60")
        pdf.save()
        page.locator('.confirm input[type=file]').set_input_files(path)
        page.locator(".replyPdf canvas").wait_for()
        click("Close preview")

    page = workspace()
    actor("Preparer")
    click("Confirmations")
    create("Juniper Trading", "Positive")
    select("outcome", "Direct reply")
    fill("confirmed", "1200.00")
    fill("received", "2026-07-04")
    fill("reliability", "Direct written response from authorised controller. Validated by independent callback.")
    fill("conclusion", "Agreed to subsequent bank receipt")
    click("Submit outcome for review")
    page.get_by_role("alert").filter(has_text="direct written reply").wait_for()
    upload("reply.pdf", "Juniper Trading confirms AUD 1,200.00 outstanding at 30 June 2026.")
    page.get_by_label("Evidence page").fill("2")
    select("role", "Supporting")
    click("Link page")
    page.locator(".replyPdf canvas").wait_for()
    click("Close preview")
    click("Add reconciling item")
    fill("reason", "Payment in transit")
    fill("amount", "-50.59")
    click("Submit outcome for review")
    page.get_by_role("alert").filter(has_text="Reconcile the full difference").wait_for()
    fill("amount", "-50.60")
    click("Submit outcome for review")
    review()
    click("All confirmations")
    create("Coastal Supplies", "Negative")
    select("outcome", "No response")
    fill("followUp", "Reminder on 15 July. No reply.")
    fill("conclusion", "Subsequent payment agreed")
    click("Submit outcome for review")
    page.get_by_role("alert").filter(has_text="alternative procedures").wait_for()
    fill("alternatives", "Inspected post-year-end payment and goods received records")
    select("role", "Alternative")
    upload("payment.pdf", "Coastal Supplies, bank payment AUD 1,250.60, 17 July 2026")
    click("Submit outcome for review")
    review()
    click("Completion")
    page.get_by_text("Juniper Trading · Reviewed · Direct reply").wait_for()
    page.get_by_text("Coastal Supplies · Reviewed · No response").wait_for()
    with ZipFile(export("Excel evidence pack", "pack.zip")) as archive:
        book = openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))
        summary = {r[1]:r for r in list(book["Confirmations"].values)[1:]}
        assert summary["Juniper Trading"][20:24] == (1200, -50.6, -50.6, 0)
        assert summary["Coastal Supplies"][18:21] == ("No response", None, None)
        assert summary["Coastal Supplies"][29] == "Reviewer"
        assert book["Confirmation differences"]["D2"].value == -50.6
        links = book["Confirmation evidence"]
        assert links.max_row == 4
        for i in range(2,5):
            assert links[f"E{i}"].hyperlink.target in archive.namelist()
    package = export("Portable audit file", "confirmations.audit")
    with ZipFile(package) as archive:
        assert json.loads(archive.read("manifest.json"))["version"] == "1.6"
        assert len(json.loads(archive.read("confirmations/requests.json"))) == 2
        assert len(json.loads(archive.read("confirmations/outcomes.json"))) == 4
    copy = Path(tmp)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    subprocess.run(["node","validate.mjs",copy],check=True)
    page = workspace()
    click("Import")
    page.locator('input[accept=".audit"]').set_input_files(copy)
    page.locator("dialog").wait_for(state="hidden")
    click("Confirmations")
    page.get_by_label("Filter confirmations").select_option("Differences")
    assert page.locator(".confirm .doc").count()==1
    page.locator(".confirm .doc").filter(has_text="Juniper").click()
    page.locator(".confirm .doc").filter(has_text="p. 2").click()
    page.locator(".replyPdf canvas").wait_for()
    assert "2 / 2" in page.locator(".replyPdf").inner_text()
    click("Update outcome")
    fill("conclusion", "Rechecked subsequent receipt")
    click("Submit outcome for review")
    page.get_by_text("Another auditor", exact=False).wait_for()
    click("Completion")
    page.get_by_text("Resolve and independently review each external",exact=False).wait_for()
    click("Confirmations")
    click("New request")
    for key,value in dict(party="Māori 株式会社",address="client@example.invalid",replyTo="audit@example.invalid",
                          asOf="2026-06-30",due="2026-07-15",book="-123.45",
                          selection="Private audit rationale",verification="Independent callback").items():
        fill(key,value)
    click("Create request")
    with page.expect_download() as txt:
        click("Download letter")
    letter=txt.value.path().read_text(encoding="utf-8")
    assert "Māori 株式会社" in letter and "balance (reversed)" in letter and "amount due to you" in letter
    assert "Private audit rationale" not in letter and "Independent callback" not in letter
    assert not errors, errors
    print("Offline requests, evidence pages, signed reconciliation, non-response, review, exports and reopening passed")
    browser.close()

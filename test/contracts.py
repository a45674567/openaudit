"""Offline contract confirmation, review context, portable and Excel evidence."""
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import shutil
import subprocess
from zipfile import ZipFile
import openpyxl
from playwright.sync_api import sync_playwright, expect
from reportlab.pdfgen import canvas

with TemporaryDirectory() as folder, sync_playwright() as pw:
    root = Path(folder)
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    page = browser.new_page(viewport={"width":1440,"height":930})
    page.set_default_timeout(15000)
    page.goto("http://127.0.0.1:4173")
    page.locator("mark").wait_for()
    page.wait_for_function("!!navigator.serviceWorker.controller")
    page.context.set_offline(True)

    def click(name):
        page.get_by_role("button",name=name,exact=True).click()

    def export(name):
        click("Export")
        with page.expect_download() as download:
            click(name)
        return download.value.path()

    doc = root/"agreement.pdf"
    pdf = canvas.Canvas(str(doc))
    pdf.showPage()
    pdf.drawString(30,680,"Debt covenant requires annual reporting.")
    pdf.drawString(30,620,"This guarantee applies to a related party.")
    pdf.showPage()
    pdf.setPageRotation(90)
    pdf.drawString(30,410,"Upon termination")
    pdf.save()
    for i,(view,start,save) in enumerate([
        ("Litigation and claims","Start claims register","Save claims draft"),
        ("Laws and regulations","Start assessment","Save assessment draft")]):
        click(view)
        click(start)
        click("Document review")
        if i:
            click("Review agreement.pdf")
        else:
            page.locator(".contractReview input[type=file]").set_input_files(doc)
        page.get_by_text("Inspect manually",exact=False).wait_for()
        page.locator(".contractReview mark").wait_for()
        assert "1, 3" in page.locator(".contractReview > [role=status]").inner_text()
        expect(page.locator(".contractReview .tools [role=status] .oaAnnounce")).to_have_text("Page 2 of 3")
        assert page.get_by_label("Audit topic").input_value()=="Debt covenants"
        page.get_by_label("Audit relevance").fill("Check compliance before renewal")
        click("Confirm finding")
        click(save)
        click("View source paragraph")
        page.locator(".replyPdf mark").wait_for()
        assert "page 2" in page.locator(".assessment").inner_text()
    archive=export("Portable audit file")
    with ZipFile(archive) as z:
        assert json.loads(z.read("manifest.json"))["version"]=="1.21"
        assert len([p for p in z.namelist() if p.endswith(".pdf") and z.read(p)==doc.read_bytes()])==1
    subprocess.run(["python","specifications/portable.py",str(archive),"--write",str(root/"copy.audit")],check=True)
    subprocess.run(["node","validate.mjs",str(root/"copy.audit")],check=True)
    with ZipFile(export("Excel evidence pack")) as z:
        sheet=openpyxl.load_workbook(BytesIO(z.read("Working paper.xlsx")))["Contract findings"]
        assert sheet.max_row==3 and sheet["C2"].value=="Debt covenants" and sheet["G2"].hyperlink
    browser.close()
    print("Contract sources, two registers, coverage, 1.21 and Excel passed.")

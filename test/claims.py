"""Offline ASA 502 claims, Word enquiry, evidence links, review and reporting."""
import os
from io import BytesIO
import sys
import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from reportlab.pdfgen import canvas
from xml.etree import ElementTree
import openpyxl
from playwright.sync_api import sync_playwright

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    errors = []

    def workspace():
        page = browser.new_page(viewport={"width": 1300, "height": 870})
        page.set_default_timeout(15000)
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

    def actor(name):
        click("Settings")
        fill("name",name)
        click("Save")

    def export(name, path):
        click("Export")
        with page.expect_download() as download:
            click(name)
        download.value.save_as(Path(tmp)/path)
        return Path(tmp)/path

    def import_file(path):
        click("Import")
        page.locator('input[accept=".audit"]').set_input_files(path)
        page.locator("dialog").wait_for(state="hidden")

    def values(**fields):
        for key,value in fields.items():
            fill(key,value)

    def status(value):
        page.wait_for_function("v=>document.querySelector('.quality .riskStatus')?.textContent===v",arg=value)

    def select(key,value):
        page.locator("[name="+key+"]").select_option(value)

    source=Path(tmp)/"base.audit"
    if len(sys.argv)>1:
        source=Path(sys.argv[1])
    else:
        subprocess.run(["node","--input-type=module","-e","""
            import {qualityFixture} from './test/quality-fixture.ts';
            import {snapshot} from './src/archive.ts';
            import {writeFileSync} from 'node:fs';
            writeFileSync(process.argv[1],await snapshot((await qualityFixture()).work));
            """,str(source)],check=True)
    page=workspace()
    import_file(source)
    sample=os.environ.get("OPENAUDIT_CLAIMS_SAMPLE")
    actor("Taylor")
    click("Workpapers")
    click("New workpaper")
    page.get_by_label("Procedure template").select_option(label="ASA 502 · Litigation and claims")
    values(risk="Incomplete identification and measurement of legal claims.",
           result="Reviewed legal expenses, minutes and simulated correspondence. Compared management and counsel estimates.",
           conclusion="The illustrative provision reflects the assessed settlement and costs.")
    click("Submit for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    actor("Morgan")
    fill("scope","Reviewed the underlying evidence and calculation.")
    click("Approve revision")
    page.get_by_text("Reviewed by Morgan",exact=False).wait_for()
    actor("Taylor")


    click("Litigation and claims")
    click("Start claims register")
    assert page.locator("[name=periodEnd]").input_value()=="2026-06-30"
    assert page.locator("[name=reportDate]").input_value()=="2026-09-10"
    values(enquiries="Discussed outstanding matters with the directors and finance team.",
           minutes="Read board minutes and the simulated North & Co correspondence.",
           expenses="Tested the legal expense ledger against invoices and the firm list.",
           strategy="Seek direct confirmation on the contract dispute. No other material claims indicated.")
    click("Claims")
    click("Add claim")
    values(title="Warehouse contract dispute",management="Settlement likely. Estimated cost including fees is AUD 18,421.50.",
           exposure="25000",assessment="Internal comparison of advice with the contract and minutes.",
           disclosure="Training schedule C1 and policy note 8.")
    page.locator("[name=risk]").check()
    select("treatment","Provision")
    fill("provision","18421.50")
    click("Submit for review")
    page.get_by_role("alert").filter(has_text="external enquiry").wait_for()
    click("Legal enquiries")
    fill("replyTo","Banksia Audit, 1 Sample Street, Sydney NSW")
    click("Add enquiry")
    values(counsel="North & Co",address="2 Example Street, Sydney NSW",sent="2026-08-25",due="2026-09-04",
           dispatch="Internal dispatch log 36. Directors prepared and authorised the letter. Auditor checked the address and controlled dispatch.")
    page.locator("[name=include0]").check()
    click("Submit for review")
    page.get_by_role("alert").filter(has_text="outstanding enquiry").wait_for()
    click("Save claims draft")
    status("Draft")
    letter=Path(tmp)/"letter.docx"
    with page.expect_download() as d:
        click("Download Word enquiry")
    d.value.save_as(letter)
    with ZipFile(letter) as z:
        text=" ".join(ElementTree.fromstring(z.read("word/document.xml")).itertext())
        assert "North & Co" in text and "Warehouse contract dispute" in text and "18,421.50" in text
        assert "Internal" not in text and "Training schedule" not in text
    click("Revise claims")
    click("Legal enquiries")
    select("outcome","Response received")
    pdf=Path(tmp)/"simulated-counsel.pdf"
    doc=canvas.Canvas(str(pdf))
    doc.drawString(60,770,"Synthetic response from North & Co to Banksia Audit / Training only")
    doc.drawString(60,730,"As at 3 September 2026. See page two for the simulated evaluation.")
    doc.showPage()
    doc.drawString(60,770,"Warehouse contract dispute / Synthetic example")
    doc.drawString(60,730,"We concur with management's estimated cost of AUD 18,421.50 including fees.")
    doc.drawString(60,700,"No additional matters came to our attention in this exercise.")
    doc.save()
    page.locator('input[accept=".pdf"]').set_input_files(pdf)
    values(asAt="2026-09-03",received="2026-09-04",page="3",
           assessment="Compared direct response with prior correspondence, address and engagement records.")
    select("disagreement","No material disagreement")
    select("result","Sufficient evidence")
    click("Save claims draft")
    page.get_by_role("alert").filter(has_text="document or page").wait_for()
    fill("page","2")
    click("Inspect page")
    page.locator(".replyPdf canvas").wait_for()
    click("Close response")
    page.set_viewport_size({"width":390,"height":780})
    assert page.locator(".content").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    page.set_viewport_size({"width":1300,"height":870})
    click("Conclusion")
    values(updateDate="2026-09-10",update="Directors confirmed no further matters or referrals since 25 August.",
           request="Separate simulated request R-502. Directors confirmed completeness and accounting on 10 September.",
           conclusion="No outstanding evidence limitation. Synthetic amounts illustrate the register only.")
    paper=page.locator("[name=paper] option").filter(has_text="Litigation and claims")
    select("paper",paper.get_attribute("value"))
    click("Submit for review")
    status("Awaiting review")
    actor("Morgan")
    fill("scope","Checked completeness, counsel reply, provision and subsequent enquiries.")
    click("Approve revision")
    status("Reviewed")
    if sample:
        page.locator(".content").evaluate("e=>e.scrollTop=0")
        page.screenshot(path=sample+"-claims.png")
    click("Reporting")
    page.get_by_text("Reassess",exact=True).wait_for()
    click("Revise report")
    click("Refresh sources")
    click("Submit report for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    actor("Taylor")
    fill("scope","Inspected the report date, periods and litigation assessment.")
    click("Approve revision")
    page.locator(".reporting .riskStatus").get_by_text("Reviewed",exact=True).wait_for()
    package=export("Portable audit file","claims.audit")
    with ZipFile(package) as archive:
        assert json.loads(archive.read("manifest.json"))["version"]=="1.16"
        versions=json.loads(archive.read("workpapers/claims.json"))
        assert len(versions)==2
        records=[json.loads(line) for line in archive.read("audit-trail.jsonl").splitlines()]
        assert [r['payload'] for r in records if r['payload']['kind']=='report'][-1]['claims']==versions[-1]
    excel=export("Excel evidence pack","written.zip")
    with ZipFile(excel) as archive:
        book=openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))


        assert book["Litigation and claims"]["B2"].value=="Reviewed"
        assert book["Litigation and claims"]["F2"].value=="18421.50"
        assert book["Claims"]["I2"].value=="18421.50"
        assert book["Legal enquiries"]["F2"].value==book["Claims"]["B2"].value
        assert book["Legal enquiries"]["N2"].value==2
        assert archive.read(book["Legal enquiries"]["L2"].hyperlink.target)==pdf.read_bytes()
    copy=Path(tmp)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    subprocess.run(["node","validate.mjs",copy],check=True)
    page=workspace()
    import_file(copy)
    click("Litigation and claims")
    status("Reviewed")


    click("View simulated-counsel.pdf · page 2")
    page.locator(".replyPdf canvas").wait_for()
    if sample:
        shutil.copyfile(package,sample+"-synthetic.audit")
        shutil.copyfile(excel,sample+"-excel.zip")
        shutil.copyfile(letter,sample+"-enquiry.docx")
    assert not errors,errors
    browser.close()
    print("ASA 502 claims, enquiry, response, review, reporting, Excel and portable 1.16 passed.")

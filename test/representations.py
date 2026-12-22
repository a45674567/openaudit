"""Offline letter, response tracking, page evidence, review and reporting."""
import os
from io import BytesIO
import sys
import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from xml.etree import ElementTree
from reportlab.pdfgen import canvas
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
    sample=os.environ.get("OPENAUDIT_REP_SAMPLE")
    actor("Taylor")
    click("Workpapers")
    click("New workpaper")
    page.get_by_label("Procedure template").select_option(label="ASA 580 · Written representations")
    values(risk="Incomplete information and omitted dealings.",
           result="Inspected the simulated letter against board minutes, legal responses and the sales and purchases cut-off tests.",
           conclusion="Letter corroborates the work performed for the training exercise.")
    click("Submit for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    actor("Morgan")
    fill("scope","Reviewed the corroboration and transaction cut-off tests.")
    click("Approve revision")
    page.get_by_text("Reviewed by Morgan",exact=False).wait_for()
    actor("Taylor")
    click("Representations")
    click("Prepare letter")
    values(auditor="Banksia & Co Audit",management="Casey Bell, Director\nRobin Wu, Finance Director",
           periods="Annual financial report for the year ended 30 June 2026 and comparative information for 2025")
    assert page.locator("[name=reportDate]").input_value()=="2026-09-10"
    assert page.locator("[name=periodEnd]").input_value()=="2026-06-30"
    page.locator("[name=starter]").select_option(label="ASA 550")
    click("Responses")
    values(sent="2026-09-02",dispatch="Internal dispatch record 22",followUp="Reminder on 8 September")
    click("Save letter draft")
    status("Draft")
    page.get_by_text("4 of 4",exact=True).wait_for()
    letter=Path(tmp)/"letter.docx"
    with page.expect_download() as d:
        click("Download Word draft")
    d.value.save_as(letter)
    with ZipFile(letter) as archive:
        raw=archive.read("word/document.xml")
        text=" ".join(ElementTree.fromstring(raw).itertext())
        assert "Banksia & Co Audit" in text and "known related parties" in text
        assert "dispatch record" not in text and "Reminder" not in text
    click("Revise letter")
    click("Responses")
    pdf=Path(tmp)/"training-response.pdf"
    c=canvas.Canvas(str(pdf))
    c.drawString(65,785,"Synthetic management representation letter / Training only")
    c.drawString(65,750,"To Banksia & Co Audit")
    c.drawString(65,725,"Financial report for the year ended 30 June 2026 and 2025 comparatives.")
    c.drawString(65,690,"We have prepared the report under the agreed framework and statutory requirements.")
    c.drawString(65,663,"We have provided all relevant information and access under the agreed terms.")
    c.drawString(65,636,"We have recorded all transactions and reflected them in the report.")
    c.showPage()
    c.drawString(65,785,"Synthetic response / page 2")
    c.drawString(65,735,"We disclosed all known related parties, relationships and transactions.")
    c.drawString(65,708,"These are appropriately accounted for and disclosed under the reporting framework.")
    c.drawString(65,660,"Simulated signatories / Casey Bell and Robin Wu / 10 September 2026")
    c.save()
    page.locator('input[accept=".pdf"]').set_input_files(pdf)
    values(signed0="2026-09-11",received0="2026-09-11",signers0="Casey Bell and Robin Wu, directors",
           basis0="Checked simulated signers and addressee against engagement terms.")
    click("Submit for review")
    page.get_by_role("alert").filter(has_text="Resolve pending").wait_for()
    for i,note in enumerate(["Compared to engagement terms and board approval.",
                             "Inspected request log and external legal responses.",
                             "Traced selected sales and purchases to the ledger.",
                             "Compared director declarations and minutes to note 12."]):
        select("status"+str(i),"Provided")
        page.locator("[name=source"+str(i)+"]").select_option(index=1)
        fill("assessment"+str(i),note)
    fill("page3","2")
    click("Submit for review")
    page.get_by_role("alert").filter(has_text="Check response dates").wait_for()
    values(signed0="2026-09-10",received0="2026-09-10")
    page.locator(".repItem").last.get_by_text("Inspect page").click()
    page.locator(".replyPdf canvas").wait_for()
    click("Close evidence")
    click("Evaluation")
    values(authority="Both directors responsible for the report and familiar with operations.",
           terms="Compared each responsibility to the engagement letter.",
           other="Considered related parties and additional requirements separately. Illustrative scope.",
           timing="Dated on the proposed report date and covers both periods.",
           reliability="Compared with board records. No unresolved inconsistencies in this exercise.",
           implications="No evidence limitation identified from these responses.",
           conclusion="Read together with the reviewed workpaper. Synthetic training only.")
    select("integrity","No unresolved integrity concern")
    paper=page.locator("[name=paper] option").filter(has_text="Written representations")
    select("paper",paper.get_attribute("value"))
    click("Submit for review")
    status("Awaiting review")
    actor("Morgan")
    fill("scope","Inspected both pages, signers, dates, corroboration and evaluation.")
    click("Approve revision")
    status("Reviewed")
    page.set_viewport_size({"width":390,"height":780})
    assert page.locator(".content").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    page.set_viewport_size({"width":1300,"height":870})
    if sample:
        page.locator(".content").evaluate("e=>e.scrollTop=0")
        page.screenshot(path=sample+"-representations.png")
    click("Reporting")
    page.get_by_text("Reassess",exact=True).wait_for()
    click("Revise report")
    click("Refresh sources")
    click("Submit report for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    actor("Taylor")
    fill("scope","Inspected the report date, periods and response assessment.")
    click("Approve revision")
    page.locator(".reporting .riskStatus").get_by_text("Reviewed",exact=True).wait_for()
    package=export("Portable audit file","written.audit")
    with ZipFile(package) as archive:
        assert json.loads(archive.read("manifest.json"))["version"]=="1.14"
        versions=json.loads(archive.read("reporting/representations.json"))
        assert len(versions)==2
        records=[json.loads(line) for line in archive.read("audit-trail.jsonl").splitlines()]
        assert [r['payload'] for r in records if r['payload']['kind']=='report'][-1]['representations']==versions[-1]
    excel=export("Excel evidence pack","written.zip")
    with ZipFile(excel) as archive:
        book=openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))
        assert book["Representations"]["B2"].value=="Reviewed"
        assert book["Representation items"]["F5"].value==2
        assert book["Representation evidence"]["D2"].value==pdf.name
        assert archive.read(book["Representation evidence"]["C2"].hyperlink.target)==pdf.read_bytes()
    copy=Path(tmp)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    subprocess.run(["node","validate.mjs",copy],check=True)
    page=workspace()
    import_file(copy)
    click("Representations")
    status("Reviewed")
    page.locator(".reps article summary").filter(has_text="ASA 550").click()
    click("View training-response.pdf · page 2")
    page.locator(".replyPdf canvas").wait_for()
    if sample:
        shutil.copyfile(package,sample+"-synthetic.audit")
        shutil.copyfile(excel,sample+"-excel.zip")
        shutil.copyfile(letter,sample+"-letter.docx")
    assert not errors,errors
    browser.close()
    print("Management letter, outstanding items, signed pages, review, reporting and portable 1.14 passed.")

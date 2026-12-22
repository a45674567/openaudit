"""Offline ASA 402 and 520 through workpapers, assurance PDFs, reporting and restore."""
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
    sample=os.environ.get("OPENAUDIT_PROCEDURES_SAMPLE")

    def paper(template, risk, result, conclusion):
        actor("Taylor")
        click("Workpapers")
        click("New workpaper")
        page.get_by_label("Procedure template").select_option(label=template)
        values(risk=risk,result=result,conclusion=conclusion)
        click("Submit for review")
        page.get_by_text("Another auditor",exact=False).wait_for()
        actor("Morgan")
        fill("scope","Checked the procedure, results and supporting references.")
        click("Approve revision")
        page.get_by_text("Reviewed by Morgan",exact=False).first.wait_for()
        actor("Taylor")

    def support(name):
        option=page.locator("[name=paper] option").filter(has_text=name)
        select("paper",option.get_attribute("value"))

    def approve(scope):
        click("Submit for review")
        status("Awaiting review")
        actor("Morgan")
        fill("scope",scope)
        click("Approve revision")
        status("Reviewed")

    paper("ASA 402 · Service organisations","Payroll file changes may lack authorisation.",
          "Read the simulated Type 2 report, traced June runs and checked supervisor approvals.",
          "No exception in the selected control tests.")
    click("Service organisations")
    click("Start service register")
    assert page.locator("[name=periodEnd]").input_value()=="2026-06-30"
    fill("periodStart","2025-07-01")
    click("Add organisation")
    values(provider="River Payroll",scope="Processes wages from approved monthly inputs under the payroll contract.",
           risks="Payroll accuracy and occurrence. Changes could bypass approval.",
           controls="Traced approved changes to the bank release. Supervisor review is in place.",
           understanding="Walkthrough and review of the agreement.")
    select("reportType","Type 1")
    assert "Type 2 report" not in page.locator("[name=route]").inner_text()
    select("reportType","Type 2")
    values(start="2025-07-01",end="2026-05-31",issued="2026-07-10",
           credentials="Assessed the fictional auditor’s qualifications and independence and considered ASAE 3402.",
           coverage="Payroll master file and processing controls through May.",
           complementary="Reperformed approvals of user changes and bank release checks.",
           subservice="No relevant excluded subservices identified in the simulation.",
           testing="Inspected tests of changes and access rights. No deviations reported.",
           response="Recalculated selected employee payments against authorised rates.",
           enquiries="Finance director reported no fraud, breaches or outstanding misstatements on 4 September.",
           impact="Use the tested controls with June work. No additional reporting effect.",
           conclusion="Sufficient evidence for the payroll controls tested in this exercise.")
    select("route","Type 2 report")
    select("evidence","Sufficient")
    support("Service organisations")
    pdf=Path(tmp)/"training-payroll.pdf"
    doc=canvas.Canvas(str(pdf))
    doc.drawString(50,785,"Synthetic training data / River Payroll / Type 2 report / 10 July 2026")
    doc.drawString(50,749,"Period tested 1 July 2025 to 31 May 2026. June excluded.")
    doc.drawString(50,710,"Master file changes and access rights tested. No simulated deviations.")
    doc.save()
    page.locator('input[accept=".pdf"]').set_input_files(pdf)
    click("View training-payroll.pdf")
    page.locator(".replyPdf canvas").wait_for()
    click("Close report")
    click("Submit for review")
    page.get_by_role("alert").filter(has_text="uncovered").wait_for()
    fill("bridge","Tested changes and reconciled the June pay run to the approved bank release.")
    click("Save draft")
    status("Draft")
    click("Revise services")
    page.get_by_text("Closing period uncovered",exact=True).wait_for()
    approve("Reviewed the Type 2 period, complementary controls, June bridge work and management enquiry.")
    if sample:
        page.locator(".content").evaluate("e=>e.scrollTop=0")
        page.screenshot(path=sample+"-services.png")

    paper("ASA 520 · Analytical procedures","Unexpected changes in staff costs.",
          "Compared a simulated monthly payroll to approved salaries and traced a one-off allowance.",
          "The difference was explained by the allowance.")
    click("Analytical procedures")
    click("Start analytical procedures")
    click("Add comparison")
    select("purpose","Both")
    values(performed="2026-09-08",area="Monthly payroll expense · Accuracy",
           suitability="Contracted monthly salaries are predictable. Examine exceptions separately.",
           reliability="Checked the approved employee list against signed contracts.",
           basis="Sum of fixed rates for the selected month. No staff changes were expected.",
           tolerance="Small posting adjustments only, below performance materiality.",
           source="Simulated June payroll ledger P4",expected="4800.00",limit="10",actual="4810.01",
           result="Allowance agreed to the approval and payroll records.",
           conclusion="The simulated movement is consistent with the entity’s operations.")
    support("Analytical procedures")
    page.get_by_text("Difference · AUD 10.01",exact=True).wait_for()
    click("Submit for review")
    page.get_by_role("alert").filter(has_text="Investigate").wait_for()
    values(enquiry="The controller explained a one-off allowance on 8 September.",
           corroboration="Inspected supervisor approval and traced the allowance through the payroll file.")
    page.set_viewport_size({"width":390,"height":780})
    assert page.locator(".content").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    page.set_viewport_size({"width":1300,"height":870})
    approve("Recomputed the expectation, checked threshold and corroboration and evaluated consistency.")
    if sample:
        page.locator(".content").evaluate("e=>e.scrollTop=0")
        page.screenshot(path=sample+"-procedures.png")
    click("Reporting")
    page.get_by_text("Reassess",exact=True).wait_for()
    click("Revise report")
    click("Refresh sources")
    click("Submit report for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    actor("Taylor")
    fill("scope","Checked the additional evidence, current revisions and reporting effects.")
    click("Approve revision")
    page.locator(".reporting .riskStatus").get_by_text("Reviewed",exact=True).wait_for()
    package=export("Portable audit file","procedures.audit")
    with ZipFile(package) as archive:
        assert json.loads(archive.read("manifest.json"))["version"]=="1.20"
        records=[json.loads(line) for line in archive.read("audit-trail.jsonl").splitlines()]
        report=[r['payload'] for r in records if r['payload']['kind']=='report'][-1]
        assert report['services']==json.loads(archive.read("planning/services.json"))[-1]
        assert report['procedures']==json.loads(archive.read("workpapers/analytical-procedures.json"))[-1]
    excel=export("Excel evidence pack","working.zip")
    with ZipFile(excel) as archive:
        book=openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))
        assert book["Procedure reviews"]["B2"].value==book["Procedure reviews"]["B3"].value=="Reviewed"
        assert archive.read(book["Service organisations"]["J2"].hyperlink.target)==pdf.read_bytes()
        assert book["Analytical procedures"]["H2"].value=="10.01"
        assert book["Analytical procedures"]["K2"].value is True
    copy=Path(tmp)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    subprocess.run(["node","validate.mjs",copy],check=True)
    page=workspace()
    import_file(copy)
    click("Analytical procedures")
    status("Reviewed")
    click("Service organisations")
    status("Reviewed")
    click("View training-payroll.pdf")
    page.locator(".replyPdf canvas").wait_for()
    if sample:
        shutil.copyfile(package,sample+"-synthetic.audit")
    assert not errors,errors
    browser.close()
    print("Offline service reports, analytical procedures, Excel and portable 1.20 passed.")

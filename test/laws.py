"""Offline ASA 250 assessment, governance, reporting and round trip."""
import os
from io import BytesIO
import sys
import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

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
    sample=os.environ.get("OPENAUDIT_LAWS_SAMPLE")
    actor("Taylor")
    click("Workpapers")
    click("New workpaper")
    page.get_by_label("Procedure template").select_option(label="ASA 250 · Laws and regulations")
    values(risk="Potential penalties from late renewal of a trading permit.",
           result="Read the simulated permit and regulator response, inspected board minutes and checked subsequent payments.",
           conclusion="Permit remains in force. No penalty or other financial effect identified in this exercise.")
    click("Submit for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    actor("Morgan")
    fill("scope","Reviewed renewal dates and the simulated regulator response.")
    click("Approve revision")
    page.get_by_text("Reviewed by Morgan",exact=False).wait_for()
    actor("Taylor")

    click("Laws and regulations")
    click("Start assessment")
    assert page.locator("[name=periodEnd]").input_value()=="2026-06-30"
    assert page.locator("[name=reportDate]").input_value()=="2026-09-10"
    values(framework="Trading permits and payroll tax",
           controls="The finance team maintains a calendar of obligations. The board reviews exceptions monthly.",
           enquiries="Asked the finance director and board chair about known and suspected breaches.",
           correspondence="Read renewal notices and the simulated regulator response dated 7 July.")
    click("Obligations")
    click("Add obligation")
    values(law0="Payroll tax",exposure0="Payroll expense and accruals",testing0="Recalculated the June return and agreed payment.")
    click("Add obligation")
    select("category1","Other relevant law")
    values(law1="Trading permit",exposure1="Suspension or fines",testing1="Compared renewal dates to correspondence.")
    click("Investigations")
    click("Add matter")
    page.locator("[name=obligation]").select_option(label="Trading permit")
    values(facts="The June renewal application was lodged two days late.",owner="Taylor",found="2026-07-01",due="2026-07-15")
    click("Submit for review")
    page.get_by_role("alert").filter(has_text="Complete the investigation").wait_for()
    click("Save assessment draft")
    status("Draft")
    click("Revise assessment")
    click("Investigations")
    select("stage","Identified")
    select("effect","No material effect")
    select("governance","Communicated")
    select("external","No external report")
    select("escalation","No involvement suspected")
    values(procedures="Inspected the new permit and July letter. The authority confirmed continuity and no fine.",
           impact="No disruption, penalty or material disclosure issue identified.",
           discussion="Finance director on 2 July. Updated the reminders.",
           communicated="2026-06-25",record="Board chair acknowledged the late lodgement and action plan.",
           advice="Considered the written response and the need for counsel. No escalation needed in this exercise.",
           decision="Assessed the fictional terms and ethical duties. No further report by the auditor indicated.",
           implications="Revisited completeness of other renewals. No contrary evidence or change to the draft opinion.")
    click("Submit for review")
    page.get_by_role("alert").filter(has_text="communication dates").wait_for()
    fill("communicated","2026-07-08")
    page.set_viewport_size({"width":390,"height":780})
    assert page.locator(".content").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    page.set_viewport_size({"width":1300,"height":870})
    click("Conclusion")
    values(request="Separate simulated request of 2 September. Directors confirmed disclosure in a 10 September reply, reference R-25.",
           conclusion="The late renewal had no material financial effect. No further matters came to our attention in this exercise.")
    paper=page.locator("[name=paper] option").filter(has_text="Laws and regulations")
    select("paper",paper.get_attribute("value"))
    click("Submit for review")
    status("Awaiting review")
    actor("Morgan")
    fill("scope","Reviewed both obligations, the investigation, communications and opinion assessment.")
    click("Approve revision")
    status("Reviewed")
    if sample:
        page.locator(".content").evaluate("e=>e.scrollTop=0")
        page.screenshot(path=sample+"-laws.png")
    click("Reporting")
    page.get_by_text("Reassess",exact=True).wait_for()
    click("Revise report")
    click("Refresh sources")
    click("Submit report for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    actor("Taylor")
    fill("scope","Inspected the report date, periods and compliance assessment.")
    click("Approve revision")
    page.locator(".reporting .riskStatus").get_by_text("Reviewed",exact=True).wait_for()
    package=export("Portable audit file","laws.audit")
    with ZipFile(package) as archive:
        assert json.loads(archive.read("manifest.json"))["version"]=="1.15"
        versions=json.loads(archive.read("planning/laws.json"))
        assert len(versions)==2
        records=[json.loads(line) for line in archive.read("audit-trail.jsonl").splitlines()]
        assert [r['payload'] for r in records if r['payload']['kind']=='report'][-1]['laws']==versions[-1]
    excel=export("Excel evidence pack","written.zip")
    with ZipFile(excel) as archive:
        book=openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))

        assert book["Laws and regulations"]["B2"].value=="Reviewed"
        assert book["Obligations"]["C3"].value=="Trading permit"
        assert book["Investigations"]["C2"].value==book["Obligations"]["B3"].value
        assert book["Investigations"]["E2"].value=="Identified"
        assert book["Investigations"]["N2"].value=="No external report"
    copy=Path(tmp)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    subprocess.run(["node","validate.mjs",copy],check=True)
    page=workspace()
    import_file(copy)
    click("Laws and regulations")
    status("Reviewed")

    page.locator(".laws article summary").filter(has_text="Identified").click()
    page.get_by_text("Board chair acknowledged",exact=False).wait_for()
    if sample:
        shutil.copyfile(package,sample+"-synthetic.audit")
        shutil.copyfile(excel,sample+"-excel.zip")
    assert not errors,errors
    browser.close()
    print("ASA 250 investigation, review, reporting, Excel and portable 1.15 passed.")

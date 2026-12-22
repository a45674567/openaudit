"""Offline related party mapping, matching, independent review and carry-forward."""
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
            import {event,uuid} from './src/core.ts';
            const {work,eng}=await qualityFixture();
            work.push(event(eng,{kind:"row",value:{source:"purchases.csv",line:10,supplier:"Apex Advisory",invoice:"INV-1024",date:"2026-06-10",currency:"AUD",description:"Professional services",cents:550000}},uuid(),[],"Alex"));
            const row=work.at(-1).payload.value;
            for(let i=0;i<100;i++)work.push(event(eng,{kind:"row",value:{...row,source:"another.csv",line:i+2,supplier:"Other vendor",invoice:"TEST-"+i}},uuid(),[],"Alex"));
            writeFileSync(process.argv[1],await snapshot(work));
            """,str(source)],check=True)
    page=workspace()
    import_file(source)
    sample=os.environ.get('OPENAUDIT_RELATED_SAMPLE')
    actor("Taylor")
    click("Workpapers")
    click("New workpaper")
    page.get_by_label("Procedure template").select_option(label="ASA 550 · Related parties")
    values(risk="Unrecorded transactions with a director-controlled supplier.",
           result="Training data. Inspected declarations, minutes, contracts and the Apex invoice. Compared third-party terms.",
           conclusion="Include services and credit in the related party disclosure review.")
    click("Submit for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    actor("Morgan")
    fill("scope","Reviewed identification procedures and contracts against the synthetic records.")
    click("Approve revision")
    page.get_by_text("Reviewed by Morgan",exact=False).wait_for()
    actor("Taylor")
    click("Related parties")
    click("Start register")
    click("Add party")
    values(partyName="Casey Bell",basis="Director since July. Agreed to appointment minutes.")
    select("nature","Key management")
    click("Add party")
    values(partyName="Apex Advisory Pty Ltd",aliases="APEX-ADVISORY",
           basis="Director controls voting rights per the synthetic ownership register.")
    page.locator("[name=via]").select_option(index=1)
    select("nature","Controlled by")
    select("origin","Previously undisclosed")
    fill("partyResponse","Informed the team. Challenged the missing declaration, assessed fraud risk and extended the search to company and director accounts.")
    click("Save register draft")
    status("Draft")
    click("Revise register")
    click("Assessment")
    def link(label):
        element=page.get_by_label(label)
        element.select_option(element.locator("option").filter(has_text="Related parties").get_attribute("value"))
    link("Assessment workpaper")
    values(enquiry="Obtained revised director and management declarations. Checked changes from prior year.",
           controls="Director interests omitted from vendor onboarding. Discussed deficiency with the chair.",
           inspection="Inspected minutes, bank and legal responses and supplier master records.",
           fraud="Team considered dominant influence, fee inflation and management override.",
           scope="Screened supplier listing. Inspected non-cash arrangements and subsequent credit notes separately.",
           disclosure="Agreed outstanding balance, services and director relationship to draft note 12.",
           representations="Revised representations obtained on completeness and disclosure.",
           governance="Discussed initial omission and revised disclosures with the board.",
           conclusion="Synthetic exercise. Revisit the proposed opinion and engagement quality clearance.")
    click("Submit for review")
    page.get_by_role("alert").filter(has_text="Resolve every supplier").wait_for()
    click("Transactions")
    page.locator(".related button.doc").filter(has_text="INV-1024").click()
    select("result","Ordinary")
    fill("finding","Inspected the services agreement and delivery evidence. Monthly billing in line with the approved contract.")
    link("Supporting workpaper")
    page.get_by_label("Management asserts arm’s length terms").check()
    click("Submit for review")
    page.get_by_role("alert").filter(has_text="arm’s length").wait_for()
    fill("support","Compared the scope, rate and credit terms to two independent contemporaneous quotes.")
    page.get_by_text("Add another transaction",exact=True).click()
    page.locator(".related details select").select_option(index=1)
    click("Outside listing")
    values(reference="Credit memo CM-22",date="2026-06-24",amount="-150.00")
    select("result","Ordinary")
    fill("finding","Matched the credit note to the service fee and June statement.")
    link("Supporting workpaper")
    click("Submit for review")
    status("Awaiting review")
    actor("Morgan")
    fill("scope","Checked the control chain, screening results, contract evidence and subsequent credit.")
    click("Approve revision")
    status("Reviewed")
    page.get_by_text("$5,650.00",exact=True).wait_for()
    page.set_viewport_size({"width":390,"height":780})
    assert page.locator(".content").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    page.set_viewport_size({"width":1300,"height":870})
    if sample:
        page.locator(".content").evaluate("e=>e.scrollTop=0")
        page.screenshot(path=sample+"-related.png")
    click("Reporting")
    page.get_by_text("Reassess",exact=True).wait_for()
    click("Revise report")
    click("Refresh sources")
    click("Disclosures")
    disclosure=page.locator('.disclosure').filter(has_text="Related parties")
    assert disclosure.locator("select").input_value()=="Pending"
    assert disclosure.locator("textarea").input_value()==""
    disclosure.locator("select").select_option("Checked")
    disclosure.locator("textarea").fill("Checked the director relationship, fees and credit against the register and note 12.")
    click("Submit report for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    actor("Taylor")
    fill("scope","Reviewed reported disclosures and the updated related party register.")
    click("Approve revision")
    page.locator(".reporting .riskStatus").get_by_text("Reviewed",exact=True).wait_for()
    package=export("Portable audit file","related.audit")
    with ZipFile(package) as archive:
        assert json.loads(archive.read("manifest.json"))["version"]=="1.13"
        versions=json.loads(archive.read("planning/related-parties.json"))
        assert len(versions)==2
        records=[json.loads(line) for line in archive.read("audit-trail.jsonl").splitlines()]
        assert [r['payload'] for r in records if r['payload']['kind']=='report'][-1]['related']==versions[-1]
    excel=export("Excel evidence pack","related.zip")
    with ZipFile(excel) as archive:
        book=openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))
        assert book["Related parties"]["D3"].value=="Casey Bell"
        assert book["Related transactions"]["K3"].value==-150
        assert book["Related party review"]["F2"].value==5350
        assert book["Related party review"]["G2"].value==5650
        assert book["Related party review"]["B2"].value=="Reviewed"
    copy=Path(tmp)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    subprocess.run(["node","validate.mjs",copy],check=True)
    page=workspace()
    import_file(copy)
    click("Related parties")
    status("Reviewed")
    page.locator(".related article details").filter(has_text="INV-1024").locator("summary").click()
    click("Open listing row")
    page.locator('.line[aria-current="true"]').filter(has_text="INV-1024").wait_for()
    if sample:
        shutil.copyfile(package,sample+"-synthetic.audit")
        shutil.copyfile(excel,sample+"-excel.zip")
    assert not errors,errors
    browser.close()
    print("Related parties, alias screening, manual credit, reporting, Excel and format 1.13 passed.")

"""Offline group coordination, consolidation, independent review and carry-forward."""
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
    sample=os.environ.get('OPENAUDIT_GROUP_SAMPLE')
    actor("Taylor")
    click("Group audit")
    click("Start group audit")
    values(trivial="0.30",scope="Parent and trading division. Both in scope with full access. Consider aggregate error across units.",
           risks="Central close controls. Test intercompany cut-off, fraud, related parties and liquidity across both units.",
           testing="Agreed register to both units. Aligned June periods and policies. Reperformed elimination E1 and checked authorisation and bias.",
           communication="Board briefed on elimination testing and component results.",
           conclusion="Synthetic exercise only. Reassess evidence and report for new group scope.")
    codes=["HQ","EAST"]
    accounts=["1000","3000"] if len(sys.argv)>1 else ["A","B"]
    def listing(name, content):
        f=Path(tmp)/name
        f.write_text(content)
        return f
    for i,code in enumerate(codes):
        click("Add component")
        section=page.locator(".component").nth(i)
        def field(name):
            return section.locator("[name="+name+"]")
        if i:
            field("team").select_option("Component auditor")
            field("sent").fill("2026-06-01")
            field("acknowledged").fill("2026-06-02")
        for key,value in dict(code=code,name="Eastern Trading" if i else "Harbour Holdings",
                              auditor="Chris" if i else "Taylor",performance="5.00",reporting="0.30",
                              due="2026-07-20",received="2026-07-18",
                              competence="Experience, availability and independence evaluated. Cooperation confirmed.",
                              instructions="Test cash and intercompany balances. Report exceptions promptly for "+code+".",
                              findings="Cash evidence returned. No further errors, fraud, independence issues or subsequent events reported.",
                              review="Group team attended planning and inspected supporting work. Follow-up cleared.").items():
            field(key).fill(value)
        section.locator("select").last.select_option(index=1)
        if len(sys.argv)>1:
            data="1000,200,200.20\n3000,-200,-200.20" if i else "1000,600,645.10\n3000,-600,-600\n4000,0,-100\n6100,0,54.90"
        else:
            data="A,0,0.40\nB,0,-0.40" if i else "A,0,0.80\nB,0,-0.80"
        content="account,opening,closing\n"+data
        if i:
            f=Path(tmp)/(code+".xlsx")
            workbook=openpyxl.Workbook()
            for line in content.splitlines():
                workbook.active.append(line.split(","))
            workbook.save(f)
        else:
            f=listing(code+".csv",content)
        section.locator('input[type=file]').set_input_files(f)
        section.get_by_text(f.name,exact=False).wait_for()
    click("Submit for review")
    page.get_by_role("alert").filter(has_text="Reconcile every").wait_for()
    adjustments=listing("entries.csv",f"journal,component,account,opening,closing,reason\nE1,EAST,{accounts[0]},0,-0.20,Eliminate\nE1,EAST,{accounts[1]},0,0.20,Eliminate")
    page.get_by_label("Adjustment journal (optional)").set_input_files(adjustments)
    page.get_by_text("0 exceptions",exact=True).wait_for()
    click("Save group draft")
    status("Draft")
    page.locator("details.group").last.locator("summary").first.click()
    with page.expect_download() as d:
        click("Download instructions")
    text=d.value.path().read_text()
    assert "EAST" in text and "HQ" not in text and "5.00" in text and "0.30" in text
    click("Revise group audit")
    click("Submit for review")
    status("Awaiting review")
    actor("Morgan")
    fill("scope","Reperformed the consolidation and inspected both component returns and instructions.")
    click("Approve revision")
    status("Reviewed")
    page.set_viewport_size({"width":390,"height":780})
    assert page.locator(".content").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    page.set_viewport_size({"width":1300,"height":870})
    if sample:
        page.locator(".content").evaluate("e=>e.scrollTop=0")
        page.screenshot(path=sample+"-group.png")
    click("Reporting")
    page.get_by_text("Reassess",exact=True).wait_for()
    click("Revise report")
    click("Refresh sources")
    click("Submit report for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    actor("Taylor")
    fill("scope","Checked refreshed sources for the synthetic group.")
    click("Approve revision")
    page.locator(".reporting .riskStatus").get_by_text("Reviewed",exact=True).wait_for()
    package=export("Portable audit file","group.audit")
    with ZipFile(package) as archive:
        assert json.loads(archive.read("manifest.json"))["version"]=="1.12"
        versions=json.loads(archive.read("group/audit.json"))
        assert len(versions)==2
        records=[json.loads(line) for line in archive.read("audit-trail.jsonl").splitlines()]
        assert [r['payload'] for r in records if r['payload']['kind']=='report'][-1]['group']==versions[-1]
    excel=export("Excel evidence pack","group.zip")
    with ZipFile(excel) as archive:
        book=openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))
        assert book["Components"]["B3"].value=="EAST"
        assert book["Consolidation journals"]["E2"].value==0
        assert book["Consolidation"]["H2"].value==-0.2
        assert book["Consolidation"]["K2"].value=="Agreed"
        assert book["Group audit"]["B2"].value=="Reviewed"
    copy=Path(tmp)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    subprocess.run(["node","validate.mjs",copy],check=True)
    page=workspace()
    import_file(copy)
    click("Group audit")
    status("Reviewed")
    if sample:
        shutil.copyfile(package,sample+"-synthetic.audit")
        shutil.copyfile(excel,sample+"-excel.zip")
    assert not errors,errors
    browser.close()
    print("Offline components, consolidation, report refresh, Excel and format 1.12 passed.")

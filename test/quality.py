"""Offline partner appointment, independent review, responses and internal clearance."""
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
    actor("Pat")
    click("Quality")
    click("Start quality plan")
    values(date="2026-02-01",scope="Firm policy requires an independent review for significant revenue judgements.",
           reviewer="Manager",appointment="The quality lead appointed a partner experienced in this industry.",
           eligibility="No engagement team role or conflicting relationships. Sufficient authority, expertise and time. Checked regulatory eligibility.",
           ethics="Checked financial interests, relationships and non-audit services. No outstanding threats.",
           acceptance="Continuance approved after reviewing ownership and management integrity.",
           resources="Assigned experienced staff and reserved technical consultation time.",
           supervision="Partner to direct planning, review cut-off testing and evaluate reporting.",
           monitoring="Prior internal inspections highlighted cut-off risk. Extended dispatch testing.",
           consultation="Discuss contentious matters with the technical partner and document resolution.")
    page.locator("[name=formerPartner]").check()
    fill("servedUntil","2025-01-31")
    click("Save quality plan")
    page.get_by_role("alert").filter(has_text="cooling-off").wait_for()
    fill("servedUntil","2024-01-31")
    click("Save quality plan")
    page.get_by_role("alert").filter(has_text="independent reviewer").wait_for()
    fill("reviewer","Quinn")
    click("Save quality plan")
    status("Review pending")
    assert page.get_by_text("Evaluate judgements",exact=True).count()==0
    click("Reporting")
    page.get_by_text("Download held",exact=False).wait_for()
    assert page.get_by_text("Download draft",exact=True).count()==0
    click("Quality")
    actor("Quinn")
    click("Evaluate judgements")
    select("outcome","Concerns raised")
    values(date="2026-09-05",concerns="Explain whether delivery terms could change the cut-off conclusion.",
           conclusion="The basis for recognition needs clarification.",
           notification="Discussed with Pat on 5 September and notified the quality lead.")
    click("Record review")
    status("Concerns raised")
    actor("Pat")
    click("Respond to concern")
    values(date="2026-09-06",response="Reviewed delivery clauses with the team and checked proof of delivery against year-end sales.")
    click("Record response")
    status("Response pending review")
    actor("Quinn")
    click("Evaluate judgements")
    select("outcome","Complete")
    values(date="2026-09-11",eligibility="Confirmed independence, objectivity and capacity remained intact.",
           monitoring="Reviewed inspection findings affecting revenue testing.",
           discussions="Discussed planning, dispatch testing, cut-off and reporting with Pat and the audit team.",
           independence="Agreed partner assessment to the independence declarations.",
           consultation="Reviewed technical advice and its implementation.",
           involvement="Partner led planning and reviewed the significant judgements.",
           statements="Read the financial report and proposed report. Checked consistency of the proposed opinion and disclosures.",
           assistance="No assistants.",resolution="Delivery clauses and testing support recognition. Concern resolved.",
           conclusion="Review procedures completed. No unresolved matters.",
           notification="Notified Pat of completion on 9 September.")
    click("Record review")
    page.get_by_role("alert").filter(has_text="significant judgement").wait_for()
    click("Add judgement")
    option=page.locator("[name=source0] option").filter(has_text="paper ·").first
    select("source0",option.get_attribute("value"))
    fill("assessment0","Challenged the timing of recognition against dispatch documentation. The work supports the conclusion.")
    click("Record review")
    page.get_by_role("alert").filter(has_text="report date").wait_for()
    fill("date","2026-09-09")
    click("Record review")
    status("Review complete")
    assert page.get_by_text("Assess clearance",exact=True).count()==0
    actor("Pat")
    click("Assess clearance")
    values(ethics="Reconfirmed relevant ethical requirements and independence before the proposed report date.",
           differences="Confirmed the cut-off concern was resolved and consultation conclusions were implemented.",
           evidence="Reviewed significant judgements, supporting evidence and proposed report.",
           involvement="Directed the team and assessed my involvement throughout the audit.",
           conclusion="Internal training copy cleared following independent review.")
    click("Record internal clearance")
    status("Cleared")
    page.set_viewport_size({"width":390,"height":790})
    assert page.locator(".quality").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    page.set_viewport_size({"width":1300,"height":930})
    click("Reporting")
    page.get_by_text("Download draft",exact=True).wait_for()
    click("Quality")
    with ZipFile(export("Excel evidence pack","quality.zip")) as archive:
        book=openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))
        assert book["Quality review"].max_row==6
        assert book["Significant judgements"]["B2"].value=="Quinn"
        assert book["Quality review"]["F5"].value=="Complete"
        assert book["Quality review"]["C6"].value=="Pat"
        assert book["Quality review"]["H5"].value==book["Quality review"]["H6"].value
    package=export("Portable audit file","quality.audit")
    with ZipFile(package) as archive:
        assert json.loads(archive.read("manifest.json"))["version"]=="1.10"
        assert len(json.loads(archive.read("reviews/quality.json")))==5
    copy=Path(tmp)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    subprocess.run(["node","validate.mjs",copy],check=True)
    page=workspace()
    import_file(copy)
    click("Quality")
    status("Cleared")
    click("Workpapers")
    click("New workpaper")
    values(risk="New information",result="Revisited",conclusion="Pending")
    click("Submit for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    click("Quality")
    status("Reassess")
    click("Reporting")
    assert page.get_by_text("Download draft",exact=True).count()==0
    assert not errors,errors
    browser.close()
    print("Independent review, communication, partner clearance, export and reassessment passed.")

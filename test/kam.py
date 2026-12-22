"""Offline ASA 701 decisions and report review. Supply a governance sample."""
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

    page=workspace()
    import_file(Path(sys.argv[1]))
    sample=os.environ.get("OPENAUDIT_KAM_SAMPLE")
    actor("Taylor")
    click("Governance")
    click("Revise governance")
    click("Communications")
    click("Add communication")
    select("channel","Oral")
    values(recipient="Board of directors",subject="Key audit matter determination",
           communicationsent="2026-09-09",record="Directors discussed provision valuation and the final selection with the audit team.",
           body="We plan to describe provision valuation in our report. Any modified opinion and going concern uncertainty will be reported separately.")
    click("Submit for review")
    status("Awaiting review")
    actor("Morgan")
    fill("scope","Checked simulated minutes and recipients.")
    click("Approve revision")
    status("Reviewed")
    actor("Taylor")
    click("Reporting")
    click("Revise report")
    click("Refresh sources")
    click("Key audit matters")
    click("Start assessment")
    values(kambasis="Voluntary communication agreed with the board for this synthetic engagement.",
           kamrisks="Assessed revenue cut-off and authorisation of supplier changes.",
           kamjudgements="The provision estimate depends on uncertain settlement costs.",
           kamevents="No further exceptional transactions identified in this simulation.")
    click("Add matter")
    page.locator("[name=kamsource0]").select_option(index=2)
    assert "Finance director" not in page.locator("[name=kamsource0]").inner_text()
    select("kamoutcome0","Describe in report")
    values(kamtitle0="Valuation of provisions",
           kamattention0="Internal planning record G2. Senior review of the range of settlement outcomes.",
           kamreasoning0="Sensitivity of the estimate required the most senior time and challenge.",
           kamdisclosure0="Note 2, accounting estimates",
           kamwhy0="The timing and cost of settling obligations are uncertain. Small changes in management’s assumptions could materially affect the provision.",
           kamhow0="We compared the assumptions with past settlements, inspected supporting correspondence and tested the sensitivity of the estimate to changes in expected costs.")
    click("Add matter")
    page.locator("[name=kamsource1]").select_option(index=1)
    select("kamoutcome1","Significant attention only")
    values(kamtitle1="Supplier authorisation follow-up",
           kamattention1="We extended tests of supplier changes.",
           kamreasoning1="The control issue required extra procedures but involved less judgement than provision valuation.",
           kamconclusion="We selected provision valuation. Any qualification and material uncertainty are addressed in their own sections.",
           kamrecord="The audit team explained the selection and the proposed wording to the full board.")
    click("Submit report for review")
    page.get_by_role("alert").filter(has_text="final determination").wait_for()
    page.locator("[name=kamnotice]").select_option(index=1)
    click("Submit report for review")
    page.get_by_role("alert").filter(has_text="cannot precede").wait_for()
    page.locator("[name=kamnotice]").select_option(index=3)
    page.set_viewport_size({"width":390,"height":780})
    assert page.locator(".content").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    page.set_viewport_size({"width":1300,"height":870})
    click("Save report draft")
    click("Revise report")
    click("Key audit matters")
    assert page.locator("[name=kamtitle0]").input_value()=="Valuation of provisions"
    click("Draft")
    page.locator(".previewReport h4").wait_for()
    click("Submit report for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    actor("Morgan")
    fill("scope","Checked the selection, report wording and governance communication.")
    click("Approve revision")
    page.locator(".reporting .riskStatus").get_by_text("Reviewed",exact=True).wait_for()
    text=page.locator(".previewReport").inner_text()
    assert "Key Audit Matters" in text and "Valuation of provisions" in text
    assert "Internal planning record" not in text and "Supplier authorisation follow-up" not in text
    with ZipFile(sys.argv[1]) as z:
        held=any(json.loads(line)["payload"]["kind"]=="quality" for line in z.read("audit-trail.jsonl").splitlines())
    if held:
        assert page.get_by_role("button",name="Download draft").count()==0
    else:
        with page.expect_download() as download:
            click("Download draft")
        html=Path(tmp)/"draft.html"
        download.value.save_as(html)
        content=html.read_text(encoding="utf-8")
        assert "<h3>Valuation of provisions</h3>" in content and "Internal planning record" not in content
    if sample:
        page.get_by_role("heading",name="Key Audit Matters",exact=True).evaluate("el=>{el.scrollIntoView({block:'start'});document.querySelector('.content').scrollTop-=36}")
        page.screenshot(path=sample+"-draft.png")
        click("Key audit matters")
        page.locator(".content").evaluate("el=>el.scrollTop=0")
        page.screenshot(path=sample+"-assessment.png")
    package=export("Portable audit file","kam.audit")
    with ZipFile(package) as z:
        assert json.loads(z.read("manifest.json"))["version"]=="1.18"
        rows=[json.loads(line) for line in z.read("audit-trail.jsonl").splitlines()]
        report=[r for r in rows if r["payload"]["kind"]=="report"][-1]
        assert report["payload"]["kam"]["notice"]==[r for r in rows if r["payload"]["kind"]=="governance"][-1]["payload"]["communications"][-1]["id"]
    excel=export("Excel evidence pack","kam.zip")
    with ZipFile(excel) as z:
        book=openpyxl.load_workbook(BytesIO(z.read("Working paper.xlsx")))
        sheet=book["Key audit matters"]
        assert sheet.max_row==3 and sheet["A2"].value==report["id"]
        assert sheet["E2"].value=="Valuation of provisions" and sheet["G3"].value=="Significant attention only"
        sections=[r[1] for r in book["Draft report"].values]
        assert ("Held for quality review" in sections)==held
        assert ("Valuation of provisions" in sections)!=held
    copy=Path(tmp)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    subprocess.run(["node","validate.mjs",copy],check=True)
    page=workspace()
    import_file(copy)
    click("Reporting")
    page.locator(".previewReport h4").wait_for()
    if sample:
        shutil.copyfile(package,sample+"-synthetic.audit")
        shutil.copyfile(excel,sample+"-excel.zip")
    click("Governance")
    click("Revise governance")
    click("Save governance draft")
    status("Draft")
    click("Reporting")
    page.get_by_text("Reassess",exact=True).wait_for()
    click("Revise report")
    click("Refresh sources")
    click("Key audit matters")
    assert page.locator("[name=kamsource0]").input_value()==""
    assert page.locator("[name=kamnotice]").input_value()==""
    assert page.locator("[name=kamtitle0]").input_value()=="Valuation of provisions"
    assert not errors,errors
    browser.close()
    print("ASA 701 offline decisions, draft, review, source changes, Excel and format 1.18 passed.")

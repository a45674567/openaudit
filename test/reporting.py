"""Offline comparative statements, reporting, review and interoperability."""
from io import BytesIO
import sys
import json
import os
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
        fill("name", name)
        click("Save")

    def review():
        fill("scope", "Agreed source and checked movements")
        click("Approve revision")
        page.get_by_text("Reviewed by Manager", exact=False).wait_for()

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

    def select(name, value):
        page.locator("[name="+name+"]").select_option(value)

    page=workspace()
    import_file(sys.argv[1])
    actor("Preparer")
    click("Reporting")
    click("Start reporting")
    page.locator("[name=schedule]").select_option(index=1)
    for caption,section in [("Cash and cash equivalents","Cash"),("Equity","Equity"),("Revenue","Revenue"),("Operating expenses","Expenses")]:
        page.get_by_label("Classify "+caption,exact=True).select_option(section)
    assert "$832.85" in page.get_by_role("table",name="Financial position").inner_text()
    assert "$32.85" in page.get_by_role("table",name="Profit or loss and other comprehensive income").inner_text()
    for key in ["operating","investing","financing","exchange","owners"]:
        fill("current"+key,"32.84" if key=="operating" else "0")
        fill("prior"+key,"30" if key=="operating" else "0")
    fill("prioropeningCash","770")
    fill("prioropeningEquity","770")
    fill("movementSource","Illustrative cash ledger and equity roll-forward. The only net movements are operating receipts less payments.")
    assert "-$0.01" in page.get_by_role("table",name="Reconciliation differences").inner_text()
    click("Save report draft")
    click("Completion")
    page.get_by_text("Reporting · Draft",exact=True).wait_for()
    click("Reporting")
    click("Revise report")
    assert page.locator("[name=currentoperating]").input_value()=="32.84"
    click("Submit report for review")
    page.get_by_role("alert").filter(has_text="Review every disclosure").wait_for()
    click("Disclosures")
    for i,note in enumerate(["Note 1, accounting policies","Prior-year signed statements and comparative schedule",
                             "Note 2, accounting estimates","Note 4, director disclosures",
                             "Note 5, commitments and contingencies","Note 3, liquidity and financing",
                             "Note 6, events after reporting date","Illustrative checklist reviewed for entity-specific matters"]):
        page.locator(".disclosure select").nth(i).select_option("Checked")
        fill("check"+str(i),note)
    click("Opinion")
    fill("framework","Australian Accounting Standards")
    fill("recipient","the members")
    if page.locator("[name=uncertainty]").count():
        select("uncertainty","Adequate")
        fill("uncertaintyNote","We draw attention to Note 3, which explains the need to renew the entity’s financing.")
    else:
        fill("periodEnd","2026-06-30")
        fill("reportDate","2026-09-10")
    select("matter","Material misstatement")
    select("opinion","Adverse")
    for key,value in dict(
        rationale="Uncorrected accrual above materiality. Effects are confined to the accrual and associated expense and are not pervasive.",
        governance="Discussed the proposed qualification and additional wording with directors.",
        basis="The entity omitted an expense accrual of AUD 31.25. Expenses and liabilities are understated and profit and equity overstated by this amount, assuming no tax effects. We conducted the audit in accordance with Australian Auditing Standards. We believe the evidence obtained is sufficient and appropriate to support our qualified opinion.",
        independence="For this illustrative engagement we are independent under the applicable ethical requirements and have fulfilled our other ethical responsibilities.",
        management="Management prepares and fairly presents the financial report, maintains relevant internal controls and evaluates the entity’s ability to continue as a going concern.",
        auditor="Our objective is reasonable assurance about whether the financial report as a whole is free of material misstatement due to fraud or error. We exercise professional judgement and scepticism in assessing risks, obtaining evidence and evaluating presentation.",
        other="The comparative financial report was audited by a predecessor auditor who issued an unmodified opinion on 10 September 2025.",
        eligibility="The predecessor auditor communication is relevant to understanding the audit. Checked local requirements, key audit matters and governance correspondence."
    ).items():
        fill(key,value)
    click("Submit report for review")
    page.get_by_role("alert").filter(has_text="proposed opinion").wait_for()
    select("opinion","Qualified")
    click("Submit report for review")
    page.get_by_role("alert").filter(has_text="Reconcile Cash flows").wait_for()
    click("Statements")
    fill("currentoperating","32.85")
    assert not page.locator(".reporting tr.gap").count()
    if page.locator("[name=cashExplanation]").count():
        click("Submit report for review")
        page.get_by_role("alert").filter(has_text="forecast difference").wait_for()
        fill("cashExplanation","The training forecast uses an independent hypothetical opening. Reconcile to the bank before relying on this simulation.")
    click("Draft")
    page.locator(".previewReport").filter(has_text="Basis for Qualified Opinion").wait_for()
    click("Submit report for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    actor("Manager")
    review()
    with page.expect_download() as d:
        click("Download draft")
    draft=Path(tmp)/"draft.html"
    d.value.save_as(draft)
    printable=browser.new_page()
    printable.set_content(draft.read_text(encoding="utf-8"))
    assert "Qualified Opinion" in printable.locator("h2").first.inner_text()
    assert "Do not issue" in printable.locator("header").inner_text()
    assert printable.locator("table").count()==4
    assert "Agreed source" not in printable.locator("body").inner_text()
    click("Statements")
    click("Hide sidebar")
    page.set_viewport_size({"width":390,"height":844})
    page.emulate_media(color_scheme="dark")
    assert page.locator(".content").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    page.set_viewport_size({"width":1300,"height":870})
    page.emulate_media(color_scheme="light")
    click("Show sidebar")
    click("Completion")
    page.get_by_text("Reporting · Reviewed").wait_for()
    with ZipFile(export("Excel evidence pack","reports.zip")) as z:
        book=openpyxl.load_workbook(BytesIO(z.read("Working paper.xlsx")))
        labels={r[1]:r[2] for r in list(book["Reporting"].values)[1:]}
        assert labels["Status"]=="Reviewed" and labels["Proposed opinion"]=="Qualified"
        assert book["Disclosure checks"].max_row==9
        totals={r[2]:r[3:5] for r in book["Financial statements"].values if r[5]}
        assert totals["Profit or loss"]==(32.85,30)
        for k in ["Total assets","Total equity","Closing equity","Closing cash"]:
            assert totals[k]==(832.85,800)
        assert "Qualified Opinion" in [r[1] for r in book["Draft report"].values]
    package=export("Portable audit file","report.audit")
    with ZipFile(package) as z:
        assert json.loads(z.read("manifest.json"))["version"]=="1.8"
        assert len(json.loads(z.read("reporting/drafts.json")))==2
    copy=Path(tmp)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    subprocess.run(["node","validate.mjs",copy],check=True)
    page=workspace()
    import_file(copy)
    click("Reporting")
    page.get_by_text("Reviewed by Manager",exact=False).wait_for()
    click("Misstatements")
    click("Revise register")
    fill("qualitative","Reconsider accrued expenses")
    click("Save register draft")
    page.get_by_text("ASA 450 · Draft").wait_for()
    click("Reporting")
    page.get_by_text("Reassess",exact=True).wait_for()
    assert page.get_by_role("button",name="Download draft").count()==0
    assert not errors,errors
    print("Comparative statements, opinion, disclosure checks, printable draft, Excel, portable restore and reassessment passed")
    browser.close()

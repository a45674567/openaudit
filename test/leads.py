"""Offline lead schedules, independent review, exports and changed sources."""
from io import BytesIO
import csv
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

    page = workspace()
    click("Lead schedules")
    click("Open Analytics")
    page.get_by_label("Run full-population tests",exact=True).set_input_files("examples/ledger.csv")
    page.locator('.balance input[type=file]').set_input_files("examples/trial-balance.csv")
    fill("conclusion", "Agreed")
    click("Submit reconciliation for review")
    page.get_by_text("Another auditor", exact=False).wait_for()
    actor("Manager")
    review()
    actor("Preparer")
    click("Risks")
    click("New risk")
    fill("area", "Cash")
    fill("description", "Overstatement of bank balances")
    fill("controls", "Review bank reconciliations")
    fill("rationale", "Lack of segregation")
    page.get_by_label("Existence", exact=True).check()
    fill("timing", "Year end")
    click("Submit risk for review")
    actor("Manager")
    review()
    actor("Preparer")
    click("Start workpaper")
    fill("result", "Agreed to statement")
    fill("conclusion", "No issues")
    click("Submit for review")
    actor("Manager")
    review()
    actor("Preparer")
    click("Lead schedules")
    click("Map accounts")
    page.get_by_label("Caption 1000").fill("Cash")
    page.get_by_label("Prior 1000").fill("800")
    click("Save schedule draft")
    page.get_by_text("Draft", exact=True).wait_for()
    click("Revise schedules")
    assert page.get_by_label("Prior 1000").input_value() == "800.00"
    page.locator('.leads input[type=file]').set_input_files("examples/captions.csv")
    page.get_by_text("4 of 4 accounts", exact=False).wait_for()
    book = openpyxl.Workbook()
    with open("examples/captions.csv") as f:
        for row in csv.reader(f):
            book.active.append(row)
    excel = Path(tmp)/"comparative.xlsx"
    book.save(excel)
    page.locator('.leads input[type=file]').set_input_files(excel)
    page.wait_for_function("document.querySelector('[name=source]').value==='comparative.xlsx'")
    assert page.get_by_label("Prior 4000").input_value() == "-80.00"
    fill("threshold", "45.10")
    click("Review movements")
    fill("conclusion", "Agreed prior figures")
    click("Submit schedules for review")
    page.get_by_role("alert").filter(has_text="Explain movements").wait_for()
    page.locator(".leadCaption summary").filter(has_text="Cash").click()
    fill("explanation", "Increase in receipts")
    page.locator('.choicesList input').check()
    click("Hide sidebar")
    page.set_viewport_size({"width": 390, "height": 844})
    page.emulate_media(color_scheme="dark")
    assert page.locator(".content").evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    assert page.locator(".leadCaption .ledger").evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    page.set_viewport_size({"width": 1300, "height": 870})
    click("Show sidebar")
    click("Submit schedules for review")
    page.get_by_text("Another auditor", exact=False).wait_for()
    actor("Manager")
    review()
    click("Completion")
    page.get_by_text("ledger.csv · Reviewed", exact=True).wait_for()
    with ZipFile(export("Excel evidence pack", "out.zip")) as archive:
        book = openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))
        leads, lines, links = book["Lead schedules"], book["Caption mapping"], book["Schedule links"]
        assert leads.max_row == 5 and lines.max_row == 5 and links.max_row == 2
        assert leads["D2"].value == "Reviewed" and leads["Q2"].value == "Manager"
        assert leads["C2"].value == book["Trial balance"]["A2"].value
        assert [leads[f"{col}2"].value for col in "IJKLM"] == [845.1, 800, 45.1, 0.0564, "Yes"]
        assert links["A2"].value == leads["A2"].value == lines["A2"].value
        assert links["F2"].value == "Existence" and links["H2"].value == book["Risk register"]["B2"].value
        assert links["C2"].value == book["Workpapers"]["S2"].value
        assert links["D2"].value == book["Workpapers"]["A2"].value
    package = export("Portable audit file", "lead.audit")
    with ZipFile(package) as archive:
        assert json.loads(archive.read("manifest.json"))["version"] == "1.4"
        assert len(json.loads(archive.read("financials/lead-schedules.json"))) == 2
    copy = Path(tmp)/"copy.audit"
    subprocess.run(["python", "specifications/portable.py", package, "--write", copy], check=True)
    subprocess.run(["node", "validate.mjs", copy], check=True)
    page = workspace()
    click("Import")
    page.locator('input[accept=".audit"]').set_input_files(copy)
    page.locator("dialog").wait_for(state="hidden")
    # Assemble a register from the restored 1.4 snapshot, entirely offline.
    actor("Preparer")
    click("Planning")
    fill("basis", "Sales")
    fill("benchmark", "1000")
    fill("rate", "3")
    fill("performance", "75")
    fill("why", "Synthetic review threshold")
    click("Calculate and save")
    actor("Manager")
    review()
    actor("Preparer")
    click("Misstatements")
    click("Start register")
    click("Add difference")
    fill("description", "Bank fees omitted")
    page.locator('[name=paper]').select_option(index=1)
    fill("amount", "12.25")
    page.locator('[name=treatment]').select_option("Corrected")
    fill("basis", "June statement reconciliation")
    fill("response", "Agreed to subsequent correcting entry AJ-1")
    page.locator('[name=posting]').select_option("Journal")
    page.locator('[name=balance]').select_option(index=1)
    page.get_by_label("account 1", exact=True).fill("6100")
    page.get_by_label("debit 1", exact=True).fill("12.25")
    page.get_by_label("account 2", exact=True).fill("1000")
    page.get_by_label("credit 2", exact=True).fill("12.24")
    click("Hide sidebar")
    page.set_viewport_size({"width": 390, "height": 844})
    page.emulate_media(color_scheme="dark")
    assert page.locator(".content").evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    page.set_viewport_size({"width": 1300, "height": 870})
    page.emulate_media(color_scheme="light")
    click("Show sidebar")
    click("Apply to register")
    page.get_by_role("alert").filter(has_text="must balance").wait_for()
    page.get_by_label("credit 2", exact=True).fill("12.25")
    click("Apply to register")
    click("Save register draft")
    page.get_by_text("ASA 450 · Draft").wait_for()
    click("Revise register")
    click("Add difference")
    fill("description", "Accrual understatement")
    fill("amount", "-31.25")
    fill("basis", "Subsequent invoice")
    fill("response", "Management declined the adjustment")
    click("Apply to register")
    fill("communication", "Discussed with directors and requested correction")
    fill("qualitative", "Consider cut-off and prior-year errors")
    fill("conclusion", "Above overall materiality. Escalate before reporting.")
    click("Submit register for review")
    page.get_by_role("alert").filter(has_text="Resolve proposed").wait_for()
    page.locator(".finding").filter(has_text="Accrual").get_by_text("Edit difference").click()
    page.locator('[name=treatment]').select_option("Uncorrected")
    click("Apply to register")
    click("Submit register for review")
    page.get_by_text("Another auditor", exact=False).wait_for()
    click("Adjusted balances")
    page.get_by_text("Preview for review", exact=False).wait_for()
    click("Register")
    actor("Manager")
    review()
    click("Adjusted balances")
    assert "$832.85" in page.get_by_role("table", name="Adjusted trial balance").inner_text()
    assert "$67.15" in page.get_by_role("table", name="Adjusted lead schedules").inner_text()
    click("Completion")
    page.get_by_text("Misstatement evaluation · Reviewed").wait_for()
    assert "-$31.25 net" in page.locator(".content").inner_text()
    with ZipFile(export("Excel evidence pack", "register.zip")) as archive:
        book = openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))
        assert book["ASA 450 evaluation"]["F2"].value == -31.25
        assert book["ASA 450 evaluation"]["J2"].value == "At or above overall"
        assert book["Misstatements"]["L2"].value == book["Workpapers"]["A2"].value
        assert book["Adjustment journals"]["H3"].value == 12.25
        assert book["Adjusted trial balance"]["H2"].value == 832.85
        assert book["Adjusted lead schedules"]["H2"].value == 832.85
        assert book["Lead schedules"]["I2"].value == 845.10
    package = export("Portable audit file", "register.audit")
    if os.environ.get("OPENAUDIT_TEST_REGISTER"):
        shutil.copy(package, os.environ["OPENAUDIT_TEST_REGISTER"])
    with ZipFile(package) as archive:
        assert json.loads(archive.read("manifest.json"))["version"] == "1.5"
    copy = Path(tmp)/"register-copy.audit"
    subprocess.run(["python", "specifications/portable.py", package, "--write", copy], check=True)
    subprocess.run(["node", "validate.mjs", copy], check=True)
    page = workspace()
    click("Import")
    page.locator('input[accept=".audit"]').set_input_files(copy)
    page.locator("dialog").wait_for(state="hidden")
    click("Misstatements")
    page.get_by_text("ASA 450 · Reviewed").wait_for()
    print("Register, journal controls, materiality, adjusted schedules, review and exports passed")
    click("Lead schedules")
    page.get_by_text("Reviewed by Manager", exact=False).wait_for()
    page.locator(".leadCaption summary").filter(has_text="Cash").click()
    page.locator(".leadCaption .doc").click()
    assert "Overstatement" in page.locator(".programmeLink").inner_text()
    fill("result", "Further investigation")
    click("Submit for review")
    page.get_by_text("Another auditor", exact=False).wait_for()
    click("Lead schedules")
    page.get_by_text("Reassess", exact=True).first.wait_for()
    click("Revise schedules")
    click("Review movements")
    click("Submit schedules for review")
    page.get_by_role("alert").filter(has_text="outdated").wait_for()
    click("Misstatements")
    page.get_by_text("ASA 450 · Reassess").wait_for()
    click("Adjusted balances")
    assert not page.locator(".differences table").count()
    assert not errors, errors
    browser.close()
    print("Offline mapping, flagged movements, risk links, review, Excel, restore and reassessment passed")

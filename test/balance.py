"""Offline browser workflow with a discrepancy outside the 100-row ledger preview."""
from io import BytesIO
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import openpyxl
from playwright.sync_api import sync_playwright

with TemporaryDirectory() as folder, sync_playwright() as pw:
    directory = Path(folder)
    browser = pw.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'))
    errors = []

    def workspace():
        page = browser.new_page()
        page.set_default_timeout(15000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto("http://127.0.0.1:4173")
        page.locator("mark").wait_for()
        page.evaluate("navigator.serviceWorker.ready.then(()=>true)")
        page.wait_for_function("!!navigator.serviceWorker.controller")
        page.context.set_offline(True)
        return page

    def click(name):
        page.get_by_role("button", name=name, exact=True).click()

    def fill(field, value):
        page.locator("[name="+field+"]").fill(value)

    def export(label, name):
        click("Export")
        with page.expect_download() as download:
            click(label)
        download.value.save_as(directory/name)
        return directory/name

    page = workspace()
    ledger = directory/"test.csv"
    ledger.write_text("journal,account,posting_date,debit,credit,entered_by,entry_type\n" +
                      "".join(f"1,{i:04},2026-05-18,0.01,0,Pat,auto\n" for i in range(101)) +
                      "1,9999,2026-05-18,0,1.01,Pat,auto\n")
    click("Analytics")
    page.get_by_label("Run full-population tests",exact=True).set_input_files(ledger)
    field = page.locator('.balance input[type=file]')
    trial = directory/"bad.csv"
    trial.write_text("account,opening,closing\n0001,0,1\n0001,0,1\n")
    field.set_input_files(trial)
    page.get_by_text("Duplicate account 0001", exact=False).wait_for()
    workbook = openpyxl.Workbook()
    sheet = workbook.active
    sheet.append(["account", "opening", "closing"])
    for i in range(101):
        sheet.append([f"{i:04}", 0, 0.01 if i < 100 else 0.02])
    sheet.append(["9999", 0, -1.02])
    trial = directory/"trial.xlsx"
    workbook.save(trial)
    field.set_input_files(trial)
    page.get_by_text("102 accounts · 2 account exceptions · 0 control exceptions").wait_for()
    page.get_by_label("Exceptions only").check()
    assert page.locator(".balance tbody tr").count() == 2
    assert "0100" in page.locator(".balance tbody").inner_text()
    fill("conclusion", "Offsetting differences")
    click("Submit reconciliation for review")
    assert page.locator('[name=investigation]').evaluate("el=>el.validity.valueMissing")
    fill("investigation", "Investigated accounts 0100 and 9999")
    click("Submit reconciliation for review")
    page.get_by_text("Another auditor", exact=False).wait_for()
    click("Completion")
    page.get_by_text("Independently review each trial", exact=False).wait_for()
    click("Settings")
    fill("name", "Reviewer")
    click("Save")
    click("Analytics")
    page.get_by_text("Reopen test.csv", exact=False).click()
    fill("scope", "Checked all differences against the source")
    click("Approve revision")
    page.get_by_text("Reviewed by Reviewer", exact=False).wait_for()
    package = export("Excel evidence pack", "export.zip")
    with ZipFile(package) as archive:
        book = openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))
        summary = book["Trial balance"]
        detail = book["Account comparison"]
        assert summary["H2"].value == "Reviewed"
        assert summary["M2"].value == 0.02
        assert detail.max_row == 103 and detail["B2"].value == "0000"
        assert detail["I102"].value == 0.01 and detail["I103"].value == -0.01
    package = export("Portable audit file", "test.audit")
    rewritten = directory/"again.audit"
    subprocess.run(["python", "specifications/portable.py", package, "--write", rewritten], check=True)
    subprocess.run(["node", "validate.mjs", rewritten], check=True)
    page = workspace()
    click("Import")
    page.locator('input[accept=".audit"]').set_input_files(rewritten)
    page.locator('dialog').wait_for(state="hidden")
    click("Analytics")
    page.get_by_text("Reopen test.csv", exact=False).click()
    page.get_by_text("Reviewed by Reviewer", exact=False).wait_for()
    click("Revise comparison")
    fill("investigation", "Expanded work")
    fill("conclusion", "Reassess")
    click("Submit reconciliation for review")
    page.get_by_text("Another auditor", exact=False).wait_for()
    assert not errors, errors
    print("Offline import, full account comparison, approval, Excel, portable round trip and revision passed")
    browser.close()

"""Exercise the offline risk-to-procedure-to-workpaper chain, export and reassessment."""
from io import BytesIO
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import openpyxl
from playwright.sync_api import sync_playwright

with TemporaryDirectory() as folder, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'))
    errors = []

    def workspace():
        p = browser.new_page(viewport={"width": 1320, "height": 860})
        p.set_default_timeout(10000)
        p.on("pageerror", lambda err: errors.append(str(err)))
        p.goto("http://127.0.0.1:4173")
        p.locator("mark").wait_for()
        p.wait_for_function("!!navigator.serviceWorker.controller")
        p.context.set_offline(True)
        return p

    def click(name):
        page.get_by_role("button", name=name, exact=True).click()

    def fill(name, value):
        page.locator("[name="+name+"]").fill(value)

    def profile(name):
        click("Settings")
        fill("name",name)
        click("Save")

    def review(name):
        profile(name)
        fill("scope","Checked assessment, procedure and supporting records")
        click("Approve revision")
        page.get_by_text("Reviewed by "+name,exact=False).wait_for()

    def export(label, filename):
        click("Export")
        with page.expect_download() as download:
            click(label)
        download.value.save_as(Path(folder)/filename)
        return Path(folder)/filename

    page = workspace()
    click("Risks")
    click("New risk")
    fill("area","Sales revenue")
    fill("description","Sales recorded before delivery")
    fill("controls","Inspect dispatch approvals")
    fill("rationale","Year-end incentives")
    page.locator('[name=assessment]').select_option("Significant")
    page.locator('[name=fraud]').check()
    page.get_by_label("Cut-off",exact=True).check()
    click("Submit risk for review")
    page.get_by_role("alert").filter(has_text="Complete the assessment").wait_for()
    fill("timing","Year-end")
    fill("procedure","Agree delivery date to recorded sale")
    click("Submit risk for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    review("Manager")
    click("Risk register")
    click("Audit programme")
    page.get_by_label("Filter assertion").select_option("Occurrence")
    page.get_by_text("No risks match this view.",exact=True).wait_for()
    page.get_by_label("Filter assertion").select_option("Cut-off")
    profile("Preparer")
    click("Start workpaper")
    assert "Cut-off" in page.locator('[name=title]').input_value()
    assert "Agree delivery" in page.locator('.programmeLink').inner_text()
    page.locator('.choicesList input').first.check()
    fill("result","Compared dates")
    fill("conclusion","Agreed")
    click("Submit for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    review("Manager")
    click("Completion")
    page.get_by_text("Procedures reviewed · 1 of 1",exact=False).wait_for()
    with ZipFile(export("Excel evidence pack","evidence.zip")) as archive:
        book = openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))
        register,programme,papers = book["Risk register"],book["Audit programme"],book["Workpapers"]
        assert register["O2"].value == "Reviewed" and register["P2"].value == 1
        assert programme["J2"].value == "Reviewed" and programme["D2"].value == "Cut-off"
        assert register["B2"].value == programme["B2"].value == papers["Q2"].value
        assert programme["K2"].value == papers["A2"].value and programme["E2"].value == papers["R2"].value
        assert papers["O2"].value and papers["N2"].value
    package = export("Portable audit file","risk.audit")
    copy = Path(folder)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    subprocess.run(["node","validate.mjs",copy],check=True)
    page = workspace()
    click("Import")
    page.locator('input[accept=".audit"]').set_input_files(copy)
    page.locator("dialog").wait_for(state="hidden")
    click("Risks")
    page.get_by_text("Procedures reviewed · 1 of 1",exact=False).wait_for()
    page.locator(".riskName").click()
    click("Revise risk")
    fill("procedure","Extend testing to post year-end returns")
    click("Submit risk for review")
    page.get_by_text("Reassess",exact=True).wait_for()
    page.locator(".riskStep .doc").first.click()
    page.get_by_text("The linked assessment changed",exact=False).wait_for()
    assert page.locator("#submit").is_disabled()
    page.locator('[name=response]').select_option(index=2)
    assert "Extend testing" in page.locator('.programmeLink').inner_text()
    fill("result","Also checked returns")
    click("Submit for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    assert not errors, errors
    browser.close()
    print("Risk register, coverage, evidence, review, Excel, portable restore and reassessment passed")

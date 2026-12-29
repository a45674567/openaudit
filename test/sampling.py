"""Offline sampling workflow with a one-cent observed error across 12 rows."""
from decimal import Decimal
from io import BytesIO
from pathlib import Path
import re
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
        p = browser.new_page()
        p.set_default_timeout(12000)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.goto("http://127.0.0.1:4173")
        p.locator("mark").wait_for()
        p.wait_for_function("!!navigator.serviceWorker.controller")
        p.context.set_offline(True)
        return p

    def click(name):
        page.get_by_role("button", name=name, exact=True).click()

    def fill(field, value):
        page.locator("[name="+field+"]").fill(value)

    def sample():
        click("Sampling")
        page.locator(".content summary").filter(has_text=" of ").first.click()

    def export(label, filename):
        click("Export")
        with page.expect_download() as d:
            click(label)
        d.value.save_as(Path(folder)/filename)
        return Path(folder)/filename

    page = workspace()
    click("Sampling")
    fill("size","1")
    fill("reason","Test the sample projection")
    click("Draw sample")
    page.locator(".content summary").filter(has_text=" of ").first.click()
    row = page.locator(".sampleItem button")
    recorded = Decimal(re.search(r'\$([\d,.]+)', row.inner_text()).group(1).replace(',', ''))
    row.click()
    page.get_by_label("Decision note").fill("Synthetic testing difference")
    click("Flag")
    page.get_by_placeholder("Synthetic testing difference").wait_for()
    sample()
    page.get_by_label("Audited AUD").fill(str(recorded-Decimal("0.01")))
    fill("tolerance","0.12")
    click("Save evaluation draft")
    click("Revise evaluation")
    click("Preview projection")
    page.get_by_text("At or above tolerance",exact=False).wait_for()
    fill("assessment","Check subsequent items and sampling risk")
    fill("conclusion","Investigate the one cent exception")
    click("Submit evaluation for review")
    page.get_by_text("Document each difference",exact=False).wait_for()
    page.get_by_label("Finding",exact=True).fill("Invoice was one cent lower")
    click("Preview projection")
    click("Submit evaluation for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    click("Settings")
    fill("name","Reviewer")
    click("Save")
    fill("scope","Reperformed the projection")
    click("Approve revision")
    page.get_by_text("Reviewed by Reviewer",exact=False).wait_for()
    with ZipFile(export("Excel evidence pack","out.zip")) as archive:
        book = openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))
        summary, detail = book["Sample evaluations"],book["Sample findings"]
        assert summary["C2"].value=="Reviewed"
        assert summary["G2"].value==0.01 and summary["K2"].value==0.12 and summary["N2"].value
        assert detail["H2"].value==0.01 and detail["K2"].value
        assert summary["A2"].value==book["Samples"]["H2"].value
    package = export("Portable audit file","out.audit")
    copy = Path(folder)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    subprocess.run(["node","validate.mjs",copy],check=True)
    page = workspace()
    click("Import")
    page.locator('input[accept=".audit"]').set_input_files(copy)
    page.locator("dialog").wait_for(state="hidden")
    sample()
    page.get_by_text("Reviewed by Reviewer",exact=False).wait_for()
    page.locator(".evaluation table[aria-label='Saved sample tests'] button").click()
    page.get_by_label("Decision note").fill("New evidence")
    click("Flag")
    page.get_by_placeholder("New evidence").wait_for()
    sample()
    page.get_by_text("Evidence changed",exact=False).wait_for()
    assert not page.locator(".projection").count()
    page.get_by_text("Retire this evaluation").click()
    page.get_by_label("Reason for retiring").fill("Superseded by expanded testing")
    click("Submit retirement for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    assert not errors, errors
    browser.close()
    print("Offline evaluation, threshold, Excel, restore, stale evidence and retirement passed")

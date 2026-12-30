"""Tailor, revise, review, use and reopen a synthetic revenue plan offline."""
from io import BytesIO
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright, expect

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    out = Path(os.getenv("OA50_OUTPUT", tmp))
    out.mkdir(exist_ok=True)
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    errors = []
    def offline():
        page = browser.new_page(viewport={"width": 1380, "height": 1000})
        page.set_default_timeout(15000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto("http://127.0.0.1:4173")
        page.locator("mark").wait_for()
        page.wait_for_function("!!navigator.serviceWorker.controller")
        page.context.set_offline(True)
        return page

    def click(name):
        p.get_by_role("button", name=name, exact=True).click()

    def field(name):
        return p.locator('[name="' + name + '"]')

    def profile(name):
        click("Settings")
        field("name").fill(name)
        click("Save")

    def export(label, name):
        click("Export")
        with p.expect_download() as d:
            click(label)
        d.value.save_as(out/name)

    def capture(locator, name):
        if os.getenv("OA50_OUTPUT"):
            locator.evaluate("e=>e.scrollIntoView({block:'start'})")
            p.screenshot(path=out/name, animations="disabled")

    p = offline()
    profile("Preparer")
    click("Planning")
    p.locator("summary").filter(has_text="Tailor audit programme").click()
    form = p.locator(".programme")
    form.get_by_label("Audit area").select_option("Revenue")
    field("exposure").select_option("Yes")
    for label in ("Fraud risk", "Significant risk", "Outsourced processing"):
        form.get_by_label(label, exact=True).check()
    expect(form.get_by_text("6 included · 0 excluded")).to_be_visible()
    form.locator('[value="outsourced"]').uncheck()
    field("reason").fill("Rebates and dispatch bonuses increase the risk of early revenue recognition.")
    click("Create tailored risk draft")
    assert not field("exclude-outsourced").evaluate("e=>e.validity.valid")
    field("exclude-outsourced").fill("Test the processor in the service organisation programme.")
    p.set_viewport_size({"width": 412, "height": 900})
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    p.set_viewport_size({"width": 1380, "height": 1000})
    capture(form,"Selection.png")
    click("Create tailored risk draft")
    expect(p.get_by_text("Draft created. Complete")).to_be_visible()
    click("Risks")
    p.locator(".riskName").click()
    expect(p.get_by_text("Excluded · Completeness")).to_be_visible()
    profile("Senior")
    click("Revise risk")
    field("controls").fill("Inspect shipping release controls and inspect exception reports.")
    field("procedure").first.fill("Trace June invoices to customer acceptance and signed dispatch records.")
    click("Submit risk for review")
    expect(p.get_by_role("alert").filter(has_text="Explain the changes")).to_be_visible()
    field("change").fill("The contract requires acceptance before revenue recognition.")
    click("Submit risk for review")
    expect(p.get_by_text("Another auditor")).to_be_visible()
    expect(p.locator(".startPaper")).to_have_count(0)
    profile("Preparer")
    expect(p.get_by_text("Another auditor")).to_be_visible()
    expect(field("scope")).to_have_count(0)
    click("Workpapers")
    expect(field("response")).to_have_count(0)
    click("Risks")
    p.locator(".riskName").click()
    profile("Reviewer")
    field("scope").fill("Reviewed the risk, exclusion, alternative work and revised acceptance test.")
    click("Approve revision")
    expect(p.get_by_text("Reviewed by Reviewer")).to_be_visible()
    expect(p.locator(".startPaper")).to_have_count(5)
    capture(p.locator(".risks article"),"Review.png")
    profile("Senior")
    p.locator(".startPaper").first.click()
    p.locator(".choicesList input").first.check()
    field("result").fill("Agreed the June invoice to dispatch and acceptance.")
    field("conclusion").fill("No difference on this synthetic item.")
    click("Submit for review")
    expect(p.get_by_text("Another auditor")).to_be_visible()
    export("Excel evidence pack", "Evidence.zip")
    with ZipFile(out/"Evidence.zip") as z:
        book = load_workbook(BytesIO(z.read("Working paper.xlsx")))
        ws = book["Programme decisions"]
        assert ws.max_row == 7
        assert ws["A2"].value == book["Risk register"]["B2"].value
        assert ws["O7"].value == "Excluded" and ws["P7"].value.startswith("Test the processor")
        assert ws["R2"].value.startswith("Trace June") and ws["U2"].value == "Reviewer"
        assert ws["S2"].value.startswith("The contract")
        assert ws["Q2"].value == book["Workpapers"]["R2"].value
    export("Verified portable 2.0", "Revenue.audit")
    subprocess.run(["node", "validate.mjs", out/"Revenue.audit"], check=True)
    p = offline()
    click("Import")
    p.locator('input[accept=".audit"]').set_input_files(out/"Revenue.audit")
    p.locator("dialog").wait_for(state="hidden")
    click("Risks")
    p.locator(".riskName").click()
    expect(p.get_by_text("Reviewed by Reviewer")).to_be_visible()
    click("Revise risk")
    field("procedure").first.fill("Extend testing to July returns and compare acceptance dates.")
    field("change").fill("Follow up late returns identified at review.")
    click("Submit risk for review")
    expect(p.get_by_text("Reassess", exact=True)).to_be_visible()
    expect(p.locator(".startPaper")).to_have_count(0)
    export("Verified portable 2.0", "Reassessment.audit")
    assert not errors, errors
    browser.close()
    print("Offline programme selection, independent approval, export, restore and reopened work passed.")

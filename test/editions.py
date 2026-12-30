"""Offline firm authoring, review, distribution, edition updates and engagement snapshots."""
from pathlib import Path
from zipfile import ZipFile
from tempfile import TemporaryDirectory
from io import BytesIO
from hashlib import sha256
import os
import json
import shutil
import subprocess
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright, expect

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    out = Path(os.getenv("OA51_OUTPUT", tmp))
    out.mkdir(exist_ok=True)
    errors = []
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    def workspace():
        p = browser.new_page(viewport={"width": 1400, "height": 1000})
        p.set_default_timeout(17000)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.goto("http://127.0.0.1:4173/")
        p.locator("mark").wait_for()
        p.wait_for_function("!!navigator.serviceWorker.controller")
        p.context.set_offline(True)
        return p

    def click(label):
        p.get_by_role("button", name=label, exact=True).click()

    def summary(label):
        p.locator("summary").filter(has_text=label).first.click()

    def profile(name):
        click("Settings")
        p.locator("dialog [name=name]").fill(name)
        click("Save")

    def download(label, name):
        with p.expect_download() as f:
            click(label)
        f.value.save_as(out/name)

    def capture(name):
        if os.getenv("OA51_OUTPUT"):
            p.screenshot(path=out/name, animations="disabled")

    p = workspace()
    profile("Jordan")
    click("Firm quality")
    click("Workspace")
    p.get_by_label("Restore firm backup").set_input_files("examples/firm.json")
    click("Methodology")
    click("New methodology")
    p.get_by_label("Methodology title").fill("Revenue recognition")
    p.get_by_label("Audit area").select_option("Revenue")
    terms = "Compare customer acceptance dates with the June revenue ledger."
    extended = "Trace customer acceptance to the June ledger and inspect July returns."
    p.get_by_label("Procedure text").fill(terms)
    p.locator(".methodRule").get_by_label("Assertion").select_option("Cut-off")
    click("Add procedure")
    other = p.locator(".methodRule").last
    other.get_by_label("Include when").select_option("fraud")
    other.get_by_label("Procedure text").fill("Inspect manual revenue reversals authorised after close.")
    p.set_viewport_size({"width": 410, "height": 850})
    assert p.locator(".firm").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    p.set_viewport_size({"width": 1400, "height": 1000})
    for n in (1, 2):
        if n == 2:
            click("Create next edition")
            expect(p.get_by_label("Procedure text").first).to_have_value(terms)
            p.get_by_label("Procedure text").first.fill(extended)
            p.get_by_label("Reason for revision").fill("Extend the year-end cut-off window.")
        click("Save edition draft")
        expect(p.get_by_text("A different firm director")).to_be_visible()
        expect(p.get_by_text("Export methodology")).to_have_count(0)
        profile("Mia")
        summary("Review edition")
        p.get_by_label("Review scope").fill("Checked policy changes and the fraud condition.")
        click("Approve edition")
        filename = f"Edition-{n}.json"
        download("Export methodology", filename)
        data = (out/filename).read_bytes()
        expect(p.get_by_text(sha256(data).hexdigest())).to_be_visible()
        ed = json.loads(data)
        assert ed["edition"] == n and len(ed["rules"]) == 2
        assert not any(w in data for w in (b"Jordan", b"Mia", b"Banksia", b"policy changes"))
        if n == 2:
            capture("Firm.png")
            click("Workspace")
            download("Back up firm", "Firm.json")
            download("Export firm Excel", "Firm.xlsx")
            click("Close")
            summary("Withdraw edition")
            p.get_by_label("Reason for withdrawal").fill("Superseded policy")
            click("Confirm withdrawal")
            expect(p.locator(".editionPanel").get_by_text("Withdrawn", exact=True)).to_be_visible()
            expect(p.get_by_text("Export methodology")).to_have_count(0)
        profile("Jordan")
        if n == 1:
            click("Planning")
            summary("Tailor audit programme")
            summary("Load firm methodology")
            p.get_by_label("Methodology file").set_input_files(out/filename)
            click("Use this edition")
            p.locator("[name=exposure]").select_option("No")
            expect(p.locator(".proposal")).to_have_count(3)
            p.get_by_label("Fraud risk", exact=True).check()
            expect(p.locator(".proposal")).to_have_count(5)
            p.get_by_label("Tailoring and exclusion reasons").fill("Review manual postings and June acceptance dates.")
            click("Create tailored risk draft")
            expect(p.get_by_text("Draft created. Complete")).to_be_visible()
            click("Firm quality")
            click("Methodology")
    # Import both historical files in an isolated engagement. The imported
    # files carry no automatic withdrawal or firm approval into the plan.
    p = workspace()
    click("Planning")
    summary("Tailor audit programme")
    summary("Load firm methodology")
    for n in (1, 2):
        p.get_by_label("Methodology file").set_input_files(out/f"Edition-{n}.json")
        click("Use this edition")
        p.locator("[name=exposure]").select_option("No")
        p.get_by_label("Fraud risk", exact=True).check()
        p.get_by_label("Tailoring and exclusion reasons").fill("Inspect the June cut-off and unusual manual entries.")
        click("Create tailored risk draft")
        expect(p.get_by_text("Draft created. Complete")).to_be_visible()
    p.get_by_label("Methodology file").set_input_files(out/"Edition-1.json")
    expect(p.get_by_text("This edition is older")).to_be_visible()
    click("Risks")
    expect(p.locator(".riskName")).to_have_count(2)
    click("Audit programme")
    expect(p.get_by_text(terms, exact=True)).to_be_visible()
    expect(p.get_by_text(extended, exact=True)).to_be_visible()
    expect(p.locator(".startPaper")).to_have_count(0)
    click("Export")
    download("Excel evidence pack", "Evidence.zip")
    click("Export")
    download("Verified portable 2.0", "Editions.audit")
    subprocess.run(["node", "validate.mjs", out/"Editions.audit"], check=True)
    with ZipFile(out/"Evidence.zip") as z:
        book = load_workbook(BytesIO(z.read("Working paper.xlsx")))
        rows = list(book["Programme decisions"].values)[1:]
        assert len(rows)==10 and {r[23] for r in rows} == {1,2}
        assert {r[25] for r in rows} == {json.loads((out/f"Edition-{n}.json").read_bytes())["revision"] for n in (1,2)}
    assert load_workbook(out/"Firm.xlsx")["Methodology"].max_row == 9
    p = workspace()
    click("Import")
    p.locator('input[accept=".audit"]').set_input_files(out/"Editions.audit")
    p.locator("dialog").wait_for(state="hidden")
    click("Risks")
    p.locator(".riskName").first.click()
    summary("All firm rules")
    capture("Plan.png")
    click("Firm quality")
    click("Workspace")
    p.get_by_label("Restore firm backup").set_input_files(out/"Firm.json")
    click("Methodology")
    expect(p.get_by_text("Export methodology")).to_be_visible()
    assert not errors, errors
    browser.close()
    print("Firm editions, approval, local distribution, conflict checks, both workbooks and restore passed.")

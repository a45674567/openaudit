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
    out = Path(os.getenv("OA52_OUTPUT", tmp))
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
        if os.getenv("OA52_OUTPUT"):
            p.screenshot(path=out/name, animations="disabled")

    start, end = "2025-07-01", "2026-06-30"
    references = "Synthetic compilation register A · ASA 315 and ASA 330"
    note = "The June year-end agrees to the engagement terms. Checked the illustrative register and transition dates."
    def assess():
        p.get_by_label("Engagement start date").fill(start)
        p.get_by_label("Engagement end date").fill(end)
        p.get_by_label("Why this edition applies").fill(note)

    p = workspace()
    profile("Jordan")
    click("Firm quality")
    click("Workspace")
    p.get_by_label("Restore firm backup").set_input_files("examples/firm.json")
    click("Methodology")
    click("New methodology")
    p.get_by_label("Methodology title").fill("Revenue recognition")
    p.get_by_label("Audit area").select_option("Revenue")
    p.get_by_label("Reporting period label").fill("FY 2026")
    p.get_by_label("Period start", exact=True).fill(start)
    p.get_by_label("Period end", exact=True).fill(end)
    p.get_by_label("AUASB compilation references").fill(references)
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
        assert ed["format"] == "OpenAudit Methodology 2"
        assert ed["period"] == dict(label="FY 2026", start=start, end=end, standards=references)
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
            assess()
            p.get_by_label("Engagement start date").fill("2025-07-02")
            click("Create tailored risk draft")
            expect(p.get_by_text("The engagement dates differ")).to_be_visible()
            assess()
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
    for value, warning in [
        (dict(ed, period=dict(ed["period"], label="FY 2025")), "Reporting period mismatch"),
        (dict({k:v for k,v in ed.items() if k!="period"}, format="OpenAudit Methodology 1"), "This legacy edition"),
    ]:
        p.get_by_label("Methodology file").set_input_files({
            "name":"test.json", "mimeType":"application/json", "buffer":json.dumps(value).encode()
        })
        expect(p.get_by_text(warning)).to_be_visible()
        expect(p.get_by_text("Use this edition")).to_have_count(0)
    for n in (1, 2):
        p.get_by_label("Methodology file").set_input_files(out/f"Edition-{n}.json")
        click("Use this edition")
        expect(p.get_by_label("Why this edition applies")).to_have_value("")
        assess()
        p.set_viewport_size({"width":410, "height":850})
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        p.set_viewport_size({"width":1400, "height":1000})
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
    assessment = subprocess.run(
        ["node", "validate.mjs", "--standards", "--json", out/"Editions.audit"],
        capture_output=True, text=True,
    )
    assert assessment.returncode == 1  # Both plans are still drafts.
    result = json.loads(assessment.stdout)
    assert result["integrity"]
    check, = [c for c in result["standards"]["checks"] if c["code"] == "methodology-period"]
    assert check["result"] == "Attention"
    with ZipFile(out/"Evidence.zip") as z:
        book = load_workbook(BytesIO(z.read("Working paper.xlsx")))
        rows = list(book["Programme decisions"].values)[1:]
        assert len(rows)==10 and {r[23] for r in rows} == {1,2}
        assert {r[25] for r in rows} == {json.loads((out/f"Edition-{n}.json").read_bytes())["revision"] for n in (1,2)}
        assert set(check["revisions"]) == {r[0] for r in rows}
        assert all(r[26:] == ("FY 2026", start, end, references, note) for r in rows)
    firm = list(load_workbook(out/"Firm.xlsx")["Methodology"].values)[1:]
    assert len(firm) == 8 and all(r[12:] == ("FY 2026", start, end, references) for r in firm)
    p = workspace()
    click("Import")
    p.locator('input[accept=".audit"]').set_input_files(out/"Editions.audit")
    p.locator("dialog").wait_for(state="hidden")
    click("Risks")
    p.locator(".riskName").first.click()
    summary("All firm rules")
    expect(p.get_by_text(note, exact=False)).to_be_visible()
    expect(p.get_by_text(references, exact=False)).to_be_visible()
    capture("Plan.png")
    click("Firm quality")
    click("Workspace")
    p.get_by_label("Restore firm backup").set_input_files(out/"Firm.json")
    click("Methodology")
    expect(p.get_by_text("Export methodology")).to_be_visible()
    click("Completion")
    summary("Australian standards checks")
    expect(p.get_by_text("Complete and independently review the period assessments")).to_be_visible()
    assert not errors, errors
    browser.close()
    print("Firm editions, approval, local distribution, conflict checks, both workbooks and restore passed.")

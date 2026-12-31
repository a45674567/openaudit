"""Prior-year review runs offline with two synthetic reporting profiles."""
from pathlib import Path
from tempfile import TemporaryDirectory
from io import BytesIO
from zipfile import ZipFile
import runpy
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright, expect
import hashlib, json, os, shutil, subprocess

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(os.getenv("OA_COMPARATIVE_OUTPUT", tmp))
    subprocess.run(["node", "test/continuity.test.ts"], check=True,
                   env=dict(os.environ, OA_COMPARATIVE_OUTPUT=str(root)))
    for name in ["Previous.audit", "Current.audit"]:
        for cmd in [["node", "validate.mjs"], ["python", "specifications/portable.py"]]:
            subprocess.run([*cmd, str(root/name)], check=True)
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    p = browser.new_page(viewport={"width":1400,"height":950})
    errors = []
    p.on("pageerror", lambda err: errors.append(str(err)))
    p.set_default_timeout(15000)
    def click(label):
        p.get_by_role("button", name=label, exact=True).click()
    p.goto("http://127.0.0.1:4173")
    p.locator("mark").wait_for()
    p.wait_for_function("!!navigator.serviceWorker.controller")
    p.context.set_offline(True)
    click("Import")
    p.locator('dialog input[accept=".audit"]').set_input_files(root/"Current.audit")
    p.locator("dialog").wait_for(state="hidden")
    p.reload()
    click("Reporting")
    for name in ["Financial statement preparation","Check prior-year comparatives"]:
        p.locator("summary").filter(has_text=name).first.click()
    field=p.get_by_label("Prior-year snapshot")
    field.set_input_files(root/"Previous.audit")
    click("Compare prior year")
    box=p.get_by_role("region",name="Comparative results")
    expect(box).to_contain_text("22 lines checked · 11 exceptions · Entity name only")
    expect(box).to_contain_text("No rollover link")
    table=box.get_by_role("region",name="Prior balances and statement lines")
    expect(table.locator("tbody tr")).to_have_count(11)
    box.get_by_label("Show results").select_option("Account")
    expect(table.locator("tbody tr")).to_have_count(2)
    box.get_by_label("Search comparatives").fill("Equity")
    expect(table.locator("tbody tr")).to_have_count(1)
    expect(table.locator("tbody td").last).to_have_text("-0.01")
    table.locator("summary").first.click()
    expect(box).to_contain_text("Equity")
    box.get_by_label("Search comparatives").fill("")
    box.evaluate("el=>el.scrollIntoView({block:'center'})")
    if os.getenv("OA_COMPARATIVE_OUTPUT"):
        p.screenshot(path=root/"comparatives.png",animations="disabled")
    click("Hide sidebar")
    p.set_viewport_size({"width":410,"height":850})
    assert box.evaluate("e=>e.scrollWidth<=e.clientWidth+1 && e.getBoundingClientRect().right<=innerWidth+1")
    with p.expect_download() as download:
        click("Download all comparatives")
    download.value.save_as(root/"Comparatives.json")
    data=json.loads((root/"Comparatives.json").read_text())
    assert len(data["rows"])==22 and data["exceptions"]==11
    assert data["fileHash"]==hashlib.sha256((root/"Previous.audit").read_bytes()).hexdigest()
    assert data["prior"]["report"]!=data["current"]["report"]
    assert data["prior"]["period"]=="2025-06-30"
    def export(label, name):
        with p.expect_download() as saved:
            click(label)
        saved.value.save_as(root/name)

    def replay(name, status=0):
        cmd=["node","validate.mjs","--json","--comparatives",str(root/name),
             str(root/"Current.audit"),str(root/"Previous.audit")]
        ran=subprocess.run(cmd, capture_output=True, text=True)
        assert ran.returncode==status,ran.stderr
        return json.loads(ran.stdout)

    p.set_viewport_size({"width":1400,"height":950})
    click("Show sidebar")
    def open_schedule():
        box.locator("summary").filter(has_text="Reconcile comparative changes").click()
    open_schedule()
    schedule=p.get_by_role("region",name="Comparative adjustments")
    expect(schedule).to_contain_text("2 open accounts · 9 open statement lines")
    click("Add comparative change")
    schedule.get_by_label("Change reference").fill("R1")
    schedule.get_by_label("Reason for change").fill("Synthetic correction of opening cash and equity.")
    schedule.get_by_label("Evidence reference").fill("Workshop reconciliation 1")
    click("Use outstanding amounts")
    expect(schedule.get_by_label("Signed AUD 1")).to_have_value("-0.01")
    amount=schedule.get_by_label("Signed AUD 2")
    amount.fill("0.02")
    click("Apply change")
    expect(schedule.get_by_role("alert")).to_contain_text("Each journal must balance")
    amount.fill("0.01")
    click("Apply change")
    expect(schedule).to_contain_text("0 open accounts · 9 open statement lines")
    expect(p.get_by_role("button",name="Save comparative workpaper")).to_be_disabled()
    export("Save adjustments","Open.json")
    assert replay("Open.json",1)["openStatements"]==9
    schedule.locator("summary").filter(has_text="R1 · Restatement").click()
    click("Edit change")
    effects=schedule.get_by_role("checkbox")
    expect(effects).to_have_count(9)
    for effect in effects.all():
        effect.check()
    click("Update change")
    expect(schedule).to_contain_text("0 open accounts · 0 open statement lines · 1 change")
    schedule.evaluate("el=>el.scrollIntoView({block:'center'})")
    if os.getenv("OA_COMPARATIVE_OUTPUT"):
        p.screenshot(path=root/"reconciliation.png",animations="disabled")
    export("Save adjustments","Adjustments.json")
    finished=replay("Adjustments.json")
    assert finished["open"]==0
    assert [a["residual"] for a in finished["accounts"]]==["0.00","0.00"]
    export("Export reconciliation","Reconciliation.xlsx")
    book=load_workbook(root/"Reconciliation.xlsx")
    assert book["Presentation"].max_row==10 and book["Postings"].max_row==3
    assert book["Account reconciliation"]["G2"].value=="0.00"
    assert book["Sources"]["B8"].value==data["fileHash"]
    other=json.loads((root/"Adjustments.json").read_text())
    other["snapshot"]="0"*64
    (root/"Other.json").write_text(json.dumps(other))
    assert "error" in replay("Other.json",1)
    resume=schedule.get_by_label("Resume adjustments")
    resume.set_input_files(root/"Other.json")
    expect(schedule.get_by_role("alert")).to_contain_text("different comparison")
    resume.set_input_files(root/"Open.json")
    click("Keep current schedule")
    expect(field).to_be_disabled()
    click("Start another comparison")
    click("Keep comparison")
    expect(schedule).to_contain_text("0 open statement lines")
    click("Start another comparison")
    click("Clear comparison")
    click("Compare prior year")
    open_schedule()
    expect(schedule).to_contain_text("2 open accounts")
    resume.set_input_files(root/"Adjustments.json")
    expect(schedule).to_contain_text("0 open accounts · 0 open statement lines")
    click("Hide sidebar")
    p.set_viewport_size({"width":410,"height":850})
    assert schedule.evaluate("e=>e.scrollWidth<=e.clientWidth+1 && e.getBoundingClientRect().right<=innerWidth+1")
    schedule.locator("summary").filter(has_text="R1 · Restatement").click()
    click("Remove change")
    click("Confirm removal")
    expect(schedule).to_contain_text("2 open accounts · 9 open statement lines")
    field.set_input_files(root/"Current.audit")
    expect(box).to_have_count(0)
    click("Compare prior year")
    p.get_by_text("Choose a different engagement for the preceding year.").wait_for()
    expect(box).to_have_count(0)
    p.set_viewport_size({"width":1400,"height":950})
    click("Show sidebar")
    field.set_input_files(root/"Previous.audit")
    click("Compare prior year")
    open_schedule()
    resume.set_input_files(root/"Adjustments.json")
    click("Save comparative workpaper")
    p.get_by_text("Comparative draft saved",exact=False).wait_for()
    def open_paper():
        click("Workpapers")
        p.get_by_role("button",name="Comparative reconciliation",exact=False).first.click()
    open_paper()
    p.locator('textarea[name=conclusion]').fill("Reconciled the synthetic opening difference.")
    click("Submit for review")
    p.get_by_text("Another auditor must review",exact=False).wait_for()
    click("Export")
    export("Verified portable 2.0","Submitted.audit")
    p.close()

    # Use a different browser storage partition for the reviewer.
    p=browser.new_page(viewport={"width":1400,"height":950})
    p.on("pageerror", lambda err: errors.append(str(err)))
    p.set_default_timeout(15000)
    p.goto("http://127.0.0.1:4173")
    p.locator("mark").wait_for()
    p.wait_for_function("!!navigator.serviceWorker.controller")
    p.context.set_offline(True)
    click("Import")
    p.locator('dialog input[accept=".audit"]').set_input_files(root/"Submitted.audit")
    p.locator("dialog").wait_for(state="hidden")
    click("Settings")
    p.locator('dialog [name=name]').fill("Taylor")
    click("Save")
    open_paper()
    p.get_by_label("Review prior snapshot").set_input_files(root/"Previous.audit")
    returned=json.loads((root/"Adjustments.json").read_text())
    returned["changes"][0]["reason"]="Different explanation"
    (root/"Edited.json").write_text(json.dumps(returned))
    review=p.get_by_label("Review adjustments")
    review.set_input_files(root/"Edited.json")
    click("Replay comparison")
    p.get_by_text("The files do not match",exact=False).wait_for()
    expect(p.get_by_role("button",name="Approve comparative revision")).to_have_count(0)
    review.set_input_files(root/"Adjustments.json")
    click("Replay comparison")
    details=p.get_by_role("region",name="Comparative replay")
    expect(details).to_contain_text("Replay matched")
    review.set_input_files(root/"Edited.json")
    expect(details).to_have_count(0)
    review.set_input_files(root/"Adjustments.json")
    click("Replay comparison")
    details.locator("summary").first.click()
    expect(details).to_contain_text("Workshop reconciliation 1")
    details.locator("summary").first.click()
    p.locator('textarea[name=scope]').fill("Reperformed the signed accounts and checked all related statement disclosures.")
    details.evaluate("el=>el.scrollIntoView({block:'center'})")
    if os.getenv("OA_COMPARATIVE_OUTPUT"):
        p.screenshot(path=root/"review.png",animations="disabled")
    click("Approve comparative revision")
    p.get_by_text("Reviewed by Taylor",exact=False).wait_for()
    click("Export")
    export("Excel evidence pack","Review.zip")
    click("Export")
    export("Verified portable 2.0","Reviewed.audit")
    for cmd in [["node","validate.mjs"],["python","specifications/portable.py"]]:
        subprocess.run([*cmd,str(root/"Reviewed.audit")],check=True)
    key="org.openaudit.comparative-review"
    receipt="org.openaudit.comparative-replay"
    with ZipFile(root/"Reviewed.audit") as package:
        history=list(map(json.loads,package.read("audit-trail.jsonl").splitlines()))
        assert sum(key in v.get("extensions",{}) for v in history)==2
        approval,=[v for v in history if receipt in v.get("extensions",{})]
        assert approval["by"]=="Taylor" and approval["extensions"][receipt]["snapshot"]==data["fileHash"]
        assert b"Synthetic correction of opening cash" not in package.read("audit-trail.jsonl")
        verify=runpy.run_path("specifications/portable.py")["check_comparatives"]
        lookup={e["id"]:e for e in history}
        for bad in [dict(approval,extensions={}),dict(approval,by="Local auditor")]:
            try:
                verify(bad,lookup,set())
            except ValueError as err:
                assert "comparative replay" in str(err),err
            else:
                raise AssertionError("Missing replay or self-review accepted")
    with ZipFile(root/"Review.zip") as package:
        sheet=load_workbook(BytesIO(package.read("Working paper.xlsx")))["Comparative reviews"]
        assert sheet.max_row==3 and sheet["M3"].value=="Taylor"
        assert sheet["J3"].value==approval["extensions"][receipt]["schedule"]
    assert not errors,errors
    browser.close()
    print("Prior-year comparison, signed balances, filtering, download and invalidation passed offline")

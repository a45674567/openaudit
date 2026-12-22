"""Offline filing, amendment review, retention and portable archive validation."""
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

    sample=os.getenv("OPENAUDIT_ARCHIVE_SAMPLE")
    def wait(text):
        page.get_by_text(text,exact=False).first.wait_for()
    def filed():
        page.locator(".filing form").wait_for(state="detached")
        assert not page.locator(".filing [role=alert]").count()
    source=Path(tmp)/"base.audit"
    if len(sys.argv)>1:
        source=Path(sys.argv[1])
    else:
        subprocess.run(["node","--input-type=module","-e","""
            import {filingFixture} from './test/filing-fixture.ts';
            import {snapshot} from './src/archive.ts';
            import {writeFileSync} from 'node:fs';
            writeFileSync(process.argv[1],await snapshot((await filingFixture()).work));
            """,str(source)],check=True)
    page=workspace()
    with ZipFile(source) as existing:
        version=json.loads(existing.read("manifest.json"))["version"]
    import_file(source)
    actor("Pat")
    click("File assembly")
    assert page.get_by_role("button",name="Record report date").is_disabled()
    click("View completion")
    page.locator(".standards summary").click()
    assert "1 needs attention" in page.locator(".standards summary").inner_text()
    values(summary="Considered all procedures, misstatements and subsequent events.",
           quality="Partner clearance and independent review recorded.",
           report="Reviewed proposed reporting position and disclosures.")
    click("Record assessment")
    wait("Current assessment recorded")
    page.locator(".standards summary").filter(has_text="0 need attention").wait_for()
    if sample:
        page.locator(".content").evaluate("e=>e.scrollTop=0")
        page.screenshot(path=sample+"-checks.png")
    click("File assembly")
    click("Record report date")
    values(reference="Training report TR-2026-09, recorded separately.",
           group="2026-09-24",policy="Corporations Act engagement. Seven years from the report, extended as required by firm policy.")
    assert page.locator("[name=retainUntil]").input_value()=="2033-09-10"
    page.locator("[name=confirm]").check()
    click("Freeze original work")
    filed()
    wait("Administrative assembly")
    assert page.get_by_role("button",name="Import",exact=True).is_disabled()
    click("Complete assembly")
    fill("date","2026-11-10")
    assert page.locator("[name=late]").is_visible()
    values(date="2026-10-08",index="Index agreed to the signed completion checklist and all retained evidence cross-references.",
           custody="Training archive A-2026. Restore verified on a separate device and custody assigned to the records lead.")
    for key in ("complete","preserved"):
        page.locator(f"[name={key}]").check()
    click("Lock final file")
    filed()
    wait("Final file locked")
    click("Add addendum")
    page.locator("[name=source]").select_option(value=page.locator("[name=source] option").filter(has_text="paper ·").first.get_attribute("value"))
    page.locator("[name=type]").select_option(index=1)
    values(date="2026-10-12",reason="A supplier reported a possible duplicate invoice after assembly.",
           change="Added the reconciliation and follow-up to the original testing record.",
           procedures="Compared the supplier statement with payments and invoice references.",
           evidence="Supplier email and reconciliation retained in supplemental file ADD-01.",
           conclusion="The second reference is a statement entry. No duplicate posting identified.",
           impact="No amendment to the proposed report. Discussed with the partner.")
    click("Save record")
    filed()
    wait("Awaiting review by someone")
    assert not page.get_by_role("button",name="Review addendum").count()
    actor("Morgan")
    click("Review addendum")
    values(date="2026-10-13",extent="Checked the supplier correspondence and reconciled the posting. Agreed the conclusion and report assessment.")
    page.locator("[name=outcome]").select_option(label="Accepted")
    click("Save record")
    filed()
    actor("Pat")
    click("Manage retention")
    page.locator("[name=action]").select_option(label="Place hold")
    values(date="2026-10-15",reason="Preserve all records pending the training inspection.")
    click("Save record")
    filed()
    wait("Hold active")
    page.set_viewport_size({"width":390,"height":800})
    assert page.locator(".filing").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    page.set_viewport_size({"width":1300,"height":970})
    page.locator(".content").evaluate("e=>e.scrollTop=0")
    page.locator("aside").evaluate("e=>e.scrollTop=0")
    page.mouse.move(1,1)
    if sample:
        page.screenshot(path=sample+"-assembly.png")
    click("Workpapers")
    assert page.get_by_role("button",name="New workpaper").is_disabled()
    wait("Original work is read-only")
    click("View filing history")
    package=export("Portable audit file","file.audit")
    excel=export("Excel evidence pack","file.zip")
    with ZipFile(package) as archive:
        assert json.loads(archive.read("manifest.json"))["version"]=="1."+str(max(11,int(version.split(".")[1])))
        ids=json.loads(archive.read("archive/filing.json"))
        assert len(ids)==5
    with ZipFile(excel) as archive:
        book=openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))
        assert [r[0] for r in list(book["File assembly"].values)[1:]]==ids
        assert book["File assembly"]["D5"].value=="Morgan"
        assert dict(list(book["Summary"].values)[1:])["Retention hold"]=="Active"
    copy=Path(tmp)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    checks=subprocess.check_output(["node","validate.mjs","--standards","--json",copy],text=True)
    assert json.loads(checks)["standards"]["attention"]==0
    page=workspace()
    import_file(copy)
    click("File assembly")
    wait("Hold active")
    wait("Final file locked")
    assert not errors,errors
    if sample:
        shutil.copyfile(package,sample+"-synthetic.audit")
        shutil.copyfile(excel,sample+"-excel.zip")
    browser.close()
    print("Offline assembly, lock, exceptional addendum, separate review, hold and round trip passed.")

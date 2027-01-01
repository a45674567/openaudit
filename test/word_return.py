"""Offline Word handoff using the same reviewed inventory and draft as Excel."""
from hashlib import sha256
from io import BytesIO
import json
import os
import runpy
import subprocess
from zipfile import ZipFile, ZIP_DEFLATED

from openpyxl import load_workbook
from playwright.sync_api import expect


def exercise_word(browser, root):
    with ZipFile(root/"accounts.zip") as z:
        original = z.read("Draft accounts.docx")
    (root/"Original.docx").write_bytes(original)
    with ZipFile(BytesIO(original)) as source, ZipFile(root/"Edited.docx", "w", ZIP_DEFLATED) as out:
        for part in source.namelist():
            data = source.read(part)
            if part == "word/document.xml":
                assert data.count(b"The July sale supports the $10 write-down.") == 1
                data = data.replace(b"The July sale supports the $10 write-down.", b"The July sale is still under review.")
            out.writestr(part, data)

    page = browser.new_page(viewport={"width":1400,"height":950})
    page.set_default_timeout(16000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("http://127.0.0.1:4173")
    page.locator("mark").wait_for()
    page.wait_for_function("!!navigator.serviceWorker.controller")
    page.context.set_offline(True)

    def click(name):
        page.get_by_role("button", name=name, exact=True).click()

    def download(name, filename):
        with page.expect_download() as dl:
            click(name)
        dl.value.save_as(root/filename)

    def wait(message):
        page.get_by_text(message, exact=False).first.wait_for()

    click("Import")
    page.locator('dialog input[accept=".audit"]').set_input_files(root/"Inventory.audit")
    page.locator("dialog").wait_for(state="hidden")
    click("Reporting")
    page.locator("summary").filter(has_text="Check returned accounts").first.click()
    page.get_by_label("Returned draft format").select_option("Word")
    page.get_by_label("Original Preparation.json").set_input_files(root/"Preparation.json")
    results = page.get_by_role("region", name="Returned draft results")

    def check(filename):
        page.get_by_label("Returned Word document", exact=True).set_input_files(root/filename)
        expect(results).to_have_count(0)
        click("Compare returned draft")

    check("Edited.docx")
    expect(results).to_contain_text("1 difference · 1 open")
    expect(results).to_contain_text("Note 3 · Inventory")
    expect(results).to_contain_text("The July sale is still under review.")
    expect(results).to_contain_text("The July sale supports the $10 write-down.")
    expect(results.locator(".wordChange")).to_have_text(
        ["supports the $10 write-down.", "is still under review."])
    explanation = "Traced the July sale to the example. Requested restoration of the original wording."
    results.get_by_label("Explanation for Word!P").fill(explanation)
    results.evaluate("el=>el.scrollIntoView({block:'start'})")
    if os.getenv("OA42_OUTPUT"):
        page.screenshot(path=root/"word-comparison.png", animations="disabled")
    download("Download Word differences", "Differences.xlsx")
    sheet = load_workbook(root/"Differences.xlsx")["Exceptions"]
    assert sheet["B2"].value.startswith("Word!P") and not sheet["B2"].hyperlink
    assert sheet["G2"].value == explanation
    assert sheet["H2"].value == sha256((root/"Edited.docx").read_bytes()).hexdigest()
    click("Save accounts check")
    wait("Returned accounts saved in Workpapers.")
    check("Edited.docx")
    expect(results.get_by_label("Explanation for Word!P")).to_have_value(explanation)
    check("Original.docx")
    expect(results).to_contain_text("0 differences · 0 open · 1 no longer seen")
    click("Save accounts check")
    wait("Returned accounts saved in Workpapers.")
    click("Workpapers")
    page.get_by_role("button",name="Returned Word ·",exact=False).first.click()
    page.locator('textarea[name=conclusion]').fill("Traced the restored wording to the inventory workpaper.")
    click("Submit for review")
    wait("Another auditor must review")
    click("Settings")
    page.locator('dialog [name=name]').fill("Taylor")
    click("Save")
    page.locator('textarea[name=scope]').fill("Rechecked the July sale and original Note 3.")
    click("Approve revision")
    wait("Reviewed by Taylor")
    click("Export")
    download("Verified portable 2.0","Word.audit")
    click("Export")
    download("Excel evidence pack","Word.zip")
    with ZipFile(root/"Word.zip") as z:
        log = load_workbook(BytesIO(z.read("Working paper.xlsx")))["Returned accounts"]
        assert sorted(row[10] for row in list(log.values)[1:]) == sorted(
            ["Explained","No differences","No longer seen","No differences","No longer seen"])
    for cmd in [["node","validate.mjs"],["python","specifications/portable.py"]]:
        subprocess.run([*cmd,str(root/"Word.audit")],check=True)
    with ZipFile(root/"Word.audit") as z:
        history=list(map(json.loads,z.read("audit-trail.jsonl").splitlines()))
    verify=runpy.run_path("specifications/portable.py")["check_word_return"]
    lookup={e["id"]:e for e in history}
    reviews={e["payload"]["revision"] for e in history if e["payload"]["kind"]=="review"}
    key="org.openaudit.returned-accounts"
    papers=[e for e in history if key in e.get("extensions",{})]
    assert len(papers)==3 and len({e["target"] for e in papers})==1
    draft,corrected,submitted=papers
    bad=json.loads(json.dumps(corrected))
    bad["extensions"][key]["cleared"]=[]
    approval,=[e for e in history if e["payload"].get("revision")==submitted["id"]]
    for invalid in [bad,dict(submitted,extensions={}),dict(approval,by=draft["by"])]:
        try:
            verify(invalid,lookup,reviews)
        except ValueError as error:
            assert "Word" in str(error)
        else:
            raise AssertionError("Invalid Word history accepted")
    assert not errors, errors
    page.close()

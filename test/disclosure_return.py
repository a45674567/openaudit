"""Reassess a reviewed Word correction, release an assessed pack and reopen it."""
from io import BytesIO
from zipfile import ZipFile
import json
import os
import runpy
import subprocess
from openpyxl import load_workbook
from playwright.sync_api import expect


def exercise_disclosure(browser, root):
    p = browser.new_page(viewport={"width": 1420, "height": 960})
    p.set_default_timeout(20000)
    errors = []
    p.on("pageerror", lambda err: errors.append(str(err)))
    p.goto("http://127.0.0.1:4173")
    p.locator("mark").wait_for()
    p.wait_for_function("!!navigator.serviceWorker.controller")
    p.context.set_offline(True)

    def click(name):
        p.get_by_role("button", name=name, exact=True).click()

    def expand(name):
        p.locator("summary").filter(has_text=name).first.click()

    def wait(text):
        p.get_by_text(text, exact=False).first.wait_for()

    def save(label, filename):
        with p.expect_download() as download:
            click(label)
        download.value.save_as(root/filename)

    def actor(name):
        click("Settings")
        p.locator("dialog [name=name]").fill(name)
        click("Save")

    def resume():
        click("Reporting")
        expand("Financial statement preparation")
        p.get_by_label("Resume accounts draft").set_input_files(root/"Preparation.json")
        click("Resume this draft")

    click("Import")
    p.locator('dialog input[accept=".audit"]').set_input_files(root/"Word.audit")
    p.locator("dialog").wait_for(state="hidden")
    resume()
    expand("Disclosure review")
    form = p.locator(".disclosureReview")
    form.get_by_label("Period start").fill("2025-07-01")
    form.get_by_label("Tier 2 basis").select_option(index=1)
    form.get_by_label("Applicable compilation").fill("Synthetic training example · verify applicable AASB compilation")
    form.get_by_label("Template assessment").select_option("Applicable")
    form.get_by_label("Reason for the assessment").fill("Fictional private company. Assess eligibility independently.")
    for i in range(21):
        form.locator(f"[name=scope{i}]").select_option("Included")
        form.locator(f"[name=note{i}]").fill(f"Synthetic worksheet reference {i+1}")
    form.locator("[name=link6]").select_option("3")
    form.locator("[name=note6]").fill("Note 3 · Inventory write-down and policy 2")
    effect = form.locator(".returnImpact")
    expect(effect).to_contain_text("Note 3 · Inventory and impairment")
    expect(effect).to_contain_text("1 no longer seen")
    effect.locator("summary").click()
    expect(effect).to_contain_text("The July sale is still under review.")
    effect.get_by_label("Primary topic").select_option("7")
    click("Save disclosure draft")
    wait("Choose a primary topic and record a conclusion")
    text = "Inspected the July sale and restored Note 3. The $10 write-down agrees to policy 2."
    effect.get_by_label("Disclosure conclusion").fill(text)
    effect.evaluate("el=>el.scrollIntoView({block:'center'})")
    if os.getenv("OA42_OUTPUT"):
        p.screenshot(path=root/"reassessment.png", animations="disabled")
    click("Save disclosure draft")
    wait("Disclosure draft saved")
    click("Download draft accounts")
    wait("Resolve and independently review")
    click("Workpapers")
    p.get_by_role("button",name="Company · AASB 1060 · disclosure review",exact=False).first.click()
    p.locator('textarea[name=conclusion]').fill("Checked all synthetic topics and the returned inventory note.")
    click("Submit for review")
    wait("Another auditor must review")
    actor("Morgan")
    p.locator('textarea[name=scope]').fill("Reperformed the return comparison and inspected the checklist.")
    click("Approve revision")
    wait("Reviewed by Morgan")
    actor("Local auditor")
    resume()
    save("Download draft accounts","Assessed.zip")
    with ZipFile(root/"Assessed.zip") as z:
        record = json.loads(z.read("disclosures.json"))
        receipt = json.loads(z.read("Draft checks.json"))
        assert receipt["format"]=="OpenAudit draft checks 2"
        assert record["approval"]["id"]==receipt["approval"] and record["approval"]["by"]=="Morgan"
        assert receipt["disclosure"]==record["revision"]
        link, = record["assessment"]["evidence"]["returns"]
        assert link["topic"]==7 and link["conclusion"]==text
        copies=[{"name":name, "mimeType":"application/octet-stream","buffer":z.read(name)}
                for name in ["Draft checks.json",*receipt["files"]]]
    expand("Check draft copies")
    check = p.get_by_label("Draft receipt and listed copies")
    check.set_input_files(copies)
    wait("All five copies match")
    check.set_input_files([dict(f,buffer=b"{}") if f["name"]=="disclosures.json" else f for f in copies])
    wait("Changed since export · disclosures.json")
    click("Export")
    save("Verified portable 2.0","Reviewed.audit")
    click("Export")
    save("Excel evidence pack","Disclosure evidence.zip")
    with ZipFile(root/"Disclosure evidence.zip") as z:
        rows=list(load_workbook(BytesIO(z.read("Working paper.xlsx")))["Disclosure returns"].values)
        assert rows[-1][5]==link["revision"] and rows[-1][9]==link["review"]
        assert rows[-1][-2:]==("Inventory and impairment",text)
    expand("Check returned accounts")
    p.get_by_label("Returned draft format").select_option("Word")
    p.get_by_label("Original Preparation.json").set_input_files(root/"Preparation.json")
    p.get_by_label("Returned Word document",exact=True).set_input_files(root/"Edited.docx")
    click("Compare returned draft")
    click("Save accounts check")
    wait("Returned accounts saved")
    wait("Disclosure review · Reassess")
    wait("Engagement changed. Check the copies again.")
    check.set_input_files(copies)
    wait("Resolve and independently review")
    click("Export")
    save("Verified portable 2.0","Reopened.audit")
    for filename in ["Reviewed.audit","Reopened.audit"]:
        for tool in [["node","validate.mjs"],["python","specifications/portable.py"]]:
            subprocess.run([*tool,str(root/filename)],check=True)
    with ZipFile(root/"Reviewed.audit") as z:
        events=[json.loads(line) for line in z.read("audit-trail.jsonl").splitlines()]
    lookup={e["id"]:e for e in events}
    verify=runpy.run_path("specifications/portable.py")["check_disclosure_returns"]
    revision=lookup[record["revision"]]
    bad=json.loads(json.dumps(revision))
    bad["extensions"]["org.openaudit.disclosure"]["assessment"]["evidence"]["returns"][0]["review"]=receipt["approval"]
    for invalid in [bad,dict(revision,extensions={}),dict(lookup[receipt["approval"]],by="Local auditor")]:
        try:
            verify(invalid,lookup)
        except ValueError as err:
            assert "disclosure" in str(err)
        else:
            raise AssertionError("Invalid disclosure history accepted")
    assert not errors,errors
    p.close()

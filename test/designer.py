"""Offline controlled update from a reviewed inventory paper with two local edits."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import json, os, shutil, subprocess
from playwright.sync_api import sync_playwright, expect

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    root=Path(os.environ.get("OA48_OUTPUT",tmp))
    root.mkdir(exist_ok=True)
    subprocess.run(["node","test/inventory.test.ts"],env={**os.environ,"OA_INVENTORY_OUTPUT":tmp},check=True)
    subprocess.run(["node","test/design-fixture.ts",tmp],check=True)
    for name in ["Reviewed.audit","Edition-2.json"]:
        if root!=Path(tmp):
            shutil.copyfile(Path(tmp)/name,root/name)
    browser=pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    errors=[]
    def opened(archive):
        page=browser.new_page(viewport={"width":1300,"height":940})
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.set_default_timeout(20000)
        page.goto("http://127.0.0.1:4173/")
        page.locator("mark").wait_for()
        page.wait_for_function("!!navigator.serviceWorker.controller")
        page.context.set_offline(True)
        page.get_by_role("button",name="Import",exact=True).click()
        page.locator('input[accept=".audit"]').set_input_files(root/archive)
        page.locator("dialog").wait_for(state="hidden")
        return page
    page=opened("Reviewed.audit")
    def click(name):
        page.get_by_role("button",name=name,exact=True).click()
    def expand(title):
        page.locator("summary").filter(has_text=title).first.click()
    def shot(name):
        if os.environ.get("OA48_OUTPUT"):
            page.screenshot(path=root/(name+".png"),animations="disabled")
    def download(label,name):
        with page.expect_download() as result:
            click(label)
        result.value.save_as(root/name)
    def select_revision(label):
        history=page.get_by_label("Design history")
        option=history.locator("option").filter(has_text=label)
        history.select_option(value=option.get_attribute("value"))

    click("Planning")
    expand("Document designer")
    select_revision("Reviewed · Current")
    local=page.get_by_label("Local additions")
    expect(local).to_have_value("Inspect consignment stock.\nRetain the July dispatch check.")
    expand("Reuse a template")
    download("Export reviewed template","Edition-1.json")
    f=json.loads((root/"Edition-1.json").read_text())
    assert set(f)=={"format","body","series","condition","edition"}
    upload=page.get_by_label("Load template file")
    upload.set_input_files(root/"Edition-1.json")
    page.get_by_text("Choose a newer edition",exact=False).wait_for()
    upload.set_input_files(root/"Edition-2.json")
    preview=page.get_by_role("region",name="Design preview")
    expect(preview).to_contain_text("AUD 90.00 less AUD 100.00 = AUD -10.00")
    expect(preview).to_contain_text("Retain the July dispatch check.")
    click("Cancel template update")
    expect(preview).to_contain_text("prior AUD 100.00")
    upload.set_input_files(root/"Edition-2.json")
    preview.locator("summary").click()
    expect(preview.locator("tbody tr")).to_have_text(["1200100.00-10.0090.00100.00"])
    expect(preview).to_contain_text("Adjustment register")
    expect(preview).to_contain_text("Journal entries")
    save=page.get_by_role("button",name="Save designed draft")
    expect(save).to_be_disabled()
    page.get_by_label("Reason for update").fill("Show the write-down and retain local instructions.")
    preview.scroll_into_view_if_needed()
    shot("Calculation")
    page.set_viewport_size({"width":420,"height":780})
    page.keyboard.press("Escape")
    assert preview.evaluate("e=>e.scrollWidth <= e.clientWidth+1")
    page.set_viewport_size({"width":1300,"height":940})
    save.click()
    expect(page.get_by_label("Design history")).to_have_value("")
    page.get_by_text("Draft saved to Workpapers.",exact=True).wait_for()
    select_revision("Reviewed · History")
    expect(page.locator(".designer")).to_contain_text("Reviewed by Reviewer")
    expect(save).to_have_count(0)
    select_revision("v2 · Draft · Current")
    expect(local).to_have_value("Inspect consignment stock.\nRetain the July dispatch check.")
    if page.get_by_role("button",name="Show sidebar").is_visible():
        click("Show sidebar")
    click("Export")
    download("Verified portable 2.0","Updated.audit")
    subprocess.run(["node","validate.mjs",str(root/"Updated.audit")],check=True)
    def log(name):
        with ZipFile(root/name) as z:
            return [json.loads(l) for l in z.read("audit-trail.jsonl").splitlines()]
    before=log("Reviewed.audit")
    after=log("Updated.audit")
    assert all(e in after for e in before) and len(after)==len(before)+1
    update,=[e for e in after if e not in before]
    assert not update["payload"]["ready"] and update["payload"]["owner"]=="Preparer"
    page=opened("Updated.audit")
    click("Workpapers")
    page.get_by_role("button",name="Inventory movement",exact=False).first.click()
    expand("Saved design and calculation sources")
    page.locator(".savedDesign .designTrace summary").click()
    expect(page.locator(".savedDesign table")).to_be_visible()
    expect(page.locator(".savedDesign tbody tr")).to_have_text(["1200100.00-10.0090.00100.00"])
    expect(page.locator(".savedDesign")).to_contain_text("Show the write-down")
    expect(page.locator(".savedDesign")).to_contain_text("Retain the July dispatch check.")
    page.locator(".savedDesign").scroll_into_view_if_needed()
    shot("Workpaper")
    assert not errors,errors
    browser.close()
    print("Offline edition change, prior review, local edits, exact adjustment and portable replay passed")

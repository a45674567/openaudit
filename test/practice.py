"""Keyboard navigation, second workspace and a separate offline teaching exercise."""
from pathlib import Path
from tempfile import TemporaryDirectory
import shutil
from playwright.sync_api import sync_playwright, expect

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    ctx = browser.new_context(viewport={"width": 1380, "height": 930}, forced_colors="active")
    page = ctx.new_page()
    page.goto("http://127.0.0.1:4173")
    page.locator("mark").wait_for()
    page.wait_for_function("!!navigator.serviceWorker.controller")
    ctx.set_offline(True)
    page.keyboard.press("F6")
    first = page.evaluate_handle("document.activeElement")
    page.keyboard.press("F6")
    assert not page.evaluate("v => v === document.activeElement", first)
    page.keyboard.press("Shift+F6")
    assert page.evaluate("v => v === document.activeElement", first)
    def click(name):
        page.get_by_role("button",name=name,exact=True).click(timeout=7000)
    click("Analytics")
    page.locator("summary").filter(has_text="Cycle testing").click()
    page.get_by_label("Run cycle CSV").set_input_files("examples/purchases.csv")
    page.get_by_text("1 of 2 groups flagged",exact=False).wait_for(timeout=7000)
    click("Save routine draft")
    page.get_by_text("Routine saved",exact=False).wait_for(timeout=7000)
    click("Settings")
    with page.expect_download() as download:
        click("Download offline training")
    path=Path(tmp)/"training.html"
    download.value.save_as(path)
    assert path.read_text() == Path("training/practice.html").read_text()
    requests = []
    page.on("request",lambda req: requests.append(req.url))
    click("Start synthetic training")
    local=page.frame_locator("iframe[title='Synthetic audit training']")
    local.get_by_role("button",name="I’m unsure").click(timeout=7000)
    local.get_by_role("heading",name="Reconsider the reasoning").wait_for()
    local.get_by_role("button",name="Continue").click()
    local.get_by_role("button",name="Exit and erase").click()
    expect(local.locator("main")).to_contain_text("Practice erased")
    assert local.locator("body").evaluate("() => self.origin === 'null'")
    assert local.locator("body").evaluate("() => {try { return !parent.document } catch(e) {return e.name === 'SecurityError'}}")
    assert not requests
    click("Close and erase practice")
    with ctx.expect_page() as second:
        click("Open second workspace")
    other=second.value
    other.locator("mark").wait_for(timeout=7000)
    assert other.url.endswith("#companion")
    assert other.evaluate("window.opener === null")
    browser.close()
    print("Forced colours, keyboard, cycle draft, companion and isolated practice passed")

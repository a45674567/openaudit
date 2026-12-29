"""Only deliberate training events can be queued, independently of the audit."""
from zipfile import ZipFile
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    page=browser.new_context().new_page()
    page.set_default_timeout(15000)
    url="http://127.0.0.1:4173"
    sent=[]
    page.context.on("request",lambda req:sent.append(req.url) if "/exercise/events/" in req.url else None)
    page.goto(url)
    page.locator("mark").wait_for()
    page.wait_for_function("!!navigator.serviceWorker.controller")
    page.context.set_offline(True)
    def click(label):
        page.get_by_role("button",name=label,exact=True).click()
    def pack(label,expected):
        with page.expect_download() as d:
            click(label)
        with ZipFile(d.value.path()) as z:
            assert ("SYNTHETIC-EXERCISE.txt" in z.namelist())==expected
            if expected:
                return next(s for s in z.read("SYNTHETIC-EXERCISE.txt").decode().splitlines() if s.startswith(url))
    click("Export")
    pack("Excel evidence pack",False)
    click("Export")
    page.get_by_text("Synthetic exercise export").click()
    link=pack("Download synthetic evidence pack",True)
    click("Settings")
    page.get_by_text("Synthetic security exercise",exact=True).first.click()
    pack("Download synthetic request pack",True)
    demo=page.context.new_page()
    demo.goto(link)
    demo.get_by_text("Activate synthetic alert").wait_for()
    assert not sent
    for _ in range(2):
        demo.get_by_text("Activate synthetic alert").click()
        demo.get_by_text("Synthetic alert recorded",exact=False).wait_for()
    page.reload()
    page.locator("mark").wait_for()
    click("Settings")
    page.get_by_text("Synthetic security exercise",exact=True).first.click()
    page.get_by_text("1 of 100 alerts",exact=False).wait_for()
    assert not sent
    click("Acknowledge alert")
    click("Clear acknowledged exercise")
    page.get_by_text("0 of 100 alerts",exact=False).wait_for()
    print("Explicit offline activation, separate log, deduplication and normal export passed.")
    browser.close()

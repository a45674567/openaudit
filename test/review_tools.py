"""Local review threads, Excel cross-reference and XBRL tie-out."""
from playwright.sync_api import sync_playwright
from zipfile import ZipFile
from io import BytesIO
import shutil,openpyxl
from tempfile import TemporaryDirectory
from pathlib import Path

with sync_playwright() as pw, TemporaryDirectory() as d:
    browser=pw.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'))
    p=browser.new_page()
    p.set_default_timeout(15000)
    p.goto("http://127.0.0.1:4173/")
    p.locator("mark").wait_for()
    p.wait_for_function("!!navigator.serviceWorker.controller")
    p.context.set_offline(True)
    def click(label): p.get_by_role('button',name=label,exact=True).click()
    click("Workpapers")
    click("New tab")
    p.get_by_role("button",name="Tab 1",exact=True).click()
    assert p.locator(".paperTab:visible").count()==1
    click("Workbench")
    click("Accept match")
    click("Review")
    p.locator("[name=note]").fill("Check June")
    click("Add comment")
    click("Review")
    p.locator("summary").filter(has_text="Check June").click()
    p.get_by_label("Comment action").select_option("Escalate")
    p.locator("[name=reply]").fill("Confirm period")
    click("Record response")
    p.locator("summary").filter(has_text="Escalated").wait_for()
    click("Close")
    click("Export")
    with p.expect_download() as dl: click("Excel evidence pack")
    with ZipFile(dl.value.path()) as z:
        wb=openpyxl.load_workbook(BytesIO(z.read("Working paper.xlsx")))
        h=wb['Testing']['J2'].hyperlink
        assert h and 'Evidence' in str(h.target or h.location)
        assert any('Escalate' in str(row[-1].value) for row in wb['Review history'])
    click("Analytics")
    p.locator('summary').filter(has_text="Statement tie-out").click()
    file=Path(d)/"statement.xbrl"
    x='''<xbrl xmlns="http://www.xbrl.org/2003/instance" xmlns:cur="http://www.xbrl.org/2003/iso4217" xmlns:ex="urn:synthetic">
    <unit id="aud"><measure>cur:AUD</measure></unit>
    <context id="fy26"><entity><identifier scheme="urn:demo">Example</identifier></entity><period><instant>2026-06-30</instant></period></context>
    <ex:Cash contextRef="fy26" decimals="2" unitRef="aud">1200.20</ex:Cash></xbrl>'''
    def upload(raw):
        file.write_text(raw)
        p.locator('[accept=".xbrl,.xml"]').set_input_files(file)
    upload(x.replace('contextRef="fy26"', 'contextRef="unknown"'))
    p.get_by_text("Missing or invalid fact context",exact=False).wait_for()
    upload(x)
    p.get_by_label("Comparable ledger amount").fill("1201.00")
    click("Save statement tie-out")
    p.get_by_text("Statement tie-out saved",exact=False).wait_for()
    click('Export')
    with p.expect_download() as dl: click('Verified portable 2.0')
    with ZipFile(dl.value.path()) as z:
        history=z.read("audit-trail.jsonl")
        assert b'Difference AUD 0.80' in history and b'org.openaudit.thread' in history
    browser.close()
    print('Escalation history, internal Excel links and XBRL comparison passed offline')

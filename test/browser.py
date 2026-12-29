"""Run after npm run build and npm start. Requires Playwright and openpyxl."""
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
from pathlib import Path
from zipfile import ZipFile
from io import BytesIO
import openpyxl
import shutil

with sync_playwright() as playwright, TemporaryDirectory() as folder:
    browser=playwright.chromium.launch(executable_path=shutil.which('chromium'))
    page=browser.new_page(viewport={'width':1340,'height':860})
    page.set_default_timeout(9000)
    page.on('pageerror',lambda err:print(err))
    page.goto('http://127.0.0.1:4173/')
    page.locator('mark').wait_for()
    print(page.locator('.score').inner_text(),flush=True)
    page.locator('.score').click()
    print(page.locator('.detailPane p').inner_text(), flush=True)
    page.locator('.score').click()
    page.get_by_placeholder('Decision note').fill('Verified')
    page.get_by_text('Accept match').click()
    page.get_by_text('Update match').wait_for()
    page.get_by_text('Export',exact=True).click()
    for label,path in [('Excel evidence pack','paper.zip'),('Portable audit file','test.audit')]:
        if not page.locator('dialog').count(): page.get_by_text('Export',exact=True).click()
        with page.expect_download() as d:
            page.get_by_text(label).click()
        d.value.save_as(Path(folder)/path)
    with ZipFile(Path(folder)/'paper.zip') as archive:
        book=openpyxl.load_workbook(BytesIO(archive.read('Working paper.xlsx')))
        assert {"Summary","Testing","Evidence","Review history","Exceptions","Reconciliation"} <= set(book.sheetnames) and book['Testing']['E2'].value==4850
        assert book['Testing']['F2'].value=='Matched'
        assert book['Evidence']['C2'].hyperlink.target in archive.namelist()
        assert book['Evidence']['F2'].hyperlink.target in archive.namelist()
    page.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    page.context.set_offline(True)
    page.reload()
    page.get_by_text('Update match').wait_for()
    page2=browser.new_page()
    page2.goto('http://127.0.0.1:4173/')
    page2.locator('mark').wait_for()
    page2.get_by_text('Import',exact=True).click()
    page2.locator('input[accept=".audit"]').set_input_files(Path(folder)/'test.audit')
    page2.get_by_text('Update match').wait_for()
    print('Evidence links, XLSX, offline persistence and restore passed')
    browser.close()

"""Test CSV and XLSX reconciliation and offline image-only PDF recognition."""
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont
from tempfile import TemporaryDirectory
from pathlib import Path
import openpyxl, shutil
with TemporaryDirectory() as folder, sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    page=browser.new_page()
    page.set_default_timeout(15000)
    page.on("pageerror",lambda e: print(e))
    page.goto('http://127.0.0.1:4173/')
    page.locator('mark').wait_for()
    page.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    page.reload()
    page.locator('mark').wait_for()
    page.context.set_offline(True)
    headers=['Date','Invoice','Supplier','Amount']
    row=['2026-04-03','ABC123','Pine',450.12]
    book=openpyxl.Workbook()
    book.active.append(headers)
    book.active.append(row)
    book.active.append(['invalid','ABC','Pine',20])
    book.save(Path(folder)/'ledger.xlsx')
    (Path(folder)/'ledger.csv').write_text('Date,Invoice,Supplier,Amount\n03/04/2026,ABC123,Pine,450.12\n')
    for f in ('ledger.xlsx','ledger.csv'):
        page.get_by_text('Import',exact=True).click()
        page.locator('dialog input[accept=".csv,.xlsx"]').set_input_files(Path(folder)/f)
        page.locator('dialog .primary').click()
        page.get_by_text(f,exact=False).wait_for()
    assert '1 rejected' in page.locator('.content').inner_text()
    assert 'Duplicate' in page.locator('.content').inner_text()
    im=Image.new('RGB',(1000,1200),'white')
    ImageDraw.Draw(im).multiline_text((90,80),'Pine\nInvoice no. ABC123\nDate 2026-04-03\nTotal AUD $450.12',fill='black',font=ImageFont.truetype('DejaVuSans.ttf',46),spacing=25)
    im.save(Path(folder)/'pine.pdf')
    page.get_by_text('Import',exact=True).click()
    page.locator('input[accept=".pdf"]').set_input_files(Path(folder)/'pine.pdf')
    page.locator(".doc").filter(has_text="pine.pdf").click(timeout=30000)
    page.get_by_text('Tesseract',exact=False).wait_for(timeout=30000)
    assert '$450.12' in page.locator('.doc[aria-current=true]').inner_text() or '$450.12' in page.locator('.doc').last.inner_text()
    print('Offline CSV, XLSX, rejection, duplicates and OCR passed')
    browser.close()

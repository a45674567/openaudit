from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
from pathlib import Path
import shutil,subprocess
from zipfile import ZipFile
with TemporaryDirectory() as folder,sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    p=browser.new_page()
    p.set_default_timeout(12000)
    p.on('pageerror',lambda err:print(err,flush=True))
    p.goto('http://127.0.0.1:4173')
    p.locator('mark').wait_for()
    p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    p.reload()
    p.locator('mark').wait_for()
    p.context.set_offline(True)
    def go():
        p.get_by_role('button',name='Analytics').click()
    go()
    f=Path(folder)/'source.csv'
    f.write_text('journal,account,posting_date,debit,credit,entered_by,entry_type\n1,101,2026-06-06,1000.13,0,Pat,manual\n1,201,2026-06-06,0,1000.13,Pat,manual\n2,301,2026-06-06,1.234,0,Pat,manual\n')
    p.get_by_label("Run full-population tests",exact=True).set_input_files(f)
    p.locator('.ledger,[role=alert]').first.wait_for()
    print(p.locator('.content').inner_text()[:900],flush=True)
    assert 'Debits 1000.13' in p.locator('.content').inner_text()
    assert '2 flagged rows' in p.locator('.content').inner_text()
    p.reload()
    go()
    p.get_by_text('Reopen source.csv',exact=False).click()
    p.locator('.ledger,[role=alert]').first.wait_for()
    assert 'Debits 1000.13' in p.locator('.content').inner_text(),p.locator('.content').inner_text()
    p.get_by_role('button',name='Export',exact=True).click()
    with p.expect_download() as d:
        p.get_by_text('Portable audit file').click()
    pkg=Path(folder)/'archive.audit'
    d.value.save_as(pkg)
    with ZipFile(pkg) as archive:
        assert any(k.startswith('financials/') and k.endswith('.parquet') for k in archive.namelist())
    subprocess.run(['node','validate.mjs',str(pkg)],check=True)
    browser.close()

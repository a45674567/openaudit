"""Exercise the synthetic offline pilot in a fresh profile."""
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
from pathlib import Path
from zipfile import ZipFile
from subprocess import run
import shutil, json

with sync_playwright() as pw, TemporaryDirectory() as d:
    root = Path(d)
    browser=pw.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'))
    p=browser.new_page(viewport={"width":1380,"height":910})
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.set_default_timeout(25000)
    p.goto("http://127.0.0.1:4173/")
    p.locator("mark").wait_for()
    p.wait_for_function('!!navigator.serviceWorker.controller')
    p.context.set_offline(True)
    def click(label): p.get_by_role('button',name=label,exact=True).click()
    def expand(s): p.locator('summary').filter(has_text=s).first.click()
    p.keyboard.press('Control+k')
    p.get_by_label('Search this engagement').fill('Northline')
    p.keyboard.press('Enter')
    p.locator('dialog').wait_for(state="hidden")
    click('Sampling')
    expand('Discovery sampling planner')
    p.get_by_text('Select at least 12 of 12',exact=False).wait_for()
    click('Documents')
    compare=p.get_by_label('Compare with another PDF')
    compare.select_option(index=1)
    p.locator('.comparePdfs canvas').nth(1).wait_for()
    click('Settings')
    expand('Device and sync status')
    p.get_by_text('cached transfer parts',exact=False).wait_for()
    click('Close')
    click('Import')
    src=root/'invoices.csv'
    src.write_text('ContactName,InvoiceNumber,InvoiceDate,Total,CurrencyCode\nExample,IV001,2026-06-01,500.04,AUD\nExample Ltd,IV001,2026-06-01,-500.04,AUD\n')
    p.locator('[accept=".csv,.xlsx"]').set_input_files(src)
    p.get_by_label("Transaction export preset").select_option("Xero")
    click('Import 2 records')
    expand('Supplier checks')
    with p.expect_download() as dl: click('Export group details')
    report=json.loads(dl.value.path().read_bytes())
    assert any(g['reason']=='Opposite signs' and g['totalCents']=='0' for g in report['groups'])
    src=root/'review.csv'
    src.write_text('journal,account,posting_date,debit,credit,entered_by,entry_type,posting_time,privileged,bank_reference\nJ1,100,2026-06-01,5,0,A,system,21:40,yes,abc\nJ2,100,2026-06-02,0,5,B,system,12:00,no,abc\n')
    p.get_by_label("Run full-population tests",exact=True).set_input_files(src)
    p.get_by_label('Preview up to 100 rows').select_option('journal_review')
    p.get_by_text('Outside hours',exact=True).wait_for()
    assert p.locator('.ledger tbody tr').count()==2
    with p.expect_download() as dl: click('Export all tables · Parquet ZIP')
    with ZipFile(dl.value.path()) as z:
        assert 'journal_review.parquet' in z.namelist()
        assert 'posting_time' in json.loads(z.read('report.json'))['supplied']
    expand('Australian reconciliation draft')
    for name,value in [('basis','June synthetic'),('book','1,230.21'),('external','1200.00')]:
        p.locator('[name='+name+']').fill(value)
    click('Save reconciliation draft')
    p.get_by_text('Draft created in Workpapers.').wait_for()
    click('Completion')
    expand('Engagement dashboard')
    p.get_by_text("1 unreviewed papers",exact=True).wait_for()
    click('Export')
    with p.expect_download() as dl: click('Verified portable 2.0')
    run(['python','specifications/portable.py',dl.value.path()],check=True)
    run(['node','validate.mjs',dl.value.path()],check=True)
    p.locator('aside .client').click()
    expand('Roll forward standalone')
    p.get_by_label('New reporting period').fill("FY 2027")
    click("Create next period")
    p.locator('aside .client').filter(has_text='2027').wait_for()
    click('Export')
    with p.expect_download() as dl:click('Portable audit file')
    with ZipFile(dl.value.path()) as z:
        events=[json.loads(line) for line in z.read('audit-trail.jsonl').splitlines()]
        drafts=[e for e in events if e['payload']['kind']=='paper']
        assert len(events)==2 and len(drafts)==1
        assert not drafts[0]['payload']['result'] and not drafts[0]['payload']['ready']
    assert not errors,errors
    browser.close()
    print('Offline lookup, reconciliation, journal review, rollover and interoperability passed')

"""Advanced ledger pass, receipt replay and near-payment drill in an offline browser."""
import json, os, shutil, subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect


with TemporaryDirectory() as folder, sync_playwright() as pw:
    root=Path(os.getenv('OA_ANALYTICS_OUTPUT',folder))
    root.mkdir(exist_ok=True)
    browser=pw.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'))
    p=browser.new_page(viewport={"width":1400,"height":980})
    errors=[]
    p.on("pageerror",lambda err:errors.append(str(err)))
    p.on("console",lambda m:errors.append(m.text) if m.type=="error" else None)
    p.set_default_timeout(40000)
    p.goto('http://127.0.0.1:4173')
    p.locator('mark').wait_for()
    p.wait_for_function('!!navigator.serviceWorker.controller')
    p.context.set_offline(True)

    def click(name):
        p.get_by_role("button",name=name,exact=True).click()
    def download(name,filename):
        with p.expect_download() as dl:
            click(name)
        dl.value.save_as(root/filename)
    def capture(content,name):
        if os.getenv('OA_ANALYTICS_OUTPUT'):
            content.evaluate("el=>el.scrollIntoView({block:'center'})")
            p.screenshot(path=root/(name+'.png'),animations='disabled')
    def wait_for_count(message):
        p.get_by_text('Testing ledger locally…', exact=True).wait_for(state='hidden')
        assert message in p.locator('.content').inner_text(),p.locator('.content').inner_text()[:2000]

    workers=[]
    p.on("worker",lambda w: workers.append(w.url))
    click("Analytics")
    p.get_by_label("Run full-population tests",exact=True).set_input_files('examples/indicators.csv')
    p.get_by_label('At least (AUD)').fill('10000.01')
    p.get_by_label('Conditions required').select_option('3')
    click('Run journal rules')
    wait_for_count("8 accepted · 1 rejected · 7 non-zero postings · 2 findings")
    assert sum('duckdb-browser' in url for url in workers)==1,workers
    assert p.locator('.ledger tbody tr').count()==2
    click('Account pairs')
    pairs=p.locator('.ledger tbody tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    assert pairs==[['1000','2200','1','true','J3','7','6'],['1000','6100','2','false','J1','2','1']],pairs
    capture(p.locator('.oaStats'),'01-journal')
    p.locator('summary').filter(has_text='Benford first digits').click()
    chart=p.get_by_role('table',name='First digit comparison')
    assert chart.locator('tbody tr').count()==9
    capture(chart,'02-digits')
    download('Export all tables · Parquet ZIP','Ledger-results.zip')
    with ZipFile(root/'Ledger-results.zip') as z:
        for name in ['journal_findings','account_pairs','journal_review','rejected']:
            assert z.read(name+'.parquet').startswith(b'PAR1')
        receipt=z.read('report.json')
        (root/'report.json').write_bytes(receipt)
        report=json.loads(receipt)['advanced']
        assert report['rules']['largeAUD']=='10000.01'
        assert report['tested']==7 and report['findings']==2
        assert [d['count'] for d in report['benford']['digits']]==[2,0,0,1,0,0,0,0,1]
    click('Save analysis draft')
    p.get_by_role("button",name="Draft saved",exact=True).wait_for()
    click('Export')
    download("Portable audit file","Review.audit")
    subprocess.run(["node","validate.mjs",str(root/'Review.audit')],check=True)
    with ZipFile(root/'Review.audit') as z:
        assert any(b'journal-indicators-1' in z.read(k) for k in z.namelist() if k.endswith(('.json','.jsonl')))
    p.reload()
    click("Analytics")
    p.get_by_text('Reopen indicators.csv',exact=False).click()
    load=p.get_by_label('Load rules from report.json')
    invalid=Path(folder)/"invalid.json"
    invalid.write_bytes(receipt.replace(b'10000.01',b'0 OR 1=1'))
    load.set_input_files(invalid)
    p.get_by_text("Choose a valid journal",exact=False).wait_for()
    load.set_input_files(root/'report.json')
    expect(p.get_by_label('Conditions required')).to_have_value('3')
    click('Run journal rules')
    wait_for_count("2 findings")
    download('Export all tables · Parquet ZIP','replay.zip')
    with ZipFile(root/'replay.zip') as z:
        assert json.loads(z.read('report.json'))['advanced']==report
    p.get_by_label("Benford population").select_option("credit")
    expect(p.get_by_role("button",name="Save analysis draft")).to_be_disabled()
    click("Run journal rules")
    p.get_by_text("Benford · credit · 3 observations",exact=False).wait_for()
    click("Import")
    p.locator('dialog [accept=".csv,.xlsx"]').set_input_files('examples/similar.csv')
    click("Import 3 records")
    click("Analytics")
    click("Find similar payments")
    panel=p.get_by_role('region',name='Similar payments')
    assert '1 possible pair' in panel.inner_text(),panel.inner_text()
    capture(panel,"03-payments")
    download('Export payment findings','Similar-payments.json')
    findings=json.loads((root/'Similar-payments.json').read_bytes())
    matches=findings['pairs']
    assert [s['line'] for s in findings['sources']]==[2,3]
    assert [s['id'] for s in findings['sources']]==[matches[0]['left'],matches[0]['right']]
    assert len(matches)==1 and matches[0]['days']==14
    assert matches[0]['invoiceEdits']==matches[0]['supplierEdits']==1
    panel.get_by_role('button',name='Synthetic Workshp',exact=False).click()
    expect(panel).to_have_count(0)
    # Exceed the co-occurrence guard without dropping the digit or rule tests.
    click('Analytics')
    wide=Path(folder)/"wide.csv"
    with wide.open("w") as f:
        f.write("journal,account,posting_date,debit,credit,entered_by,entry_type\n")
        for j in range(506):
            for a in range(33 if j==505 else 32):
                f.write(f"J{j},A{a},2028-02-29,{j+1},0,,manual\n")
    p.get_by_label("Run full-population tests",exact=True).set_input_files(wide)
    p.get_by_label('Benford population').select_option('both')
    click('Run journal rules')
    wait_for_count("Account relationships omitted")
    download('Export all tables · Parquet ZIP','wide.zip')
    with ZipFile(root/'wide.zip') as z:
        large=json.loads(z.read('report.json'))['advanced']
        assert large['oversized']==1 and large['relationships']['skipped']
        assert large['combinations']==505*496
        assert large['findings']==0 and large['benford']['total']==16193
    assert not errors,errors
    browser.close()

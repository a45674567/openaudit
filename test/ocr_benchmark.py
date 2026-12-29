"""Exercise the built app in a new local, offline Chromium context."""
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
from zipfile import ZipFile
import argparse, json, shutil
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("output", type=Path, help="new directory for scans and results")
dst = parser.parse_args().output
dst.mkdir(mode=0o700)
out = dst / "scans"
out.mkdir()
records=[]
for idx,(t,amt,ccy,conditions) in enumerate([
 ('Total AUD $450.12',45012,'AUD','plain'),
 ('Amount due: $1,250.65',125065,'AUD','comma'),
 ('Total: -42.99',-4299,'AUD','credit note'),
 ('Total due: 310.82',31082,'NZD','foreign'),
 ('Total incl. GST $110.00',11000,'AUD','rotated'),
 ('Total AUD $58.40',5840,'AUD','small'),
 ('Total AUD $409.77',40977,'AUD','faded'),
 ('Total AUD $2,106.90',210690,'AUD','wide'),
 ('Total AUD $50.50',5050,'AUD','line items')],start=1):
    size=31 if conditions=='small' else 42
    im=Image.new('RGB',(1400 if conditions=='wide' else 1050,1320),'white')
    d=ImageDraw.Draw(im)
    ref='AX'+str(7250+idx)
    fields=['Synthetic Goods',('Credit note' if amt<0 else 'Tax invoice')+'  '+ccy,'Invoice no. '+ref,'Date 2026-04-03']
    if conditions=='line items':fields+=['Item              Qty     Value','Service             1      25.00','Delivery             1      25.50']
    fields.append(t)
    d.multiline_text((74,80),'\n'.join(fields),fill='#aaa' if conditions=='faded' else 'black',font=ImageFont.truetype('DejaVuSans.ttf',size),spacing=30)
    if conditions=='rotated': im=im.rotate(2,fillcolor='white')
    f=out/(conditions+'.pdf')
    im.save(f)
    records.append(dict(name=f.name,expected=dict(invoice=ref,date='2026-04-03',cents=amt,currency=ccy)))
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'))
    p=b.new_page()
    p.set_default_timeout(120000)
    p.goto('http://127.0.0.1:4173/')
    p.locator('mark').wait_for()
    p.wait_for_function("!!navigator.serviceWorker.controller")
    p.context.set_offline(True)
    p.get_by_text('Import',exact=True).click()
    p.locator('input[accept=".pdf"]').set_input_files([out/r['name'] for r in records])
    for record in records:
        p.locator('.doc').filter(has_text=record['name']).wait_for(state='attached')
    p.get_by_text('Export',exact=True).click()
    with p.expect_download() as dl:p.get_by_text('Verified portable 2.0',exact=True).click()
    with ZipFile(dl.value.path()) as z:
        events = (json.loads(line)['payload'] for line in z.read('audit-trail.jsonl').splitlines())
        docs = {v['value']['name']: v['value'] for v in events if v['kind']=='doc'}
    b.close()
for r in records:
    v=docs[r['name']]
    assert 'Tesseract' in v['engine']
    r.update(actual={k:v[k] for k in r['expected']},engine=v['engine'])
    r['differences']=[k for k in r['expected'] if r['expected'][k]!=v[k]]
    print(r['name'],r['differences'],r['actual'])
(dst/'ocr-results.json').write_text(json.dumps(records,indent=2))
if any(r['differences'] for r in records):
    raise SystemExit("Extraction differed from generated labels. Inspect ocr-results.json.")

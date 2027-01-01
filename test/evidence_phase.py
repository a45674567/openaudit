"""Offline extraction, cross-payment allocations, bank draft and Excel round trip."""
from pathlib import Path
from io import BytesIO
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from reportlab.pdfgen.canvas import Canvas
import openpyxl, os, json, shutil, subprocess


def fixture(path, credit=False):
    canvas=Canvas(str(path))
    for page in range(1,3):
        text=canvas.beginText(60,740)
        for line in (['Credit note' if credit else 'Tax invoice', 'Issued by: Synthetic Workshop',
                     'Bill ref: '+('CN002' if credit else 'P901'), 'Issued on: 2026-05-08',
                     'Item   Qty   Unit price   Amount', 'Repair kit  2  20.00  40.00'] if page==1 else
                    ['Item   Qty   Unit price   Amount', 'Inspection  1  60.00  60.00',
                     'Gross payable: AUD '+('10.00' if credit else '100.00')]):
            text.textLine(line)
        canvas.drawText(text)
        canvas.showPage()
    canvas.save()


with TemporaryDirectory() as folder, sync_playwright() as pw:
    root=Path(os.getenv("OA_EVIDENCE_OUTPUT",folder))
    root.mkdir(exist_ok=True)
    browser=pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    p=browser.new_page(viewport={"width":1440,"height":960})
    p.set_default_timeout(40000)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto("http://127.0.0.1:4173/")
    p.locator("mark").wait_for()
    p.wait_for_function('!!navigator.serviceWorker.controller')
    p.context.set_offline(True)
    def click(txt):
        p.get_by_role('button',name=txt,exact=True).click()
    def expand(txt):
        p.locator("summary").filter(has_text=txt).first.click()
    def shot(name):
        if os.getenv('OA_EVIDENCE_OUTPUT'):
            p.screenshot(path=root/(name+".png"),animations="disabled")
    def export(label,name):
        click("Export")
        with p.expect_download() as dl:
            click(label)
        dl.value.save_as(root/name)
    for credit in (False,True):
        pdf=root/("credit.pdf" if credit else "invoice.pdf")
        fixture(pdf,credit)
        click("Import")
        expand("PDF extraction layout")
        if not credit:
            for key,value in [('Layout name','Workshop'),('Supplier label','Issued by'),
                              ('Invoice label','Bill ref'),('Date label','Issued on'),('Total label','Gross payable')]:
                p.get_by_label(key,exact=True).fill(value)
        else:
            p.get_by_label("Saved layout").select_option(label="Workshop")
        p.locator('dialog [accept=".pdf"]').set_input_files(pdf)
        item=p.locator('button.doc').filter(has_text=pdf.name)
        item.click()
        assert ('-$10.00' if credit else '$100.00') in item.inner_text()
        if not p.get_by_text("Inspection",exact=True).first.is_visible(): expand("Extraction ·")
        p.get_by_text("Inspection",exact=True).first.wait_for()
        p.get_by_text("Total on page 2",exact=False).first.wait_for()
        if not credit: shot("01-extraction")
    csv=root/'payments.csv'
    csv.write_text('Supplier,Invoice,Amount,Date,Currency\nSynthetic Workshop,P901,40.00,2026-05-08,AUD\nSynthetic Workshop,P902,50.00,2026-05-09,AUD\n')
    click('Import')
    p.locator('dialog [accept=".csv,.xlsx"]').set_input_files(csv)
    click("Import 2 records")
    click("Workbench")
    assert p.get_by_role("heading",name="General ledger · AUD").count()==0
    p.get_by_text("P901",exact=True).first.click()
    click("Allocate")
    dialog=p.locator('dialog')
    def pick(label,part,index=0):
        select=dialog.get_by_label(label).nth(index)
        select.select_option(value=select.locator('option').filter(has_text=part).first.get_attribute("value"))
    pick("Invoice or credit","invoice.pdf")
    dialog.get_by_label("Allocated AUD").first.fill("40.00")
    pick("Include another","P902")
    dialog.get_by_label("Allocated AUD").nth(1).fill("60.00")
    dialog.get_by_role("button",name="Add document").last.click()
    pick("Invoice or credit","credit.pdf",2)
    dialog.get_by_label("Allocation explanation").fill("Reconciled two instalments net of the credit.")
    shot("02-allocations")
    click("Save allocations")
    dialog.wait_for(state="hidden")
    p.reload()
    click("Analytics")
    click("Completion")
    p.get_by_text("Opening workflow…",exact=True).wait_for(state="hidden")
    assert p.get_by_role("heading",name="General ledger · AUD").count()==0
    click("Analytics")
    expect(p.get_by_role("heading",name="General ledger · AUD")).to_have_count(1)
    expand("Allocated invoices")
    p.get_by_text("credit.pdf -$10.00",exact=False).first.wait_for()
    bank=root/'bank.csv'
    bank.write_text('Date,Reference,Amount,Currency\n2026-05-08,P901,-40.00,AUD\n2026-05-09,P902,-50.00,AUD\n')
    expand('Bank reconciliation')
    p.get_by_label('Bank statement',exact=True).set_input_files(bank)
    p.get_by_label('Opening AUD',exact=True).fill("200.00")
    p.get_by_label('Closing AUD',exact=True).fill("110.00")
    p.get_by_text("Balance difference $0.00 · Matched -$90.00",exact=False).wait_for()
    shot("03-bank")
    click("Save bank draft")
    p.get_by_text("Bank draft saved in Workpapers.",exact=True).wait_for()
    export("Excel evidence pack","Working-papers.zip")
    with ZipFile(root/'Working-papers.zip') as z:
        book=openpyxl.load_workbook(BytesIO(z.read("Working paper.xlsx")))
        assert book['Bank reconciliation'].max_row==3
        assert any(r[2]=='credit.pdf' and r[4]==-10 and r[5]==0 for r in book['Allocations'].values)
        assert any(r[4]=='Inspection' and r[2]==2 for r in book['Invoice items'].values)
        updates=book['Updates']
        assert updates['G2'].data_type=='f'
        updates['F2']='Investigate any outstanding items before sign-off.'
        book.save(root/'edited.xlsx')
        updates['G2']='=1+1'
        book.save(Path(folder)/'wrong.xlsx')
    click("Import")
    expand("Excel workpaper updates")
    field=p.get_by_label('Edited workbook')
    field.set_input_files(Path(folder)/'wrong.xlsx')
    dialog.get_by_text("Unexpected check formula",exact=False).wait_for()
    field.set_input_files(root/'edited.xlsx')
    dialog.get_by_text("Investigate any outstanding items before sign-off.").wait_for()
    shot("04-excel")
    click("Apply 1 draft changes")
    dialog.wait_for(state="hidden")
    click("Import")
    expand("Excel workpaper updates")
    field.set_input_files(root/'edited.xlsx')
    dialog.get_by_text("stale workpaper",exact=False).wait_for()
    click("Close")
    export("Portable audit file","Evidence.audit")
    with ZipFile(root/'Evidence.audit') as z:
        ev=[json.loads(l) for l in z.read("audit-trail.jsonl").splitlines()]
        assert sum("org.openaudit.allocations" in e.get('extensions',{}) for e in ev)==2
        edited,=[e for e in ev if "org.openaudit.excel" in e.get('extensions',{})]
        assert not edited["payload"]["ready"] and len(edited["parents"])==1
        assert edited["payload"]["conclusion"].startswith("Investigate")
    subprocess.run(['node','validate.mjs',root/'Evidence.audit'],check=True)
    subprocess.run(['python','specifications/portable.py',root/'Evidence.audit'],check=True)
    assert not errors,errors
    browser.close()
    print('Offline templates, allocations, bank and Excel exchange passed.')

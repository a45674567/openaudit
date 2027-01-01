"""Offline vendor imports, tailoring, document revision, PDF retest and 2.0 restore."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from reportlab.pdfgen.canvas import Canvas
from playwright.sync_api import sync_playwright, expect
import shutil, json, os, subprocess

with TemporaryDirectory() as folder, sync_playwright() as pw:
    root=Path(os.environ.get("OA_NEXT_OUTPUT",folder))
    root.mkdir(exist_ok=True)
    b=pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    p=b.new_page(viewport={"width":1360,"height":940})
    p.set_default_timeout(20000)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto("http://127.0.0.1:4173")
    p.locator('mark').wait_for()
    p.wait_for_function("!!navigator.serviceWorker.controller")
    p.context.set_offline(True)
    def click(name):
        p.get_by_role("button",name=name,exact=True).click()
    def expand(title):
        p.locator("summary").filter(has_text=title).first.click()
    def shot(name):
        if os.environ.get("OA_NEXT_OUTPUT"):
            p.screenshot(path=root/(name+".png"),animations="disabled")
    click("Analytics")
    p.get_by_label("Run full-population tests",exact=True).set_input_files("examples/ledger.csv")
    sample=root/"balances.csv"
    sample.write_text("Account Code,Opening Balance,Debit,Credit,Last Year\n1000,800,845.10,0,800\n3000,-800,0,800,-800\n4000,0,0,100,0\n6100,0,54.90,0,0\n6200,0,0.111,0,0\n")
    p.get_by_label("Balance export format").select_option("Xero")
    p.locator(".balance input[type=file]").set_input_files(sample)
    expand("4 prior balances")
    p.get_by_text("Line 6",exact=False).first.wait_for()
    p.get_by_label("Reconciliation conclusion").fill("Agreed all four valid records.")
    p.get_by_label("Exceptions, investigation").fill("Fifth line is a synthetic precision error.")
    click("Submit reconciliation for review")
    p.get_by_text("Another auditor",exact=False).wait_for()
    click("Planning")
    expand("Tailor audit programme")
    p.locator('[name=exposure]').select_option("No")
    p.get_by_label("Significant risk", exact=True).check()
    p.get_by_label("Tailoring and exclusion reasons").fill("High inventory risk. Include all seven procedures.")
    shot("01-programme")
    click("Create tailored risk draft")
    p.get_by_text("Draft created. Complete",exact=False).wait_for()
    expand("Document designer")
    p.get_by_label("Template text").fill("Confirm terms and check count instructions.")
    p.get_by_label("Local additions").fill("Review consignment arrangements.")
    click("Save designed draft")
    p.get_by_text("Draft saved to Workpapers.",exact=True).wait_for()
    for revision,total in [(1,"92"),(2,"90")]:
        pdf=root/f"statement-{revision}.pdf"
        c=Canvas(str(pdf))
        c.drawString(40,700,"Item | Inventory | 90 | 80 | 5")
        c.drawString(40,660,"Total | Assets | "+total+" | 80 | Inventory")
        c.showPage()
        c.drawString(40,700,"Note | 5 | 94 | 80")
        c.save()
        click("Reporting")
        expand("Statement verification")
        if revision==2:
            p.get_by_label("Retest prior draft").select_option(index=1)
        p.get_by_label("Statement PDF",exact=True).set_input_files(pdf)
        click("Check statement")
        p.get_by_text("3 rows ·",exact=False).first.wait_for()
        p.get_by_role("button",name="#1 · Page 2 · Inventory",exact=False).click()
        if revision==1:
            p.get_by_label("Response 1",exact=True).fill("Trace invoice and verify note.")
            p.get_by_label("Response 2",exact=True).fill("Recast total.")
            with p.expect_download() as dl: click("Export marked PDF")
            dl.value.save_as(root/"marked.pdf")
        else:
            expect(p.get_by_label("Response 1",exact=True)).to_have_value("Trace invoice and verify note.")
            p.get_by_text("1 no longer detected",exact=False).wait_for()
            shot("02-retest")
        click("Save verification draft")
        p.get_by_role("button",name="Save verification draft").wait_for(state="hidden")
        click("Workpapers")
    expand("Binder")
    p.get_by_label("Search binder").fill("Statement check")
    p.get_by_role("button",name="Statement check · statement-2.pdf",exact=False).first.wait_for()
    click("Export")
    with p.expect_download() as dl:click("Verified portable 2.0")
    archive=root/"inventory.audit"
    dl.value.save_as(archive)
    for cmd in [["node","validate.mjs"],["python","specifications/portable.py"]]:
        subprocess.run([*cmd,str(archive)],check=True)
    with ZipFile(archive) as z:
        log=[json.loads(v) for v in z.read("audit-trail.jsonl").splitlines()]
        assert len([v for v in log if v.get("extensions",{}).get("org.openaudit.statement-checks")])==2
        risk=next(v['payload'] for v in log if v['payload']['kind']=='risk' and v['payload']['area']=='Inventory')
        assert len(risk["steps"])==7 and not risk["ready"]
        assert any(v.get("extensions",{}).get("org.openaudit.trial",{}).get('rejected') for v in log)
    assert not errors,errors
    b.close()

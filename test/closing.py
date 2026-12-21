"""Exercise going concern, post-report facts, exact Excel and portable file round trips offline."""
from io import BytesIO
from pathlib import Path
import json
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import openpyxl
from playwright.sync_api import sync_playwright

with TemporaryDirectory() as folder, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    errors = []

    def workspace():
        p = browser.new_page(viewport={"width": 1320, "height": 900})
        p.set_default_timeout(14000)
        p.on("pageerror", lambda err: errors.append(str(err)))
        p.goto("http://127.0.0.1:4173")
        p.locator("mark").wait_for()
        p.wait_for_function("!!navigator.serviceWorker.controller")
        p.context.set_offline(True)
        return p

    def click(name):
        page.get_by_role("button", name=name, exact=True).click()

    def fill(name, value):
        page.locator("[name="+name+"]").fill(value)

    def profile(name):
        click("Settings")
        fill("name",name)
        click("Save")

    def review():
        page.get_by_text("Another auditor",exact=False).wait_for()
        profile("Supervisor")
        fill("scope","Checked assumptions, cash flows, later facts and reporting conclusions")
        click("Approve revision")
        page.get_by_text("Reviewed by Supervisor",exact=False).wait_for()
        profile("Analyst")

    def export(label, filename):
        click("Export")
        with page.expect_download() as download:
            click(label)
        download.value.save_as(Path(folder)/filename)
        return Path(folder)/filename

    page = workspace()
    profile("Analyst")
    for label,risk,result in [
        ("ASA 570 · Going concern","Insufficient financing","Agreed opening cash to bank reconciliation. Management plans rely on renewal of funding. Inspected unsigned indicative terms."),
        ("ASA 560 · Subsequent events","Omitted disclosures","Read minutes and interim statements and made enquiries. Evaluated later notice of loss of customer.")]:
        click("Workpapers")
        click("New workpaper")
        page.get_by_label("Procedure template").select_option(label=label)
        fill("risk",risk)
        fill("result",result)
        fill("conclusion","See finalisation for assessment and reporting implications")
        click("Submit for review")
        review()
        click("Completion")
    click("Finalisation")
    click("Start finalisation")
    fields = dict(periodEnd="2026-06-30",approval="2026-09-07",report="2026-09-10",through="2026-09-10",
                  issue="2026-09-15",horizon="2027-09-30",basis="ASA 570, January 2023 edition. Extended through the expected next annual auditor’s report in September 2027.",
                  opening="20000",drop="10",rise="5",management="Checked receipts against historic collections and contract pipeline.",
                  financing="Current facilities expire in December. Renewal remains uncommitted.",
                  stressReview="Stress case turns negative in January. Further renewal risk after September merits monitoring.",
                  procedures="Reviewed minutes and interim results, enquired of directors and checked legal correspondence.",
                  representations="Written representations obtained on 10 September. Discussed later facts separately.",
                  eventConclusion="Subsequent customer loss assessed with directors. Rechecked cash flows and disclosure adequacy.",
                  implications="Material uncertainty disclosed in Note 3. Consider a separate material uncertainty section. Discussed post-issue facts and documented why no amendment was needed.")
    for k,v in fields.items():
        fill(k,v)
    page.locator("[name=conclusion]").select_option("Basis appropriate, material uncertainty")
    for key,ref in (("forecastPaper","Going concern"),("eventsPaper","Subsequent events")):
        option=page.locator("[name="+key+"] option").filter(has_text=ref)
        page.locator("[name="+key+"]").select_option(option.get_attribute("value"))
    source = Path("examples/forecast.csv").read_text()
    fill("flows",source.replace("2026-08","2026-09"))
    click("Save finalisation draft")
    page.get_by_role("alert").filter(has_text="Expected 2026-08").wait_for()
    page.locator('.closing input[type=file]').set_input_files("examples/forecast.csv")
    page.get_by_text("First deficit · 2027-01",exact=True).wait_for()
    selector=page.get_by_label("Inspect forecast month")
    assert selector.locator("option:checked").inner_text()=="2027-01"
    selector.select_option(label="2027-09")
    assert "-$29,200.00" in page.locator(".projection output").inner_text()
    fill("drop","0")
    fill("rise","0")
    assert page.get_by_text("First deficit · None",exact=True).count()==2
    fill("drop","10")
    fill("rise","5")
    click("Save finalisation draft")
    page.get_by_text("Revise finalisation",exact=True).wait_for()
    click("Completion")
    page.get_by_text("Complete and independently review going concern",exact=False).wait_for()
    click("Finalisation")
    click("Revise finalisation")
    click("Add event")
    fill("occurred","2026-09-18")
    fill("known","2026-09-20")
    fill("description","Customer terminated a small contract after issue.")
    page.locator("[name=treatment]").select_option("No change")
    fill("action","No condition existed at year end. The forecast already excluded this renewal.")
    page.locator("[name=resolved]").check()
    click("Submit finalisation for review")
    page.get_by_role("alert").filter(has_text="discussions").wait_for()
    fill("followUp","Discussed with directors and legal counsel. No effect on the issued report or need to prevent reliance.")
    click("Submit finalisation for review")
    review()
    click("Completion")
    page.get_by_text("Finalisation · Reviewed").wait_for()
    with ZipFile(export("Excel evidence pack","evidence.zip")) as archive:
        book=openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))
        data={r[1]:r[2] for r in list(book["Finalisation"].values)[1:]}
        assert data["Status"]=="Reviewed" and data["Reviewed by"]=="Supervisor"
        assert data["Lowest stressed AUD"]==-29200 and data["First stressed deficit"]=="2027-01"
        assert data["Forecast workpaper revision"]!=data["Events workpaper revision"]
        assert book["Cash forecast"]["E16"].value==49000 and book["Cash forecast"]["H16"].value==-29200
        assert book["Subsequent events"]["E2"].value=="After issue"
    package=export("Portable audit file","finalisation.audit")
    with ZipFile(package) as archive:
        assert json.loads(archive.read("manifest.json"))["version"]=="1.7"
        assert len(json.loads(archive.read("reporting/finalisation.json")))==2
    copy=Path(folder)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    subprocess.run(["node","validate.mjs",copy],check=True)
    page=workspace()
    click("Import")
    page.locator('input[accept=".audit"]').set_input_files(copy)
    page.locator("dialog").wait_for(state="hidden")
    click("Finalisation")
    page.get_by_text("Reviewed by Supervisor",exact=False).wait_for()
    page.locator(".projection summary").click()
    assert page.locator(".projection tbody tr").count()==15
    page.locator(".closing .doc").filter(has_text="Going concern workpaper").click()
    fill("result","Received updated facility agreement")
    click("Submit for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    click("Finalisation")
    page.get_by_text("Reassess",exact=True).wait_for()
    assert not errors,errors
    print("Offline sensitivity, subsequent events, review, Excel, restore and stale evidence passed")
    browser.close()

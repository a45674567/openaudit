"""Exercise estimate review, sensitivity, Excel and portable evidence offline."""
from io import BytesIO
from pathlib import Path
import json
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import openpyxl
from playwright.sync_api import sync_playwright, expect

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
    click("Workpapers")
    click("New workpaper")
    page.get_by_label("Procedure template").select_option(label="ASA 540 · Estimates")
    fill("risk","Overstatement of deferred proceeds and understatement of claims")
    fill("result","Agreed contractual proceeds and inspected comparable rates. Tested claims data against service records.")
    fill("conclusion","See individual assessments of estimation uncertainty and disclosures.")
    click("Submit for review")
    review()
    click("Estimates")

    def select(key,value):
        page.locator("[name="+key+"]").select_option(value)

    def begin(title, recorded, approach, fields):
        click("New estimate")
        fill("title",title)
        fill("recorded",recorded)
        fill("date","2026-06-30")
        select("approach",approach)
        paper=page.locator("[name=paper] option").filter(has_text="Estimates")
        select("paper",paper.get_attribute("value"))
        for key,value in fields.items():
            fill(key,value)

    begin("Deferred consideration", "105", "Discounted cash flow", dict(
        method="Discounted contractual proceeds",
        assumptions="Management expects full collection in one year at a discount rate of 4.76%.",
        data="Inspected the signed sale agreement and market yields.",
        risk="Valuation risk from the choice of rate. Tested management review of comparables.",
        flows="110",rate="10",shift="12",
        support="Agreed proceeds to contract. Used a 10% yield for comparable unsecured exposures.",
        uncertainty="A 2.5 percentage point shift changes present value by around two dollars.",
        disclosures="Checked the description of significant unobservable inputs in Note 7.",
        prior="105",outcome="100",retrospective="The previous sale settled below estimate after an unanticipated delay.",
        biasReview="Investigate optimistic discount selection across other sales and discuss with those charged with governance.",
        response="Discuss the difference with management and assess the impact on the opinion."))
    select("level","Level 3")
    select("bias","Possible bias")
    click("Save estimate draft")
    page.get_by_role("alert").filter(has_text="all three discount rates").wait_for()
    fill("shift","2.5")
    assert "$102.33" in page.locator(".estimateResult table").inner_text()
    assert "$97.78" in page.locator(".estimateResult table").inner_text()
    click("Save estimate draft")
    click("Revise estimate")
    click("Submit estimate for review")
    page.get_by_role("alert").filter(has_text="Conclude").wait_for()
    select("conclusion","Misstated")
    click("Submit estimate for review")
    review()
    click("All estimates")
    begin("Warranty provision","55","Range",dict(
        method="Historical claims by product cohort",assumptions="Stable mix and unit repair costs.",
        data="Agreed service register to claim invoices.",risk="Completeness of returns. Tested monthly reconciliations.",
        lower="40",upper="50",support="Observed repair costs and claim rates support all amounts in this interval.",
        uncertainty="Rate variability across recent cohorts drives the range.",disclosures="Checked provision reconciliation in Note 8.",
        retrospective="First year of this product.",biasReview="Consistent treatment of low and high cost cohorts.",
        response="Amount within range. No adjustment proposed."))
    select("bias","No indicator")
    select("conclusion","Reasonable")
    click("Submit estimate for review")
    page.get_by_role("alert").filter(has_text="outside the supported range").wait_for()
    fill("recorded","45")
    click("Submit estimate for review")
    review()
    click("All estimates")
    for key in ("Repeated direction","Possible bias"):
        page.get_by_label("Filter estimates").select_option(key)
        assert page.locator(".estimates .doc").count()==1
    page.locator(".estimates .doc").click()
    page.get_by_text("Both differences",exact=False).wait_for()
    with ZipFile(export("Excel evidence pack","evidence.zip")) as archive:
        book=openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))
        rows={row[1]:row for row in list(book["Estimates"].values)[1:]}
        d=rows["Deferred consideration"]
        assert d[6:15]==(105,100,100,5,"Above",105,100,5,True)
        assert d[20]=="Supervisor" and d[17]==rows["Warranty provision"][17]
        assert rows["Warranty provision"][9:11]==(0,"Within range")
        assert book["Estimate cash flows"]["C2"].value==110
        assert [row[2:] for row in list(book["Estimate sensitivity"].values)[1:]]==[(7.5,102.33,2.33),(10,100,0),(12.5,97.78,-2.22)]
        assert book["Estimate evidence"].max_row==21
    package=export("Portable audit file","estimates.audit")
    with ZipFile(package) as archive:
        assert json.loads(archive.read("manifest.json"))["version"]=="1.9"
        assert len(json.loads(archive.read("workpapers/estimates.json")))==3
    copy=Path(folder)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    subprocess.run(["node","validate.mjs",copy],check=True)
    page=workspace()
    click("Import")
    page.locator('input[accept=".audit"]').set_input_files(copy)
    page.locator("dialog").wait_for(state="hidden")
    click("Estimates")
    page.locator(".estimates .doc").filter(has_text="Deferred consideration").click()
    page.get_by_text("Reviewed by Supervisor",exact=False).wait_for()
    page.emulate_media(color_scheme="dark")
    page.set_viewport_size({"width":390,"height":780})
    assert page.locator(".estimates").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    page.set_viewport_size({"width":1320,"height":900})
    page.locator(".estimates .doc").filter(has_text="Open workpaper").click()
    fill("result","Updated comparables")
    click("Submit for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    click("Estimates")
    expect(page.locator(".estimates .doc").filter(has_text="Reassess")).to_have_count(2)
    assert not errors,errors
    print("Offline estimates, review, range, sensitivity, Excel, portability and stale evidence passed")
    browser.close()

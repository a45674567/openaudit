"""Synthetic weekly staffing, independent specialist replay, retest and export."""
from copy import deepcopy
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import json
import os
import runpy
import shutil
import subprocess

from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(os.getenv("OA89_OUTPUT", tmp))
    root.mkdir(exist_ok=True)
    errors = []
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))

    def workspace():
        page = browser.new_page(viewport={"width":1440,"height":1020}, reduced_motion="reduce")
        page.set_default_timeout(16000)
        page.on("pageerror",lambda err:errors.append(str(err)))
        page.goto("http://127.0.0.1:4173/")
        page.locator("mark").wait_for()
        page.wait_for_function("!!navigator.serviceWorker.controller")
        page.context.set_offline(True)
        return page

    def click(name):
        p.get_by_role("button",name=name,exact=True).click()

    def wait(text):
        p.get_by_text(text,exact=False).first.wait_for()

    def save(name,file):
        with p.expect_download() as d:
            click(name)
        d.value.save_as(root/file)

    def expand(text):
        p.locator("summary").filter(has_text=text).first.click()

    def capture(selector,name):
        p.locator(selector).first.evaluate("el=>el.scrollIntoView({block:'center'})")
        if os.getenv("OA89_OUTPUT"):
            p.screenshot(path=root/name,animations="disabled")

    def fields(scope,**values):
        for k,v in values.items():
            el=p.locator(f"{scope} [name={k}]")
            if el.evaluate("el=>el.tagName")== "SELECT":
                el.select_option(label=v)
            else:
                el.fill(v)

    def actor(name):
        click("Settings")
        p.locator("dialog [name=name]").fill(name)
        click("Save")

    p=workspace()
    actor("Jamie Lee")
    click("Firm quality")
    click("Workspace")
    p.locator(".firm input[type=file]").set_input_files("examples/firm.json")
    wait("Banksia Assurance")
    click("Staffing")
    for job,hours,actual,rate,decision in [("Workshop","40","41.01","101.50","Proceed"),("Fieldwork","10","2.50","33.33","Pending")]:
        click("Schedule staff")
        fields(".firm form",date="2026-07-07",reference=job,tenure="2",limit="5",person="Robin Chen",
               start="2026-07-06",end="2026-07-10",budget=hours,actual=actual,rate=rate,
               conflictCheck="Check full period and roster.",competence="Supervised exercise.",decision=decision)
        click("Save record")
        p.locator(".firm form").wait_for(state="detached")
    p.get_by_label("Seven days from").fill("2026-07-06")
    wait("63.77%")
    expect(p.get_by_role("table",name="Weekly capacity")).to_contain_text("-12.00")
    wait("Schedule overlap")
    expand("Daily hours through")
    capture(".firmMeasures","staffing.png")
    click("Workspace")
    save("Export firm Excel","Staffing.xlsx")
    save("Back up firm","Staffing.json")
    book=load_workbook(root/"Staffing.xlsx")
    assert list(book["Weekly capacity"].values)[1]==("Robin Chen","40.00","10.00","-12.00",*(["10.00"]*5),"0.00","0.00")
    assert list(book["Job comparison"].values)[1][4:]==("4162.52","4060.00","-102.52","102.53")
    assert book["Allocation checks"]["D2"].value
    p.close()

    def planning():
        p.get_by_role("complementary").get_by_role("button",name="Planning",exact=True).click()
        expand("Specialist programmes")

    def workpaper():
        click("Workpapers")
        p.get_by_role("button",name="SMSF · Pension minimum",exact=False).first.click()

    def portable(name):
        click("Export")
        save("Verified portable 2.0",name)
        for tool in [["node","validate.mjs"],["python","specifications/portable.py"]]:
            subprocess.run([*tool,str(root/name)],check=True)
        with ZipFile(root/name) as z:
            return [json.loads(line) for line in z.read("audit-trail.jsonl").splitlines()]

    p=workspace()
    planning()
    original=Path("examples/specialist.csv")
    fixed=root/"Corrected.csv"
    fixed.write_text(original.read_text().replace("5500","6000"))
    p.get_by_label("Specialist listing",exact=True).set_input_files(original)
    wait("1 flagged in 2")
    area="details:has(> summary:text-is('Specialist programmes'))"
    fields(area,criteria="Synthetic full-year rate of 4 percent",units="AUD",response="Request follow-up on FUND02",
           owner="Workshop",due="2027-04-01",context="Full year. Check the member profile and rounding independently.")
    click("Save specialist results")
    wait("Results saved.")
    workpaper()
    wait("Complete the specialist scope")
    planning()
    click("Continue or retest schedule")
    wait("FUND02 · Row 3")
    fields(".specialRows",outcome="Escalated",evidence="Training bank statement 2",reason="AUD 500 short. Obtain subsequent payment evidence and check reporting obligations.")
    capture(".specialRows","specialist.png")
    click("Record observation")
    wait("0 pending · 1 escalated")
    click("Save specialist results")
    wait("Results saved.")
    workpaper()
    p.locator('textarea[name=conclusion]').fill("Report the shortfall for separate follow-up.")
    click("Submit for review")
    wait("Another auditor must review")
    actor("Taylor")
    approve=p.get_by_role("button",name="Approve specialist revision")
    expect(approve).to_be_disabled()
    listing=p.get_by_label("Original specialist listing")
    listing.set_input_files(fixed)
    wait("original listing or its observations differ")
    expect(approve).to_be_disabled()
    listing.set_input_files(original)
    wait("Reperformed 2 observations")
    p.locator('textarea[name=scope]').fill("Rechecked all amounts, the simulated bank statement and escalation.")
    approve.click()
    wait("Reviewed by Taylor")
    planning()
    save("Export reviewed observations","Findings.docx")
    with ZipFile(root/"Findings.docx") as z:
        content=z.read("word/document.xml")
        for term in [b"FUND02",b"-500.00",b"Taylor",b"Training bank statement 2",b"Escalated"]:
            assert term in content
    events=portable("Reviewed.audit")
    click("Export")
    save("Excel evidence pack","Evidence.zip")
    with ZipFile(root/"Evidence.zip") as z:
        wb=load_workbook(BytesIO(z.read("Working paper.xlsx")))
        assert list(wb["Specialist observations"].values)[-1][9:13]==("-500.00","Yes","Escalated","Training bank statement 2")
        assert list(wb["Specialist reviews"].values)[1][-1]=="Recorded"
    lookup={e["id"]:e for e in events}
    check=runpy.run_path("specifications/portable.py")["check_specialist"]
    replay="org.openaudit.specialist-replay"
    key="org.openaudit.specialist"
    review=next(e for e in events if replay in e.get("extensions",{}))
    broken=deepcopy(review)
    broken["extensions"][replay]["flagged"]=0
    incomplete=deepcopy(lookup[review["payload"]["revision"]])
    incomplete["extensions"][key]["followUp"]["answers"]=[]
    for invalid in [broken,dict(review,by="Local auditor"),dict(review,extensions={}),incomplete]:
        try:
            check(invalid,lookup)
        except ValueError as err:
            assert "specialist" in str(err)
        else:
            raise AssertionError("Unsupported approval accepted")
    actor("Local auditor")
    click("Continue or retest schedule")
    p.get_by_label("Specialist listing",exact=True).set_input_files(fixed)
    wait("0 flagged in 2")
    click("Save specialist results")
    wait("Results saved.")
    expect(p.get_by_role("button",name="Export reviewed observations")).to_be_disabled()
    updated=portable("Retest.audit")
    revisions=[e for e in updated if key in e.get("extensions",{})]
    assert revisions[-1]["extensions"][key]["followUp"]["previous"]==review["payload"]["revision"]
    assert not revisions[-1]["extensions"][key]["followUp"]["answers"]
    assert all("Robin Chen" not in json.dumps(e) for e in updated)
    assert not errors,errors
    browser.close()
    print("Weekly staffing, specialist replay, retest and archive round trips passed.")

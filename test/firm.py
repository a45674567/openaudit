"""Offline firm management, safeguards, workbook and journal round-trip."""
import json
import os
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
import openpyxl
from playwright.sync_api import sync_playwright

with sync_playwright() as pw, TemporaryDirectory() as tmp:
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    errors = []
    def workspace():
        page = browser.new_page(viewport={"width":1300,"height":960})
        page.set_default_timeout(25000)
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.goto("http://127.0.0.1:4173/")
        page.locator("mark").wait_for()
        page.wait_for_function("!!navigator.serviceWorker.controller")
        page.context.set_offline(True)
        return page
    page = workspace()
    def click(label):
        page.get_by_role("button",name=label,exact=True).click()
    def fields(**data):
        for k,v in data.items():
            el=page.locator(f".firm [name={k}]")
            if el.evaluate("e=>e.tagName")=="SELECT":
                el.select_option(label=v)
            else:
                el.fill(v)
    def save(**data):
        fields(**data)
        click("Save record")
        page.locator(".firm form").wait_for(state="detached")
    def wait(text):
        page.get_by_text(text,exact=False).first.wait_for()
    def export(label,file):
        with page.expect_download() as f:
            click(label)
        f.value.save_as(file)
    click("Settings")
    page.locator("dialog [name=name]").fill("Jamie Lee")
    click("Save")
    click("Firm quality")
    click("Set up system")
    save(date="2026-01-01",firm="Banksia Assurance",operations="Alex Quinn",ethics="Robin Chen",monitor="Jamie Lee",
         authority="Partners report to the board monthly with an allocation of two days per week.",
         scope="Two offices performing external audits of private entities. New audit software this year.",
         network="Independent practice. No network requirements or services.",
         policy="Screen for conflicts and resources at renewal. Require a review for statutory triggers and elevated fraud risk.",
         complaints="Ethics lead investigates confidential reports and escalates breaches to the board.",
         communications="Notify teams of findings immediately and document external obligations in the compliance log.",
         retention="Retain quality documentation for ten years under training policy QP-04, subject to longer obligations.",
         personnel="Robin Chen",partners="Sam Tran",cycle="2",selection="Rotate completed files across partners and prioritise new systems.",
         firstDue="2026-12-31")
    wait("Banksia Assurance")
    click("Quality risks")
    click("Add risk")
    save(date="2026-01-02",area="Engagement performance",objective="Resolve technical differences before reporting.",
         risk="Teams may close files without documenting consultations.",assessment="Elevated likelihood after the system change, with potentially severe effects in one office.",
         response="Review the consultation log and require partner sign-off before closure.",owner="Alex Quinn",frequency="At file closure",evidence="Training policy QP-08")
    click("Independence")
    click("Record confirmation")
    save(date="2026-03-23",status="Confirmed",evidence="Written confirmation IND-206 held in the training register.",action="No exceptions noted.")
    wait("Anniversary 2027-03-23")
    click("Monitoring")
    click("Add activity")
    fields(date="2026-06-10",riskId="Teams may close files without documenting consultations.",inspector="sam tran",
           objectivity="Independent technical partner with allocated time and no involvement in this audit.",
           reference="TRAIN-021",completed="2026-05-20",partner="Sam Tran",team="Sam Tran\nTaylor Reeves",reviewer="Dana Shah",
           selection="First file after the new system went live in Hobart.",procedures="Compared technical mailbox with consultation sign-offs on the completed file.",
           findings="Consultation omitted from the closure checklist.",impact="Severe, not pervasive",
           reason="Potential for unresolved reporting matters in the pilot office. Other offices use the previous controls.",
           cause="Checklist migration dropped the consultation field.",action="Restore the consultation check and retest all pilot files.",owner="Alex Quinn",
           due="2026-07-01",communication="Board and pilot team advised on 10 June. Reviewed report impact with ethics lead.")
    click("Save record")
    wait("The inspector cannot")
    save(inspector="Jordan West")
    wait("Last 2026-06-10")
    click("Evaluation")
    click("Evaluate system")
    fields(date="2026-06-18",assessment="Consultation documentation remains deficient in one office. Review all migrated files.",
           coverage="Inspection of the pilot file and July follow-up. No network monitoring.",conclusion="Reasonable assurance",
           action="Alex to restore the control immediately and verify completed files by 1 July.",
           communication="Board and teams advised 18 June. Ethics lead assessed external notification obligations.",
           performance="Board to review the change process with the managing partner in July.")
    click("Save record")
    wait("Address severe effects")
    save(conclusion="Except for severe, non-pervasive deficiencies")
    wait("2027-06-18")
    click("Overview")
    page.mouse.move(1,1)
    page.locator('aside').evaluate('el=>el.scrollTop=0')
    if os.getenv("OPENAUDIT_FIRM_SAMPLE"):
        page.screenshot(path=os.environ["OPENAUDIT_FIRM_SAMPLE"]+".png")
    page.set_viewport_size({"width":390,"height":780})
    page.emulate_media(color_scheme="dark")
    assert page.locator(".firm").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    page.set_viewport_size({"width":1300,"height":960})
    page.emulate_media(color_scheme="light")
    click("Monitoring")
    click("Assess remediation")
    save(date="2026-07-02",outcome="Effective",implementation="Checklist restored and deployed to both sites on 20 June.",
         testing="All six pilot files now show signed consultations. No further omissions.",next="Close and sample again next cycle.")
    click("Overview")
    wait("Reassess")
    wait("0 · 0 overdue")
    click("Workspace")
    path=Path(os.getenv("OPENAUDIT_FIRM_SAMPLE",tmp+"/firm"))
    export("Back up firm",Path(str(path)+".json"))
    export("Export firm Excel",Path(str(path)+".xlsx"))
    entries=json.loads(Path(str(path)+".json").read_text())["entries"]
    book=openpyxl.load_workbook(Path(str(path)+".xlsx"))
    assert [r[0] for r in list(book["Revision history"].values)[1:]]==[e["id"] for e in entries]
    assert book["Open actions"].max_row==1
    assert book["Evaluations"]["I2"].value==entries[4]["id"]
    assert book["Remediation"]["G2"].value==book["Monitoring"]["J2"].value==entries[3]["id"]
    assert len(entries)==6 and len(entries[4]["data"]["basis"])==4
    page.reload()
    page.locator("mark").wait_for()
    click("Firm quality")
    wait("Reassess")
    page.close()
    page=workspace()
    click("Firm quality")
    click("Workspace")
    page.locator(".firm input[type=file]").set_input_files(Path(str(path)+".json"))
    wait("Reassess")
    click("History")
    wait("Consultation omitted")
    click("Settings")
    page.get_by_text("Encrypt local workspace",exact=True).click()
    for name in ("pass","confirm"):
        page.locator(f"dialog [name={name}]").fill("synthetic vault test")
    click("Encrypt and lock")
    page.locator(".gate [name=pass]").fill("synthetic vault test")
    click("Unlock")
    page.locator("mark").wait_for()
    click("Firm quality")
    wait("Banksia Assurance")
    wait("Reassess")
    assert not errors,errors
    browser.close()
    print("Firm monitoring, inspection eligibility, annual evaluation, follow-up, Excel and offline restore passed.")

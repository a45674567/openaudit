"""Offline governance, management letters, retained communications and reporting."""
import os
from io import BytesIO
import sys
import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from reportlab.pdfgen import canvas
from xml.etree import ElementTree
import openpyxl
from playwright.sync_api import sync_playwright

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    errors = []

    def workspace():
        page = browser.new_page(viewport={"width": 1300, "height": 870})
        page.set_default_timeout(15000)
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.goto("http://127.0.0.1:4173")
        page.locator("mark").wait_for()
        page.wait_for_function("!!navigator.serviceWorker.controller")
        page.context.set_offline(True)
        return page

    def click(name):
        page.get_by_role("button", name=name, exact=True).click()

    def fill(name, value):
        page.locator("[name="+name+"]").fill(value)

    def actor(name):
        click("Settings")
        fill("name",name)
        click("Save")

    def export(name, path):
        click("Export")
        with page.expect_download() as download:
            click(name)
        download.value.save_as(Path(tmp)/path)
        return Path(tmp)/path

    def import_file(path):
        click("Import")
        page.locator('input[accept=".audit"]').set_input_files(path)
        page.locator("dialog").wait_for(state="hidden")

    def values(**fields):
        for key,value in fields.items():
            fill(key,value)

    def status(value):
        page.wait_for_function("v=>document.querySelector('.quality .riskStatus')?.textContent===v",arg=value)

    def select(key,value):
        page.locator("[name="+key+"]").select_option(value)

    source=Path(tmp)/"base.audit"
    if len(sys.argv)>1:
        source=Path(sys.argv[1])
    else:
        subprocess.run(["node","--input-type=module","-e","""
            import {qualityFixture} from './test/quality-fixture.ts';
            import {snapshot} from './src/archive.ts';
            import {writeFileSync} from 'node:fs';
            writeFileSync(process.argv[1],await snapshot((await qualityFixture()).work));
            """,str(source)],check=True)
    page=workspace()
    import_file(source)
    sample=os.environ.get("OPENAUDIT_GOVERNANCE_SAMPLE")
    actor("Taylor")
    click("Workpapers")
    click("New workpaper")
    page.get_by_label("Procedure template").select_option(label="ASA 260 / 265 · Governance communications")
    values(risk="Control deficiencies may not reach the right recipients.",
           result="Read simulated minutes and delivery records. Compared the findings with the control tests.",
           conclusion="The board and management were notified. Remediation remains under review.")
    click("Submit for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    actor("Morgan")
    fill("scope","Reviewed communications, timing and management response.")
    click("Approve revision")
    page.get_by_text("Reviewed by Morgan",exact=False).wait_for()
    actor("Taylor")

    click("Governance")
    click("Start governance register")
    assert page.locator("[name=periodEnd]").input_value()=="2026-06-30"
    assert page.locator("[name=reportDate]").input_value()=="2026-09-10"
    values(recipients="All directors receive communications. The finance director coordinates corrective actions.",
           process="Planning meeting in March and written close report in September. Significant issues are raised promptly.",
           scope="Interim work in April and final work in August. We focused on revenue cut-off and supplier changes.",
           ethics="Relevant ethical requirements include the independence provisions of APES 110.",
           independence="No additional relationships requiring discussion were identified in this training scenario.")
    click("Findings")
    values(practices="We discussed the basis for provisions and the related financial report disclosures.",
           difficulties="No significant access difficulties. We discussed the requested management representations with the board.",
           findings="Our simulated reporting assessment is unchanged. We draw attention to the control matter below.",
           controls="Internal assessment of the supplier change log and payment approvals, individually and together.")
    click("Deficiencies")
    click("Add deficiency")
    values(title="Supplier bank changes",found="2026-08-18",description="Two changes lacked documented independent approval.",
           effect="Payments could be diverted to an unintended account.",
           recommendation="Require independent verification before activating new bank details.",
           basis="Internal risk assessment considered the payment volume and absence of a secondary check.",
           response="Finance will introduce a second check. Retest after rollout.",owner="Finance director",due="2026-11-30")
    select("rating","Significant")
    select("stage","In progress")
    click("Communications")
    click("Add communication")
    values(recipient="Board of directors",subject="Planning and independence",communicationsent="2026-03-05",
           communicationdue="2026-03-06",copy="Planning file G1",record="Delivered to the full board before interim work.")
    for i in (0,1):
        page.locator("[name=topic"+str(i)+"]").check()
    click("Add communication")
    values(recipient="Board of directors",subject="Audit findings and control deficiencies",communicationdue="2026-09-03")
    page.locator("[name=topic2]").check()
    page.locator("[name=include0]").check()
    click("Submit for review")
    page.get_by_role("alert").filter(has_text="communication date").wait_for()
    click("Add communication")
    select("audience","Management")
    values(recipient="Finance director",subject="Action on supplier bank changes",communicationdue="2026-09-03")
    page.locator("[name=include0]").check()
    click("Save governance draft")
    status("Draft")
    letters={}
    for audience in ("management","governance"):
        button=page.get_by_role("button",name="Download "+audience+" letter",exact=True).last
        with page.expect_download() as download:
            button.click()
        letter=Path(tmp)/(audience+".docx")
        download.value.save_as(letter)
        letters[audience]=letter
        with ZipFile(letter) as z:
            text=" ".join(ElementTree.fromstring(z.read("word/document.xml")).itertext())
            assert "Supplier bank changes" in text and "Payments could be diverted" in text
            assert "Internal risk assessment" not in text and "Internal assessment" not in text
            assert ("basis for provisions" in text)==(audience=="governance")
    click("Revise governance")
    click("Communications")
    select("communicationIndex","1")
    values(communicationsent="2026-09-02",record="Full board received the simulated findings. Chair acknowledged within one day.")
    click("Submit for review")
    page.get_by_role("alert").filter(has_text="retained copy").wait_for()
    pdf=Path(tmp)/"training-board.pdf"
    doc=canvas.Canvas(str(pdf))
    doc.drawString(60,785,"Training only / Simulated board communication / 2 September 2026")
    doc.drawString(60,754,"We discussed the basis for provisions, disclosures and requested representations.")
    doc.drawString(60,730,"Supplier bank changes lacked independent approval. Payments could be misdirected.")
    doc.drawString(60,702,"Recommendation: verify changes independently before activation.")
    doc.drawString(60,665,"Our financial report audit considered controls to design procedures.")
    doc.drawString(60,640,"We express no control effectiveness opinion. Only identified significant issues are noted.")
    doc.save()
    page.locator('input[accept=".pdf"]').set_input_files(pdf)
    click("Inspect copy")
    page.locator(".replyPdf canvas").wait_for()
    click("Close copy")
    select("communicationIndex","2")
    values(communicationsent="2026-09-02",record="Finance director acknowledged action plan.",copy="Management file G3")
    page.set_viewport_size({"width":390,"height":780})
    assert page.locator(".content").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    page.set_viewport_size({"width":1300,"height":870})
    click("Conclusion")
    select("exchange","Adequate")
    values(evaluation="The board asked about retesting and the finance director agreed to report progress monthly.",
           conclusion="No limitation on evidence identified. Monitor the outstanding corrective action.")
    paper=page.locator("[name=paper] option").filter(has_text="Governance communications")
    select("paper",paper.get_attribute("value"))
    click("Submit for review")
    status("Awaiting review")
    actor("Morgan")
    fill("scope","Checked the two audiences, retained copies and outstanding follow-up.")
    click("Approve revision")
    status("Reviewed")
    if sample:
        page.locator(".content").evaluate("e=>e.scrollTop=0")
        page.screenshot(path=sample+"-governance.png")
    click("Reporting")
    page.get_by_text("Reassess",exact=True).wait_for()
    click("Revise report")
    click("Refresh sources")
    click("Submit report for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    actor("Taylor")
    fill("scope","Inspected the report date, periods and governance assessment.")
    click("Approve revision")
    page.locator(".reporting .riskStatus").get_by_text("Reviewed",exact=True).wait_for()
    package=export("Portable audit file","governance.audit")
    with ZipFile(package) as archive:
        assert json.loads(archive.read("manifest.json"))["version"]=="1.17"
        versions=json.loads(archive.read("reporting/governance.json"))
        assert len(versions)==2
        records=[json.loads(line) for line in archive.read("audit-trail.jsonl").splitlines()]
        assert [r['payload'] for r in records if r['payload']['kind']=='report'][-1]['governanceRevision']==versions[-1]
    excel=export("Excel evidence pack","written.zip")
    with ZipFile(excel) as archive:
        book=openpyxl.load_workbook(BytesIO(archive.read("Working paper.xlsx")))

        assert book["Governance"]["B2"].value=="Reviewed"
        assert book["Governance"]["L2"].value==1
        assert book["Control deficiencies"]["C2"].value=="Supplier bank changes"
        assert book["Communications"]["J3"].value==book["Control deficiencies"]["B2"].value
        assert book["Communications"]["C4"].value=="Management"
        assert archive.read(book["Communications"]["N3"].hyperlink.target)==pdf.read_bytes()
    copy=Path(tmp)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    subprocess.run(["node","validate.mjs",copy],check=True)
    page=workspace()
    import_file(copy)
    click("Governance")
    status("Reviewed")

    click("View training-board.pdf")
    page.locator(".replyPdf canvas").wait_for()
    if sample:
        shutil.copyfile(package,sample+"-synthetic.audit")
        shutil.copyfile(excel,sample+"-excel.zip")
        for name,letter in letters.items():
            shutil.copyfile(letter,sample+"-"+name+".docx")
    assert not errors,errors
    browser.close()
    print("Governance and management letters, deficiencies, follow-up, PDF, Excel and portable 1.17 passed.")

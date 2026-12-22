"""Offline ASA 720 annual report review and retained document integration."""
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


    source=Path(tmp)/"source.audit"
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
    sample=os.environ.get("OPENAUDIT_ANNUAL_SAMPLE")
    large=len(sys.argv)>1
    current,prior,expected=("833","800","832.85") if large else ("1.01","1","1.00")
    pdf=Path(tmp)/"annual-review.pdf"
    doc=canvas.Canvas(str(pdf))
    doc.drawString(64,782,"Training company / Annual review / Year ended 30 June 2026")
    doc.drawString(64,755,"Synthetic document for review only")
    doc.showPage()
    doc.drawString(64,782,"Financial highlights / Cash at year end")
    doc.drawString(64,755,f"This year AUD {current} / Prior year AUD {prior}")
    if large:
        doc.drawString(64,728,"Figures in this summary are rounded to the nearest dollar.")
    doc.save()
    actor("Taylor")
    click("Reporting")
    click("Revise report")
    click("Other information")
    click("Start annual report review")
    fill("oiarrangements","Agreed with management that the annual review and chair’s letter will be published online in September.")
    click("Add document")
    values(oititle="Annual review",oireceived="2026-09-08",
           oiwork="Read both pages. Compared cash at year end for both periods to the financial statements.",
           oiknowledge="Considered liquidity and financing information against the cash forecast and available evidence.")
    page.locator('input[accept=".pdf"]').set_input_files(pdf)
    page.get_by_role("button",name="View annual-review.pdf").wait_for()
    for i,amount in enumerate((current,prior)):
        click("Add comparison")
        fill("oiitem"+str(i),"Year-end cash")
        fill("oipage"+str(i),"2")
        option=page.locator("[name=oiline"+str(i)+"] option").filter(has_text="Cash flows · Closing cash")
        select("oiline"+str(i),option.get_attribute("value"))
        if i:
            select("oiperiod1","prior")
        fill("oiamount"+str(i),amount)
    page.get_by_role("button",name="View page 2").first.click()
    page.locator(".oiDialog canvas").wait_for()
    assert "2 / 2" in page.locator(".oiDialog").inner_text()
    page.get_by_role("dialog").get_by_role("button",name="Close PDF").click()
    assert "$"+expected in page.locator(".oiFigures").first.inner_text()
    assert "Agrees" in page.locator(".oiFigures").last.inner_text()
    select("oioutcome","Consistent")
    if large:
        fill("oimodification","The qualification relates to an omitted expense accrual. Cash balances in the summary are unaffected.")
    fill("oiconclusion","The final annual review was read. Follow up on the chair’s letter before publication.")
    click("Submit report for review")
    page.get_by_role("alert").filter(has_text="explain the difference").wait_for()
    fill("oiexplanation0","Rounding to whole dollars agrees with the stated presentation basis." if large else "Investigated a one cent difference in the example.")
    click("Submit report for review")
    page.get_by_role("alert").filter(has_text="conclusion addressing").wait_for()
    select("oioutcome","Difference explained")
    fill("oiinvestigation","Private audit note. Discussed presentation with management and recomputed the comparison.")
    page.set_viewport_size({"width":390,"height":780})
    assert page.locator(".content").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    page.set_viewport_size({"width":1300,"height":870})
    click("Add document")
    values(oititle="Chair’s letter",oiowner="Taylor",oidue="2026-09-15")
    click("Submit report for review")
    page.get_by_role("alert").filter(has_text="representation request").wait_for()
    fill("oirequest","Requested a written undertaking to provide the final letter before publication. Management agreed.")
    click("Save report draft")
    click("Revise report")
    click("Other information")
    assert page.locator("[name=oiamount0]").input_value()==current
    click("Draft")
    page.locator(".previewReport").get_by_text("Other Information",exact=True).wait_for()
    assert "Private audit note" not in page.locator(".previewReport").inner_text()
    assert "Chair’s letter" not in page.locator(".previewReport").inner_text()
    click("Submit report for review")
    page.get_by_text("Another auditor",exact=False).wait_for()
    actor("Morgan")
    fill("scope","Checked current and comparative cash, agreed rounding, retained final document and arrangements for remaining information.")
    click("Approve revision")
    page.locator(".reporting .riskStatus").get_by_text("Reviewed",exact=True).wait_for()
    if large:
        page.get_by_text("Download held",exact=False).wait_for()
    else:
        with page.expect_download() as download:
            click("Download draft")
        html=Path(tmp)/"draft.html"
        download.value.save_as(html)
        content=html.read_text(encoding="utf-8")
        assert "<h2>Other Information</h2>" in content and "Private audit note" not in content
    click("Other information")
    if sample:
        page.locator(".content").evaluate("el=>el.scrollTop=0")
        page.screenshot(path=sample+"-review.png")
        page.get_by_role("heading",name="Reconcile selected amounts").evaluate("el=>{el.scrollIntoView();document.querySelector('.content').scrollTop-=28}")
        page.screenshot(path=sample+"-comparisons.png")
    excel=export("Excel evidence pack","annual.zip")
    with ZipFile(excel) as z:
        book=openpyxl.load_workbook(BytesIO(z.read("Working paper.xlsx")))
        annual=book["Other information"]
        sheet=book["Annual comparisons"]
        assert annual.max_row==3 and sheet.max_row==3
        assert annual["C2"].value=="Annual review" and annual["E3"].value=="Taylor"
        assert z.read(annual["I2"].hyperlink.target)==pdf.read_bytes()
        assert sheet["J2"].value==float(expected) and sheet["K2"].value==(.15 if large else .01)
        assert sheet["K3"].value==0 and sheet["B2"].value==annual["B2"].value
    package=export("Portable audit file","annual.audit")
    with ZipFile(package) as z:
        assert json.loads(z.read("manifest.json"))["version"]=="1.19"
    copy=Path(tmp)/"copy.audit"
    subprocess.run(["python","specifications/portable.py",package,"--write",copy],check=True)
    subprocess.run(["node","validate.mjs",copy],check=True)
    page=workspace()
    import_file(copy)
    click("Reporting")
    click("Other information")
    click("View annual-review.pdf")
    page.locator(".oiDialog canvas").wait_for()
    page.get_by_role("dialog").get_by_role("button",name="Close PDF").click()
    if sample:
        shutil.copyfile(package,sample+"-synthetic.audit")
        shutil.copyfile(excel,sample+"-excel.zip")
    locked=Path(tmp)/"locked.audit"
    subprocess.run(["node","test/annual-file.mjs",package,locked],check=True)
    page=workspace()
    import_file(locked)
    actor("Taylor")
    click("File assembly")
    page.get_by_text("Final file locked",exact=True).wait_for()
    click("Record subsequent work")
    page.get_by_text("Other information · Chair’s letter",exact=True).wait_for()
    values(date="2026-09-15",reason="Received the final letter before publication on 15 September.",
           change="Added the simulated follow-up record for the chair’s letter.",
           procedures="Read the final version and compared liquidity commentary with the forecast and note 3.",
           evidence="Final copy and comparison retained in supplemental training file OI-02.",
           conclusion="No additional inconsistency identified in this example.",
           impact="No change to the training report. Discussed conclusion with the partner.")
    click("Save record")
    page.get_by_text("Awaiting review by someone",exact=False).wait_for()
    actor("Morgan")
    click("Review addendum")
    values(date="2026-09-16",extent="Considered the final letter, evidence, timing and effect on users.")
    select("outcome","Accepted")
    click("Save record")
    page.locator(".filing form").wait_for(state="detached")
    filed=export("Portable audit file","filed.audit")
    with ZipFile(filed) as z:
        trail=[json.loads(line) for line in z.read("audit-trail.jsonl").splitlines()]
        original=[e for e in trail if e["payload"]["kind"]=="report"][-1]
        addition=trail[-2]["payload"]["record"]
        assert addition["source"]==original["id"] and "ASA 720" in addition["reason"]
        assert original["payload"]["otherInformation"]["documents"][1]["received"] is None
        assert trail[-1]["payload"]["record"]["outcome"]=="Accepted"
    subprocess.run(["node","validate.mjs",filed],check=True)
    if sample:
        shutil.copyfile(filed,sample+"-follow-up.audit")
    assert not errors,errors
    browser.close()
    print("ASA 720 comparisons, investigation, expected documents, review, retained PDF and format 1.19 passed.")

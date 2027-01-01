"""End-to-end synthetic group, disclosures, XBRL and specialist work in an offline profile."""
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as XML
from zipfile import ZipFile
import json, hashlib, re, os, shutil, subprocess, runpy
from copy import deepcopy
from io import BytesIO
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright, expect
from word_return import exercise_word
from disclosure_return import exercise_disclosure

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(os.getenv("OA42_OUTPUT", tmp))
    root.mkdir(exist_ok=True)
    subprocess.run(["node","test/inventory.test.ts"],check=True,
                   env=dict(os.environ,OA_INVENTORY_OUTPUT=str(root)))
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    p = browser.new_page(viewport={"width":1400,"height":950})
    p.set_default_timeout(16000)
    errors=[]
    p.on("pageerror",lambda e: errors.append(str(e)))
    p.goto("http://127.0.0.1:4173")
    p.locator("mark").wait_for()
    p.wait_for_function("!!navigator.serviceWorker.controller")
    p.context.set_offline(True)
    def click(label):
        p.get_by_role("button",name=label,exact=True).click()
    def expand(text):
        p.locator("summary").filter(has_text=text).first.click()
    def wait(text):
        p.get_by_text(text,exact=False).first.wait_for()
    def save(label,name):
        with p.expect_download() as dl:
            click(label)
        dl.value.save_as(root/name)
    def capture(name):
        if os.getenv("OA42_OUTPUT"):
            p.screenshot(path=root/(name+".png"),animations="disabled")
    click("Import")
    p.locator('input[accept=".audit"]').set_input_files(root/"Inventory.audit")
    p.locator("dialog").wait_for(state="hidden")
    p.reload()
    p.locator("mark").wait_for()
    click("Reporting")
    expand("Balance trail")
    p.get_by_label("Validate balance workbook").set_input_files(root/"Linked balances.xlsx")
    wait("4 balance rows match")
    expand("Financial statement preparation")
    for i,text in enumerate(["Synthetic private company","Lower of cost and NRV","See simulated declaration"]):
        p.locator('[name=policy]').nth(i).fill(text)
    note = "Lower of cost and net realisable value. The July sale supports the $10 write-down."
    click("Note 3 · Inventory")
    expect(p.get_by_role("combobox",name="Supporting note")).to_have_value("2")
    expect(p.get_by_role("table",name="Supporting accounts")).to_contain_text("90.00")
    p.get_by_label("Linked policy").select_option("2")
    p.get_by_label("Note explanation").fill(note)
    p.get_by_label("Reporting prompts").select_option("Charity")
    expect(p.locator("[name=policy]").first).to_have_value("")
    p.get_by_label("Reporting prompts").select_option("Company · AASB 1060")
    click("Note 3 · Inventory")
    expect(p.get_by_label("Note explanation")).to_have_value(note)
    p.get_by_label("Statement preview").select_option("Cash flows")
    expect(p.get_by_role("table",name="Cash flows")).to_contain_text("Closing cash")
    expect(p.get_by_label("Note explanation")).to_have_count(0)
    p.get_by_label("Statement preview").select_option("Financial position")
    click("Note 3 · Inventory")
    click("Hide sidebar")
    p.set_viewport_size({"width":410,"height":820})
    p.emulate_media(color_scheme="dark")
    p.locator(".statementNote").filter(has=p.get_by_label("Supporting note")).evaluate("el=>el.scrollIntoView({block:'center'})")
    assert p.locator(".accountsEditor").filter(has=p.locator("[name=policy]")).evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert p.get_by_role("region", name="Account reconciliation").evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    capture("note-narrow")
    p.set_viewport_size({"width":1400,"height":950})
    p.emulate_media(color_scheme="light")
    click("Show sidebar")
    save("Save accounts draft","Preparation.json")
    stored=json.loads((root/"Preparation.json").read_bytes())
    assert stored["notes"][2]["text"]==note and "facts" not in stored
    p.reload()
    p.locator("mark").wait_for()
    click("Reporting")
    expand("Financial statement preparation")
    upload=p.get_by_label("Resume accounts draft")
    upload.set_input_files({"name":"prior.json","mimeType":"application/json",
        "buffer":json.dumps(dict(stored,sourceHash="0"*64)).encode()})
    wait("This draft belongs to another engagement")
    upload.set_input_files(root/"Preparation.json")
    click("Resume this draft")
    click("Note 3 · Inventory")
    expect(p.get_by_label("Note explanation")).to_have_value(note)
    expect(p.get_by_label("Linked policy")).to_have_value("2")
    expect(p.locator("[name=policy]").nth(1)).to_have_value("Lower of cost and NRV")
    p.locator(".statementNote").filter(has=p.get_by_label("Supporting note")).evaluate("el=>el.scrollIntoView({block:'center'})")
    capture("inventory-note")
    p.locator('[name=digital]').check()
    save("Download draft accounts","accounts.zip")
    with ZipFile(root/"accounts.zip") as z:
        instance=z.read("training.xbrl")
        schema=z.read("training.xsd")
        XML.fromstring(schema)
        (root/"training.xsd").write_bytes(schema)
        facts=json.loads(z.read("facts.json"))
        receipt=json.loads(z.read("Draft checks.json"))
        assert receipt["report"]==facts["report"] and receipt["notes"]==len(facts["notes"])
        assert receipt["lines"]==len(facts["facts"]) and receipt["excelChecks"]>0
        assert receipt["files"]=={name:hashlib.sha256(z.read(name)).hexdigest() for name in
            ["Preparation.json","facts.json","Draft accounts.docx","Draft accounts.xlsx"]}
        wait("notes checked across Word, Excel and JSON")
        assert "Preliminary.txt" in z.namelist() and "disclosures.json" not in z.namelist()
        assert json.loads(z.read("Preparation.json")) == stored
        stock, = [n for n in facts["notes"] if n["caption"]=="Inventory"]
        assert stock["policy"]==2 and stock["text"]==note and stock["current"]=="90.00"
        assert stock["movement"]=="-10.00" and stock["adjustment"]=="-10.00"
        assert stock["accounts"][0]["entries"]
        assert [f["note"] for f in facts["facts"] if f["label"]=="Inventory"]==[3]
        book=load_workbook(BytesIO(z.read("Draft accounts.xlsx")))
        account, = [row for row in book["Accounts"].values if row[2]=="1200"]
        assert account[4:9]==("100.00","-10.00","90.00","100.00","-10.00")
        assert account[9]==stock["accounts"][0]["entries"][0]
        assert book["Notes"]["I4"].value==note and book["Notes"]["H4"].value==2
        with ZipFile(BytesIO(z.read("Draft accounts.docx"))) as doc:
            body=XML.fromstring(doc.read("word/document.xml"))
            assert len(body.findall(".//{*}tbl"))==4+len(facts["notes"])
            assert note in "".join(body.itertext())
        expected=len(facts["facts"])*2
        assert len(XML.fromstring(instance).findall("{urn:openaudit:training:2026}*"))==expected
        (root/"training.xbrl").write_bytes(instance)
        (root/"Draft accounts.xlsx").write_bytes(z.read("Draft accounts.xlsx"))
        returned=[{"name":name,"mimeType":"application/octet-stream","buffer":z.read(name)} for name in ["Draft checks.json",*receipt["files"]]]
    expand("Check draft copies")
    copies=p.get_by_label("Draft receipt and listed copies")
    copies.set_input_files(returned)
    wait("All four copies match")
    copies.set_input_files([dict(item,buffer=b"edited") if item["name"]=="Draft accounts.docx" else item for item in returned])
    wait("Changed since export · Draft accounts.docx")
    expect(p.get_by_text("All four copies match",exact=False)).to_have_count(0)
    expand("Check returned XBRL")
    check=p.get_by_role("region",name="Digital comparison")
    schema_file=p.get_by_label("Training schema",exact=True)
    schema_file.set_input_files(root/"training.xsd")
    def digital(raw):
        p.get_by_label("Returned XBRL",exact=True).set_input_files(
            {"name":"returned.xbrl","mimeType":"application/xml","buffer":raw})
        expect(check).to_have_count(0)
        click("Compare digital facts")
    digital(instance)
    expect(check).to_contain_text(f"{expected} facts checked · 0 differences")
    first=re.search(rb'(<oa:Line1 [^>]+>)([^<]+)(</oa:Line1>)',instance)
    changed=instance[:first.start(2)]+b"123456789.01"+instance[first.end(2):]
    (root/"returned.xbrl").write_bytes(changed)
    digital(changed)
    expect(check).to_contain_text(f"{expected} facts checked · 1 difference")
    check.evaluate("el=>el.scrollIntoView({block:'center'})")
    assert check.locator("tbody td").evaluate_all("cells => cells.every(c => getComputedStyle(c).whiteSpace === 'nowrap')")
    capture("digital")
    p.set_viewport_size({"width":410,"height":830})
    assert check.evaluate("el=>el.getBoundingClientRect().right<=innerWidth+1")
    p.set_viewport_size({"width":1400,"height":950})
    save("Download digital comparison","comparison.json")
    comparison=json.loads((root/"comparison.json").read_text())
    assert comparison["report"]==facts["report"] and comparison["differences"]==1
    assert comparison["taxonomyHash"]==hashlib.sha256(schema).hexdigest()
    assert comparison["instanceHash"]==hashlib.sha256(changed).hexdigest()
    assert len(comparison["rows"])==expected
    assert comparison["rows"][0]["expected"]==first[2].decode()
    assert comparison["rows"][0]["observed"]=="123456789.01"
    digital_note="Agreed write-down to the revised working draft."
    field=check.get_by_label("Explanation for Line1 · Current")
    expect(check).to_contain_text("1 open · 0 no longer seen")
    field.fill(digital_note)
    expect(check).to_contain_text("0 open · 0 no longer seen")
    check.evaluate("el=>el.scrollIntoView({block:'end'})")
    capture("digital-review")
    click("Save digital workpaper")
    wait("Digital comparison saved in Workpapers")
    wait("Saved XBRL · Draft")
    digital(changed)
    expect(field).to_have_value(digital_note)
    digital(changed.replace(b"123456789.01",b"123456789.02"))
    expect(field).to_have_value("")
    digital(instance)
    expect(check).to_contain_text("0 open · 1 no longer seen")
    click("Save digital workpaper")
    wait("Digital comparison saved in Workpapers")
    for raw,message in [
        (instance.replace(first[0],b""),"Missing fact"),
        (instance.replace(first[0],first[0]*2),"Duplicate fact"),
        (instance.replace(b"training.xsd",b"https://invalid.example/schema.xsd"),"Check the training schema reference"),
        (instance.replace(b"iso4217:AUD",b"iso4217:USD"),"Check the training schema reference"),
        (instance.replace(b'unitRef="AUD"',b'unitRef="other"',1),"Check the context, AUD unit"),
        (instance.replace(b"2026-06-30",b"2026-06-29",1),"Check the training schema reference"),
        (b'<!DOCTYPE xbrl>'+instance,"Use the exported instance")]:
        digital(raw)
        wait(message)
        expect(check).to_have_count(0)
    schema_file.set_input_files({"name":"other.xsd","mimeType":"application/xml",
                                 "buffer":schema.replace(b'monetaryItemType',b'stringItemType')})
    digital(instance)
    wait("Training taxonomy differs")
    expect(check).to_have_count(0)
    expand("Check returned XBRL")
    expand("Check returned accounts")
    returns=p.get_by_role("region",name="Returned draft results")
    p.get_by_label("Original Preparation.json").set_input_files(root/"Preparation.json")
    def compare(file):
        p.get_by_label("Returned workbook",exact=True).set_input_files(root/file)
        click("Compare returned draft")
    inventory, = [c for c in book["Statements"]["C"] if c.value=="Inventory"]
    book["Statements"][f"E{inventory.row}"]="99.00"
    book["Policies"]["C2"]="Changed company basis"
    book.save(root/"Returned.xlsx")
    compare("Returned.xlsx")
    expect(returns).to_contain_text("4 differences · 4 open")
    expect(returns).to_contain_text("Current note tie")
    expect(returns).to_contain_text("Current · Total assets")
    click("Hide sidebar")
    explanation="Inspect the changed entity wording with the reviewer."
    returns.get_by_label("Explanation for Policies!C2").fill(explanation)
    p.set_viewport_size({"width":410,"height":820})
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert returns.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    p.set_viewport_size({"width":1400,"height":950})
    click("Show sidebar")
    returns.evaluate("el=>el.scrollIntoView({block:'start'})")
    capture("returned")
    save("Download marked workbook","Marked.xlsx")
    marked=load_workbook(root/"Marked.xlsx")
    cell=marked["Statements"][f"E{inventory.row}"]
    assert cell.value=="99.00" and "Current note tie" in cell.comment.text
    assert [row[6] for row in marked["Exceptions"].values if row[0]=="Explained"]==[explanation]
    click("Save accounts check")
    wait("Returned accounts saved in Workpapers.")
    compare("Returned.xlsx")
    expect(returns).to_contain_text("4 differences · 3 open")
    compare("Draft accounts.xlsx")
    expect(returns).to_contain_text("0 differences · 0 open · 4 no longer seen")
    click("Save accounts check")
    wait("Returned accounts saved in Workpapers.")
    click("Export")
    save("Excel evidence pack","checked.zip")
    with ZipFile(root/"checked.zip") as z:
        evidence=load_workbook(BytesIO(z.read("Working paper.xlsx")))
        log=list(evidence["Returned accounts"].values)[1:]
        assert sorted(row[10] for row in log)==sorted(["Open"]*3+["Explained","No differences"]+["No longer seen"]*4)
        assert len({row[7] for row in log})==2
        facts_log=list(evidence["Digital facts"].values)[1:]
        assert len(facts_log)==2*expected
        flagged=[r for r in facts_log if r[15]!="Agreed"]
        assert sorted(r[15] for r in flagged)==["Explained","No longer seen"]
        assert all(r[16]==digital_note and r[7]=="Line1" for r in flagged)
        assert next(r for r in flagged if r[15]=="Explained")[5]==comparison["instanceHash"]
    expand("Disclosure review")
    form=p.locator(".disclosureReview")
    expect(form.locator("fieldset")).to_have_count(21)
    for template, label, blank, topic in [
            ("Association","Jurisdiction","NSW","Committee declaration"),
            ("Charity","ACNC profile","ACNC · large","Key management compensation")]:
        p.get_by_label("Reporting prompts").select_option(template)
        expand("Disclosure review")
        form.get_by_label(label).select_option(blank)
        expect(form).to_contain_text(topic)
        expect(form.locator("[name=scope12] option")).to_have_count(2)
    p.get_by_label("Reporting prompts").select_option("Company · AASB 1060")
    expand("Disclosure review")
    expect(form.get_by_label("Tier 2 basis")).to_have_value("")
    form.get_by_label("Period start").fill("2025-07-01")
    form.get_by_label("Tier 2 basis").select_option(index=1)
    form.get_by_label("Applicable compilation").fill("AASB 1060 · March 2024 compilation for periods beginning in 2025")
    form.get_by_label("Template assessment").select_option("Applicable")
    form.get_by_label("Reason for the assessment").fill("Synthetic private company. Check the Tier 2 election and public accountability assessment.")
    form.locator("[name=scope6]").select_option("Included")
    form.locator("[name=link6]").select_option("3")
    form.locator("[name=note6]").fill("Note 3 · Inventory write-down and policy 2")
    form.locator("[name=scope20]").select_option("Not applicable")
    click("Save disclosure draft")
    wait("Enter a reference or exclusion reason")
    form.locator("[name=note20]").fill("No synthetic franking balance or distributions.")
    form.get_by_label("Show outstanding only").check()
    expect(form.locator("fieldset")).to_have_count(19)
    form.get_by_label("Show outstanding only").uncheck()
    form.locator("[name=scope6]").evaluate("el=>el.closest('fieldset').scrollIntoView({block:'center'})")
    capture("checklist")
    click("Hide sidebar")
    p.set_viewport_size({"width":410,"height":820})
    assert form.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    assert form.locator(".disclosureList").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    p.set_viewport_size({"width":1400,"height":950})
    click("Show sidebar")
    click("Save disclosure draft")
    wait("Disclosure draft saved")
    expect(form.locator("[name=link6]")).to_have_value("3")
    expect(form).to_contain_text("19 of 21 outstanding")
    p.locator("[name=policy]").first.fill("Changed policy wording")
    wait("The active wording or note links differ")
    p.locator("[name=policy]").first.fill(stored["policies"][0])
    expect(form.locator("[name=reassessed]")).to_have_count(0)
    click("Export")
    save("Excel evidence pack","disclosure.zip")
    with ZipFile(root/"disclosure.zip") as z:
        evidence=load_workbook(BytesIO(z.read("Working paper.xlsx")))
        assert "Disclosure checks" in evidence.sheetnames
        checks=list(evidence["Disclosure assessments"].values)[1:]
        assert len(checks)==21 and checks[6][-2:]==(3,"Inventory")
        assert checks[20][14]=="Not applicable" and checks[6][3]=="AU-1"
        checks_hash=checks[0][11]
        assert len(checks_hash)==64
    click("Download draft accounts")
    wait("Resolve and independently review the disclosure record")
    click("Workpapers")
    p.get_by_role("button",name="Returned XBRL · returned.xbrl",exact=False).first.click()
    p.locator('textarea[name=conclusion]').fill("Reperformed the retest and traced the change to the approved source.")
    click("Submit for review")
    wait("Another auditor must review")
    click("Settings")
    p.locator('dialog [name=name]').fill("Taylor")
    click("Save")
    p.locator('textarea[name=scope]').fill("Checked all amounts against the report and the revised instance.")
    click("Approve revision")
    wait("Reviewed by Taylor")
    click("Reporting")
    expand("Financial statement preparation")
    expand("Check returned XBRL")
    wait("Saved XBRL · Reviewed revision")
    click("Analytics")
    expand("Statement tie-out")
    p.get_by_label("Local instance").set_input_files(root/"training.xbrl")
    expect(p.locator('[name=fact] option')).to_have_count(expected)
    expand("Cycle testing")
    p.get_by_label("Run cycle CSV").set_input_files("examples/purchases.csv")
    wait("1 of 2 groups flagged")
    p.get_by_label("Amount band").select_option("Lower")
    p.get_by_label("Search cycle groups").fill("Sample B")
    wait("1 matching")
    save("Export local job","job.json")
    save("Export cycle results","cycle.json")
    capture("cycle")
    subprocess.run(["node","analytics/cycle.mjs","-i","examples/purchases.csv","-j",str(root/"job.json"),"-o",str(Path(tmp)/"scheduled.json")],check=True)
    assert json.loads((root/"cycle.json").read_text())["analysis"]==json.loads((Path(tmp)/"scheduled.json").read_text())["analysis"]
    click("Group audit")
    expand("Prepare group trial balance")
    p.get_by_label("Group period end").fill("2026-06-30")
    p.get_by_label("Rate source and translation assumptions").fill("Training rates · NZD 0.90 to 0.95, historical capital at 0.90")
    listing=p.get_by_label("Component mapping and eliminations")
    listing.set_input_files("examples/components.csv")
    click("Calculate group balances")
    wait("2 components · 1 elimination")
    capture("component")
    save("Download consolidated trial","group.zip")
    with ZipFile(root/"group.zip") as z:
        assert b"3999,5.00,-6.00" in z.read("trial.csv")
    partial=Path("examples/intercompany.csv").read_text().replace("47.50,1,1,Elimination","47.49,1,1,Elimination")
    (root/"partial.csv").write_text(partial)
    listing.set_input_files(root/"partial.csv")
    click("Calculate group balances")
    wait("2 exceptions · 2 intercompany accounts")
    expect(p.get_by_role("button",name="Save group review draft")).to_be_disabled()
    expect(p.get_by_role("button",name="Start with prepared components")).to_be_disabled()
    save("Download group exceptions","exceptions.zip")
    with ZipFile(root/"exceptions.zip") as z:
        assert "trial.csv" not in z.namelist() and b"-0.01" in z.read("intercompany.csv")
    listing.set_input_files("examples/intercompany.csv")
    p.get_by_label("Independent group trial").set_input_files("examples/group-trial.csv")
    click("Calculate group balances")
    wait("0 exceptions · 2 intercompany accounts")
    view=p.get_by_label("Reconciliation view")
    view.select_option("Intercompany")
    expect(p.get_by_role("region",name="Intercompany",exact=True)).to_contain_text("Cleared")
    view.select_option("Reserve movements")
    expect(p.get_by_role("region",name="Reserve movements")).to_contain_text("-8.50")
    region=p.get_by_role("region",name="Group reconciliation")
    region.evaluate("el=>el.scrollIntoView({block:'center'})")
    capture("translation")
    click("Hide sidebar")
    p.set_viewport_size({"width":410,"height":820})
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert region.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    p.set_viewport_size({"width":1400,"height":950})
    click("Show sidebar")
    save("Download consolidated trial","reconciled.zip")
    with ZipFile(root/"reconciled.zip") as z:
        assert b"3999,0.00,-8.50" in z.read("trial.csv")
        assert b"3999,0.00,-8.50" in z.read("components/C002.csv")
        assert b"E1,C001,1200,-45.00,-47.50" in z.read("adjustments.csv")
        assert len(json.loads(z.read("group.json"))["comparison"])==5
    click("Save group review draft")
    wait("Group review draft saved")
    p.reload()
    p.locator("mark").wait_for()
    click("Group audit")
    expand("Prepare group trial balance")
    click("Replay intercompany.csv · 2026-06-30 · Draft")
    wait("0 exceptions · 2 intercompany accounts")
    click("Start with prepared components")
    wait("C001.csv · 3 accounts")
    wait("C002.csv · 4 accounts")
    wait("adjustments.csv · 2 lines")
    expect(p.get_by_role("combobox",name="Consolidated trial balance",exact=True)).to_have_value("")
    expect(p.locator("textarea[name=testing]")).to_have_value("")
    click("Cancel")
    click("Export")
    save("Excel evidence pack","group-evidence.zip")
    with ZipFile(root/"group-evidence.zip") as z:
        evidence=load_workbook(BytesIO(z.read("Working paper.xlsx")))
        assert list(evidence["Group translation"].values)[2][11]=="-8.50"
        assert [r[-1] for r in list(evidence["Intercompany balances"].values)[1:]]==["Cleared","Cleared"]
    click("Group audit")
    expand("Prepare group trial balance")
    p.get_by_label("Group period end").fill("2026-06-30")
    p.get_by_label("Rate source and translation assumptions").fill("Training only · prior NZD 0.90, current 0.95 and average 0.925")
    listing.set_input_files("examples/group-report.csv")
    p.get_by_label("Independent group trial").set_input_files("examples/group-comparatives.csv")
    expand("Comparative statements (optional)")
    p.get_by_label("Group caption map").set_input_files("examples/group-captions.csv")
    flows=p.get_by_label("Cash and equity movements",exact=True)
    click("Calculate group balances")
    wait("For statements supply")
    (root/"offsetting.csv").write_text(Path("examples/group-flows.csv").read_text().replace(",current,50,",",current,50.01,").replace(",current,19,",",current,18.99,"))
    flows.set_input_files(root/"offsetting.csv")
    click("Calculate group balances")
    wait("Resolve 2 statement differences")
    expect(p.get_by_role("button",name="Save group review draft")).to_be_disabled()
    differences=p.get_by_role("region",name="Statement differences")
    expect(differences).to_contain_text("-0.01")
    save("Download group exceptions","offsetting.zip")
    flows.set_input_files("examples/group-flows.csv")
    click("Calculate group balances")
    wait("All four statements reconcile")
    preview=p.get_by_role("region",name="Group statements",exact=True)
    columns=preview.get_by_role("region",name="Statement columns")
    expect(columns).to_contain_text("71.00")
    expect(columns).to_contain_text("79.00")
    preview.evaluate("el=>el.scrollIntoView({block:'center'})")
    capture("statements")
    expand("Cash and equity inputs by column")
    expect(preview.get_by_role("region",name="Statement movements")).to_contain_text("19.00")
    expand("Cash and equity inputs by column")
    click("Translation movement")
    expect(preview.get_by_role("region",name="Statement sources")).to_contain_text("-8.00")
    selector=preview.get_by_role("combobox",name="Group statement",exact=True)
    selector.select_option("Financial position")
    click("Amounts receivable")
    expect(preview.get_by_role("region",name="Statement sources")).to_contain_text("E1")
    preview.get_by_label("Column period").select_option("prior")
    expect(columns).to_contain_text("280.00")
    click("Hide sidebar")
    p.set_viewport_size({"width":410,"height":820})
    assert preview.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    p.set_viewport_size({"width":1400,"height":950})
    click("Show sidebar")
    save("Download group statements","statements.zip")
    with ZipFile(root/"statements.zip") as z:
        assert b"Closing equity,GROUP,Consolidated,280.00,359.00" in z.read("statements.csv")
    click("Save group review draft")
    wait("Group review draft saved")
    p.reload()
    p.locator("mark").wait_for()
    click("Group audit")
    expand("Prepare group trial balance")
    click("Replay group-report.csv · 2026-06-30 · Statements · Draft")
    wait("All four statements reconcile")
    selector.select_option("Cash flows")
    expect(columns).to_contain_text("359.00")
    click("Export")
    save("Excel evidence pack","statement-evidence.zip")
    with ZipFile(root/"statement-evidence.zip") as z:
        evidence=load_workbook(BytesIO(z.read("Working paper.xlsx")))
        assert any(r[3:]==("Profit or loss","GROUP","Consolidated","72.00","71.00") for r in evidence["Group statements"].values)
        assert len(list(evidence["Group statement checks"].values))==25
        assert any(r[5:8]==("1200","E1","Elimination") for r in evidence["Group statement sources"].values)
    p.get_by_role("complementary").get_by_role("button",name="Planning",exact=True).click()
    expand("Specialist programmes")
    p.get_by_label("Specialist listing").set_input_files("examples/specialist.csv")
    wait("1 flagged in 2")
    save("Download all observations","observations.json")
    for field,text in [("criteria","Synthetic pension policy"),("units","AUD"),("response","Investigate the shortfall"),("owner","Workshop"),("due","2027-04-01")]:
        p.locator('details').filter(has_text="Specialist programmes").last.locator(f'[name={field}]').fill(text)
    click("Save specialist results")
    wait("Results saved.")
    expect(p.get_by_role("button",name="Export reviewed observations")).to_be_disabled()
    click("Reporting")
    expand("Financial statement preparation")
    # An independent group preparation draft leaves this report intact.
    expand("Check returned XBRL")
    wait("Saved XBRL · Reviewed revision")
    click("Export")
    save("Verified portable 2.0","expanded.audit")
    for cmd in [["node","validate.mjs"],["python","specifications/portable.py"]]:
        subprocess.run([*cmd,str(root/"expanded.audit")],check=True)
    with ZipFile(root/"expanded.audit") as z:
        history=list(map(json.loads,z.read("audit-trail.jsonl").splitlines()))
        digital_revisions=[v for v in history if "org.openaudit.digital-review" in v.get("extensions",{})]
        assert len(digital_revisions)==3 and len({v["target"] for v in digital_revisions})==1
        submitted,=[v for v in digital_revisions if v["payload"]["ready"]]
        approval,=[v for v in history if v["by"]=="Taylor" and v["payload"].get("revision")==submitted["id"]]
        # Check semantic rejection independently of the ZIP integrity checks.
        check_digital=runpy.run_path("specifications/portable.py")["check_digital"]
        lookup={v["id"]:v for v in history}
        reviews={v["payload"]["revision"] for v in history if v["payload"]["kind"]=="review"}
        key="org.openaudit.digital-review"
        altered=deepcopy(next(v for v in digital_revisions if v["extensions"][key]["previous"] is None))
        altered["extensions"][key]["rows"][0]["difference"]="0.00"
        self_review=dict(approval,by=submitted["extensions"][key]["checkedBy"])
        for invalid,reason in [(altered,"Invalid digital fact"),(self_review,"Independent digital review")]:
            try:
                check_digital(invalid,lookup,reviews)
            except ValueError as error:
                assert reason in str(error),error
            else:
                raise AssertionError(reason)
        checks=[v for v in history if "org.openaudit.returned-accounts" in v.get("extensions",{})]
        assert len(checks)==2 and len({v["target"] for v in checks})==1
        assert sorted(len(v["extensions"]["org.openaudit.returned-accounts"]["cleared"]) for v in checks)==[0,4]
        review,=[v["extensions"]["org.openaudit.disclosure"] for v in history if "org.openaudit.disclosure" in v.get("extensions",{})]
        assert review["items"][6]["note"]=={"number":3,"caption":"Inventory"}
        assert len(review["items"])==21 and review["assessment"]["wording"]==checks_hash
        for key in ["disclosure","specialist","group-preparation"]:
            assert any("org.openaudit."+key in item.get("extensions",{}) for item in history)
    click("Revise report")
    click("Save report draft")
    wait("Saved XBRL · Reassess")
    assert not errors,errors
    exercise_word(browser, root)
    exercise_disclosure(browser, root)
    browser.close()
    print("Office checks, digital facts, disclosure gates, cycle replay, translation and specialist schedules passed")

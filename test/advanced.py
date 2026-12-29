"""End-to-end synthetic group, disclosures, XBRL and specialist work in an offline profile."""
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as XML
from zipfile import ZipFile
import json, os, shutil, subprocess
from playwright.sync_api import sync_playwright, expect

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
    p.locator('[name=digital]').check()
    save("Download draft accounts","accounts.zip")
    with ZipFile(root/"accounts.zip") as z:
        instance=z.read("training.xbrl")
        XML.fromstring(z.read("training.xsd"))
        facts=json.loads(z.read("facts.json"))
        expected=len(facts["facts"])*2
        assert len(XML.fromstring(instance).findall("{urn:openaudit:training:2026}*"))==expected
        (root/"training.xbrl").write_bytes(instance)
    expand("Disclosure review")
    for i in range(15):
        if i:
            p.locator(f'[name=scope{i}]').select_option("Included")
        p.locator(f'[name=note{i}]').fill("Synthetic checklist item "+str(i+1))
    click("Save disclosure draft")
    wait("Disclosure draft saved")
    click("Download draft accounts")
    wait("Resolve and independently review the disclosure record")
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
    p.get_by_label("Component mapping and eliminations").set_input_files("examples/components.csv")
    click("Calculate group balances")
    wait("2 components · 1 elimination")
    capture("component")
    save("Download consolidated trial","group.zip")
    with ZipFile(root/"group.zip") as z:
        assert b"3999,5.00,-6.00" in z.read("trial.csv")
    click("Save group review draft")
    wait("Group review draft saved")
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
    click("Export")
    save("Verified portable 2.0","expanded.audit")
    for cmd in [["node","validate.mjs"],["python","specifications/portable.py"]]:
        subprocess.run([*cmd,str(root/"expanded.audit")],check=True)
    with ZipFile(root/"expanded.audit") as z:
        history=list(map(json.loads,z.read("audit-trail.jsonl").splitlines()))
        for key in ["disclosure","specialist"]:
            assert any("org.openaudit."+key in item.get("extensions",{}) for item in history)
    assert not errors,errors
    browser.close()
    print("Office checks, digital facts, disclosure gates, cycle replay, translation and specialist schedules passed")

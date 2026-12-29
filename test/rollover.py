"""Exercise a manager preview, a separate preparer's access and offline reopening."""
import json, os, secrets, shutil, subprocess, uuid
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    root=Path(os.getenv("OA43_OUTPUT",tmp))
    root.mkdir(exist_ok=True)
    log=json.loads(subprocess.check_output(["node","--input-type=module","-e","""
      import {fixture} from './test/quality-fixture.ts';
      import {binderKey} from './src/accounts.ts';
      const {log,paper}=await fixture();
      paper.extensions={[binderKey]:"Permanent / Revenue"};
      console.log(JSON.stringify(log));
    """]))
    src=log[0]['eng']
    dest=str(uuid.uuid4())
    profiles=[dict(name=name,role=role,engagements=ids,token=secrets.token_hex(24))
              for name,role,ids in [('Manager','manager',[src,dest]),('Reviewer','reviewer',[src]),('Preparer','preparer',[dest])]]
    server=subprocess.Popen(["node","server.mjs"],stdout=subprocess.PIPE,env=dict(os.environ,
        PORT="0",HOST="127.0.0.1",AUDIT_ORIGINS="http://127.0.0.1:4173",AUDIT_USERS=json.dumps(profiles),
        AUDIT_DB=":memory:",AUDIT_POSTGRES=""))
    try:
        url="http://127.0.0.1:"+server.stdout.readline().decode().split()[-1]
        api=pw.request.new_context(base_url=url)
        for e in log:
            token=profiles[int(e["payload"]["kind"]=="review")]["token"]
            response=api.post("/api/sync",data=dict(eng=src,cursor=0,events=[e]),headers={"Authorization":"Bearer "+token})
            assert response.ok,response.status
        browser=pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
        errors=[]
        def click(name):
            p.get_by_role("button",name=name,exact=True).click()
        def details(name):
            p.locator("summary").filter(has_text=name).first.click()
        def connect(idx,eng):
            global p
            p=browser.new_page(viewport={"width":1400,"height":950})
            p.set_default_timeout(18000)
            p.on("pageerror",lambda err:errors.append(str(err)))
            p.goto("http://127.0.0.1:4173")
            p.locator("mark").wait_for()
            p.wait_for_function("!!navigator.serviceWorker.controller")
            click("Local workspace")
            for key,value in dict(id=eng,token=profiles[idx]["token"],url=url).items():
                p.locator(f'dialog [name={key}]').fill(value)
            click("Connect and sync")
            p.get_by_text("Synced",exact=False).first.wait_for()
        connect(0,src)
        p.locator("aside .client").click()
        details("Roll forward team")
        p.get_by_label("Destination engagement ID").fill(dest)
        p.get_by_label("New reporting period").fill("2027")
        p.get_by_label("Reason for rollover").fill("Renew dispatch procedures")
        p.locator('dialog [name=template]').check()
        p.locator('dialog [name=schedule]').select_option(index=1)
        click("Preview rollover")
        panel=p.get_by_role("region",name="Rollover preview")
        expect(panel).to_contain_text("Inspect dispatch notes")
        expect(panel).to_contain_text("2 comparative balances")
        p.get_by_label("New reporting period").fill("June 2027")
        expect(panel).to_have_count(0)
        click("Preview rollover")
        details("Inspect adjusted balances")
        if os.getenv("OA43_OUTPUT"):
            p.screenshot(path=root/"preview.png")
        click("Create team period")
        p.locator("aside .client").filter(has_text="June 2027").wait_for()
        details("Binder")
        details("Prior period")
        p.get_by_text("Renew dispatch procedures",exact=False).wait_for()
        click("Export")
        with p.expect_download() as dl:
            click("Verified portable 2.0")
        dl.value.save_as(root/"Team.audit")
        for cmd in [["node","validate.mjs"],["python","specifications/portable.py"]]:
            subprocess.run([*cmd,str(root/"Team.audit")],check=True)
        connect(2,dest)
        p.context.set_offline(True)
        p.reload()
        p.locator("aside .client").filter(has_text="June 2027").wait_for()
        click("Workpapers")
        details("Binder")
        p.get_by_label("File type").select_option(label="Permanent")
        p.get_by_label("Search binder").fill("ASA 330")
        p.get_by_text("1 of 1 workpaper version").wait_for()
        details("Prior period")
        p.get_by_text("Cash",exact=True).first.wait_for()
        if os.getenv("OA43_OUTPUT"):
            p.screenshot(path=root/"binder.png")
        p.get_by_role("button",name="Sales · Draft · Permanent").click()
        expect(p.get_by_role("button",name="Save draft",exact=True)).to_be_disabled()
        expect(p.locator('[name=result]')).to_have_value("")
        p.locator("aside .client").click()
        expect(p.get_by_text("Roll forward team engagement")).to_have_count(0)
        assert not errors,errors
        browser.close()
        print("Team rollover, review preview, restricted file and offline access passed.")
    finally:
        server.terminate()
        server.wait(timeout=10)

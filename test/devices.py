"""Two profiles, competing offline results, a lost credential and an authorised replacement."""
import json, os, secrets, shutil, subprocess, uuid
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    root=Path(os.getenv("OA44_OUTPUT",tmp))
    root.mkdir(exist_ok=True)
    log=json.loads(subprocess.check_output(["node","--input-type=module","-e","""
      import {event,uuid} from './src/core.ts';
      import {paper} from './src/pilot.ts';
      const eng=uuid();
      console.log(JSON.stringify([event(eng,{kind:"eng",name:"Example",period:"2027"},eng,[],"Partner"),
         event(eng,paper("Stock count","Reconcile the signed listing","ASA 501"),uuid(),[],"Partner")]));
    """]))
    eng=log[0]["eng"]
    def credential(label):
        return dict(label=label,token=secrets.token_hex(24),revoked=False)
    laptop,desk,office=map(credential,["Laptop","Desk","Office"])
    accounts=[dict(name="Alex",role="preparer",devices=[laptop,desk],engagements=[eng]),
              dict(name="Partner",role="manager",deviceAdmin=True,devices=[office],engagements=[eng])]
    server=subprocess.Popen(["node","server.mjs"],stdout=subprocess.PIPE,env=dict(os.environ,
        PORT="0",HOST="127.0.0.1",AUDIT_ORIGINS="http://127.0.0.1:4173",AUDIT_USERS=json.dumps(accounts),
        AUDIT_DB=":memory:",AUDIT_POSTGRES=""))
    try:
        url="http://127.0.0.1:"+server.stdout.readline().decode().split()[-1]
        api=pw.request.new_context(base_url=url,extra_http_headers={"Authorization":"Bearer "+office["token"]})
        assert api.post("/api/sync",data=dict(eng=eng,cursor=0,events=log)).ok
        browser=pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
        errors=[]
        def click(p,label):
            p.get_by_role("button",name=label,exact=True).click()
        def connect(p,device,new=False):
            if new:
                p.on("pageerror",lambda e:errors.append(str(e)))
                p.set_default_timeout(22000)
                p.goto("http://127.0.0.1:4173/")
                p.locator("mark").wait_for()
                p.wait_for_function("!!navigator.serviceWorker.controller")
                click(p,"Local workspace")
            else:
                click(p,"Reconnect")
            for k,v in dict(url=url,id=eng,token=device["token"]).items():
                p.locator(f'dialog [name={k}]').fill(v)
            click(p,"Connect and sync")
            p.get_by_text("Synced",exact=True).first.wait_for()
        def editor(p):
            click(p,"Workpapers")
            p.get_by_role("button",name="Stock count",exact=False).first.click()
        def devices(p):
            click(p,"Settings")
            p.locator("summary").filter(has_text="Device and sync status").click()
        def shot(p,name):
            if os.getenv("OA44_OUTPUT"):
                p.screenshot(path=root/(name+".png"),animations="disabled")
        a,b=[browser.new_page(viewport={"width":1400,"height":1000}) for _ in range(2)]
        connect(a,laptop,True)
        connect(b,office,True)
        editor(a)
        click(a,"Reserve for editing")
        a.get_by_text("Reserved by Alex",exact=False).wait_for()
        editor(b)
        b.get_by_text("Reserved by Alex",exact=False).wait_for()
        shot(b,"reservation")
        a.context.set_offline(True)
        a.locator("[name=result]").fill("Counted warehouse stock")
        click(a,"Save draft")
        b.locator("[name=result]").fill("Counted shop stock")
        click(b,"Save draft")
        devices(b)
        click(b,"Refresh registered devices")
        click(b,"Revoke Laptop for Alex")
        b.get_by_label("Reason for revocation").select_option(label="Exercise")
        click(b,"Confirm revocation")
        b.get_by_text("Revoked Laptop for Alex.",exact=True).wait_for()
        shot(b,"devices")
        b.keyboard.press("Escape")
        a.context.set_offline(False)
        a.get_by_text("Firm access withdrawn",exact=True).wait_for()
        expect(a.get_by_role("button",name="Export",exact=True)).to_be_disabled()
        expect(a.locator("[name=result]")).to_have_count(0)
        connect(a,desk)
        b.locator(".conflict").filter(has_text="Concurrent workpapers").wait_for()
        b.locator(".conflict details").filter(has_text="warehouse").locator("summary").click()
        b.locator(".conflict details").filter(has_text="warehouse").get_by_role("button",name="Use this version").click()
        b.locator('[name=result]').fill("Counted warehouse and shop stock")
        b.locator('[name=reconciliation]').fill("Compared both location lists and kept both counts.")
        click(b,"Save draft")
        b.locator("summary").filter(has_text="Reconciliation · Partner").first.wait_for()
        click(a,"Workpapers")
        if not a.locator("[name=result]").count():
            a.get_by_role("button",name="Stock count",exact=False).first.click()
        a.locator("summary").filter(has_text="Reconciliation · Partner").first.click()
        expect(a.locator('[name=result]')).to_have_value("Counted warehouse and shop stock")
        shot(a,"reconciled")
        click(a,"Export")
        with a.expect_download() as dl:
            click(a,"Verified portable 2.0")
        dl.value.save_as(root/"Reconciled.audit")
        for cmd in [["node","validate.mjs"],["python","specifications/portable.py"]]:
            subprocess.run([*cmd,str(root/"Reconciled.audit")],check=True)
        a.keyboard.press("Escape")
        devices(a)
        click(a,"Lock this engagement on this profile")
        a.get_by_text("Engagement locked",exact=True).wait_for()
        connect(a,desk)
        events=api.post("/api/sync",data=dict(eng=eng,cursor=0,events=[])).json()["events"]
        latest=events[-1]
        assert len(events)==5 and len(latest["parents"])==2
        assert {e["payload"]["result"] for e in events if e["id"] in latest["parents"]}=={"Counted warehouse stock","Counted shop stock"}
        assert not errors, errors
        browser.close()
        print("Reservation, live revocation, replacement, reconciliation, offline lock and reconnect passed")
    finally:
        server.terminate()
        server.wait(timeout=10)

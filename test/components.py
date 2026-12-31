"""Isolated manager and assigned auditor profiles, offline work and reviewed trial handoff."""
import json, os, secrets, shutil, subprocess, uuid
from tempfile import TemporaryDirectory
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    root=Path(os.getenv("OA58_OUTPUT",tmp))
    root.mkdir(exist_ok=True)
    group,north,south=[str(uuid.uuid4()) for _ in range(3)]
    links=[dict(group=group,workspace=key,code=code,name=code.title()+" Manufacturing",period="June 2026") for code,key in [("NORTH",north),("SOUTH",south)]]
    def staff(name,role,assignments):
        return dict(name=name,role=role,engagements=[group] if role=="manager" else [],componentWorkspaces=assignments,token=secrets.token_hex(24))
    manager,alex,reviewer=staff("Partner","manager",[north,south]),staff("Alex","preparer",[north]),staff("Manager","reviewer",[north])
    server=subprocess.Popen(["node","server.mjs"],stdout=subprocess.PIPE,env=dict(os.environ,PORT="0",HOST="127.0.0.1",
        AUDIT_USERS=json.dumps([manager,alex,reviewer]),AUDIT_COMPONENTS=json.dumps(links),
        AUDIT_ORIGINS="http://127.0.0.1:4173",AUDIT_DB=":memory:",AUDIT_POSTGRES=""))
    try:
        url="http://127.0.0.1:"+server.stdout.readline().decode().split()[-1]
        def send(account,eng,events):
            r=pw.request.new_context(base_url=url,extra_http_headers={"Authorization":"Bearer "+account["token"]})
            try:
                result=r.post("/api/sync",data=dict(eng=eng,events=events,cursor=0))
                assert result.ok,result.status
                return result.json()["events"]
            finally:
                r.dispose()
        base,ledger,balance,sign=json.loads(subprocess.check_output(["node","--input-type=module","-e","""
        import {fixture} from './test/quality-fixture.ts';
        import {event} from './src/core.ts';
        const [group,child]=process.argv.slice(1);
        const {log,review}=await fixture();
        const ledger=log.find(e=>e.payload.kind==='ledger'),balance=log.find(e=>e.payload.kind==='balance');
        ledger.eng=balance.eng=child;
        console.log(JSON.stringify([event(group,{kind:"eng",name:"Parent only",period:"June 2026"},group,[],"Partner"),ledger,balance,{...review(balance),eng:child}]));
        """,group,north]))
        send(manager,group,[base])
        browser=pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
        errors=[]
        def click(p,label):
            p.get_by_role("button",name=label,exact=True).click()
        def connect(account,work):
            p=browser.new_page(viewport={"width":1400,"height":950})
            p.set_default_timeout(18000)
            p.on("pageerror",lambda err:errors.append(str(err)))
            p.goto("http://127.0.0.1:4173")
            p.locator("mark").wait_for()
            p.wait_for_function("!!navigator.serviceWorker.controller")
            click(p,"Local workspace")
            p.locator('dialog [name=url]').fill(url)
            p.locator('dialog [name=token]').fill(account["token"])
            if account==manager:
                p.locator("dialog [name=id]").fill(work)
            else:
                click(p,"Find assigned components")
                picker=p.get_by_role("combobox",name="Assigned component")
                expect(picker.locator("option")).to_have_count(2)
                expect(picker).not_to_contain_text("SOUTH")
                picker.select_option(work)
                expect(p.locator("dialog [name=id]")).to_have_value(work)
            click(p,"Connect and sync")
            p.get_by_text("Synced",exact=True).first.wait_for()
            return p
        lead=connect(manager,group)
        click(lead,"Group audit")
        lead.locator("summary").filter(has_text="Restricted component workspaces").click()
        lead.get_by_label("Instructions for NORTH").fill("Reconcile the June sales ledger and report all exceptions.")
        click(lead,"Create restricted workspace")
        lead.get_by_text("Workspace created · NORTH",exact=False).wait_for()
        if os.getenv("OA58_OUTPUT"): lead.screenshot(path=root/"setup.png")
        assistant=connect(alex,north)
        assistant.get_by_text("Component workspace · NORTH",exact=False).wait_for()
        assistant.context.set_offline(True)
        assistant.reload()
        assistant.get_by_text("Component workspace · NORTH",exact=False).wait_for()
        click(assistant,"Workpapers")
        assistant.get_by_role("button",name="Component instructions",exact=False).first.click()
        assistant.locator("[name=result]").fill("Reperformed June sales tie-out")
        if os.getenv("OA58_OUTPUT"): assistant.screenshot(path=root/"component.png")
        click(assistant,"Save draft")
        assistant.locator("button.client").click()
        expect(assistant.locator("dialog")).not_to_contain_text("Parent only")
        expect(assistant.locator("dialog")).not_to_contain_text("South Manufacturing")
        assistant.keyboard.press("Escape")
        assistant.context.set_offline(False)
        assistant.get_by_text("Synced",exact=True).first.wait_for()
        assert "Reperformed June sales tie-out" in json.dumps(send(alex,north,[]))
        click(lead,"Start group audit")
        click(lead,"Add component")
        lead.locator(".component [name=code]").fill("NORTH")
        lead.locator(".component [name=name]").fill("North Manufacturing")
        send(alex,north,[ledger])
        send(alex,north,[balance])
        click(lead,"Import reviewed trial · NORTH")
        lead.get_by_text("A single reconciled trial",exact=False).wait_for()
        send(reviewer,north,[sign])
        click(lead,"Import reviewed trial · NORTH")
        result=lead.get_by_text("Reviewed component · NORTH · June 2026",exact=False)
        expect(result).to_contain_text(balance["id"])
        expect(result).to_contain_text(sign["id"])
        expect(result).to_contain_text("2 accounts")
        if os.getenv("OA58_OUTPUT"):
            result.evaluate("el=>el.scrollIntoView({block:'center'})")
            lead.screenshot(path=root/"handoff.png")
        assert len(send(manager,group,[]))==1
        click(lead,"Save group draft")
        lead.wait_for_function("document.querySelector('.quality .riskStatus')?.textContent==='Draft'")
        with lead.expect_response(lambda r: r.url==url+"/api/sync" and r.status==200,timeout=22000):
            pass
        parent=send(manager,group,[])
        assert len(parent)==2 and parent[-1]["payload"]["components"][0]["data"]["trial"]==balance["payload"]["trial"]
        assert "Reperformed June sales tie-out" not in json.dumps(parent)
        assert not errors,errors
        browser.close()
        print("Component workspaces, isolated offline work and reviewed trial import passed.")
    finally:
        server.terminate()
        server.wait()

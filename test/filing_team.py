"""A disconnected preparer's work stays separate after server-side filing."""
import json
import os
import secrets
import shutil
import subprocess
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    work=json.loads(subprocess.check_output(["node","--input-type=module","-e","""
        import {filingFixture} from './test/filing-fixture.ts';
        console.log(JSON.stringify((await filingFixture()).base));
    """]))
    eng=work[0]["eng"]
    users={name:dict(name=name,role=role,token=secrets.token_hex(24),engagements=[eng])
           for name,role in [("Alex","preparer"),("Supervisor","reviewer"),("Quinn","reviewer"),("Pat","manager")]}
    env=dict(os.environ, AUDIT_USERS=json.dumps(list(users.values())),PORT="4194",HOST="127.0.0.1",
             AUDIT_ORIGINS="http://127.0.0.1:4173", AUDIT_DB=":memory:")
    server=subprocess.Popen(["node","server.mjs"],env=env,stdout=subprocess.PIPE)
    url="http://127.0.0.1:4194"
    def click(p,label):
        p.get_by_role("button",name=label,exact=True).click()
    def wait(p,text):
        p.get_by_text(text,exact=False).first.wait_for()
    def fill(p,**values):
        for k,v in values.items():
            p.locator(f"[name={k}]").fill(v)
    try:
        assert server.stdout.readline()
        api=pw.request.new_context(base_url=url)
        def post(name,events):
            response=api.post("/api/sync",headers={"Authorization":"Bearer "+users[name]["token"]},data=dict(eng=eng,cursor=0,events=events))
            assert response.ok,response.status
            return response.json()["events"]
        for e in work:
            k=e["payload"]["kind"]
            post("Supervisor" if k=="review" else e["by"] if k in ("checkpoint","quality") else "Alex",[e])
        pat,alex=browser.new_page(),browser.new_page()
        for page,name in [(pat,"Pat"),(alex,"Alex")]:
            page.goto("http://127.0.0.1:4173/")
            page.locator("mark").wait_for()
            click(page,"Local workspace")
            fill(page,url=url,id=eng,token=users[name]["token"])
            click(page,"Connect and sync")
            wait(page,"Synced")
        alex.context.set_offline(True)
        click(alex,"Workpapers")
        click(alex,"New workpaper")
        fill(alex,risk="Offline enquiry",result="Additional work",conclusion="Follow up")
        click(alex,"Submit for review")
        wait(alex,"Another auditor")
        click(pat,"File assembly")
        click(pat,"Record report date")
        fill(pat,reference="Training report",policy="Seven years from the report.")
        pat.locator("[name=confirm]").check()
        click(pat,"Freeze original work")
        wait(pat,"Administrative assembly")
        click(pat,"Complete assembly")
        fill(pat,date="2026-10-01",index="Checked all cross references.",custody="Archive register 12")
        for k in ("complete","preserved"):
            pat.locator(f"[name={k}]").check()
        click(pat,"Lock final file")
        wait(pat,"Final file locked")
        alex.context.set_offline(False)
        click(alex,"File assembly")
        wait(alex,"Unsubmitted offline edits")
        wait(alex,"Final file locked")
        with alex.expect_download() as file:
            click(alex,"Export offline edits")
        retained=json.loads(file.value.path().read_text())
        assert len(retained)==1 and retained[0]["payload"]["risk"]=="Offline enquiry"
        assert not alex.locator(".filing [role=alert]").count()
        current=post("Pat",[])
        assert len(current)==len(work)+2 and retained[0]["id"] not in {e["id"] for e in current}
        alex.reload()
        click(alex,"File assembly")
        wait(alex,"Unsubmitted offline edits")
        wait(alex,"Final file locked")
        print("Server lock preserved the original and kept late offline work separately recoverable.")
    finally:
        server.terminate()
        server.wait()
        browser.close()

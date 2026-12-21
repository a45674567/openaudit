"""Two firm accounts edit a shared risk offline, then merge and verify both sources."""
import json
import os
import secrets
import shutil
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    firm=secrets.token_hex(16)
    users=[dict(name=name,role="manager",engagements=[],qualityFirm=firm,qualityRole=role,
                token=secrets.token_hex(24)) for name,role in [("Jamie Lee","director"),("Alex Quinn","officer")]]
    url="http://127.0.0.1:4193"
    env=dict(os.environ,AUDIT_USERS=json.dumps(users),PORT="4193",HOST="127.0.0.1",
             AUDIT_ORIGINS="http://127.0.0.1:4173",AUDIT_DB=":memory:")
    server=subprocess.Popen(["node","server.mjs"],env=env,stdout=subprocess.PIPE)
    def click(p,label):
        p.get_by_role("button",name=label,exact=True).click()
    def fill(p,**values):
        for k,v in values.items():
            p.locator(f".firm [name={k}]").fill(v)
    def wait(p,text):
        p.locator(".firm").get_by_text(text,exact=False).first.wait_for()
    try:
        assert server.stdout.readline()
        api=pw.request.new_context(base_url=url,extra_http_headers={"authorization":"Bearer "+users[0]["token"]})
        seed=json.loads(Path("examples/firm.json").read_text())["entries"]
        def exchange(pending):
            result=api.post("/api/firm",data=dict(firm=firm,cursor=0,last=None,pending=pending))
            assert result.ok,result.status
            return result.json()["entries"]
        assert exchange(seed)==seed
        director,officer=pages=[browser.new_page(),browser.new_page()]
        for p,user in zip(pages,users):
            p.goto("http://127.0.0.1:4173/")
            p.locator("mark").wait_for()
            click(p,"Firm quality")
            click(p,"Workspace")
            fill(p,url=url,firm=firm,token=user["token"])
            click(p,"Connect to firm")
            wait(p,"Banksia Assurance")
            wait(p,"Synced")
            assert p.get_by_role("button",name="Revise",exact=True).count()==int(p==director)
            click(p,"Quality risks")
            p.context.set_offline(True)
        for p,name in zip(pages,["new process","new manual"]):
            click(p,"Revise")
            fill(p,date="2026-07-03",risk=name,change="New evidence received.")
            click(p,"Save record")
            wait(p,"1 pending")
        for p in pages:
            p.context.set_offline(False)
        for p in pages:
            wait(p,"Conflicting changes")
            wait(p,"new process")
            wait(p,"new manual")
        click(director,"Reconcile")
        fill(director,date="2026-07-04",risk="Updated process and manual",change="Both changes verified.")
        click(director,"Reconcile versions")
        wait(officer,"Updated process and manual")
        final=exchange([])
        assert len(final)==9 and set(final[-1]["parents"])=={e["id"] for e in final[-3:-1]}
        click(officer,"Workspace")
        click(officer,"Return to standalone")
        wait(officer,"Set up system")
        assert "Banksia" not in officer.locator(".firm").inner_text()
        print("Two offline firm accounts reconciled concurrent risks and kept firm and standalone data separate.")
    finally:
        server.terminate()
        server.wait()
        browser.close()

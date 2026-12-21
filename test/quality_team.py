"""Exercise manager and independent reviewer grants on two offline devices."""
import json
import os
import secrets
import shutil
import subprocess
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    partner, reviewer = browser.new_page(), browser.new_page()

    def click(page,label):
        page.get_by_role("button",name=label,exact=True).click()

    def fill(page,**fields):
        for key,value in fields.items():
            page.locator("[name="+key+"]").fill(value)

    def status(page,label):
        page.wait_for_function("label=>document.querySelector('.quality .riskStatus')?.textContent===label",arg=label)

    for page in (partner,reviewer):
        page.goto("http://127.0.0.1:4173/")
        page.locator("mark").wait_for()
        click(page,"Local workspace")
    eng = partner.locator("[name=id]").input_value()
    users = [dict(name=name,role=role,token=secrets.token_hex(24),engagements=[eng])
             for name,role in [("Pat","manager"),("Quinn","reviewer")]]
    env=dict(os.environ, AUDIT_USERS=json.dumps(users), PORT="4192", HOST="127.0.0.1",
             AUDIT_ORIGINS="http://127.0.0.1:4173", AUDIT_DB=":memory:")
    server=subprocess.Popen(["node","server.mjs"],env=env,stdout=subprocess.PIPE)
    try:
        assert server.stdout.readline()
        for page,user in zip((partner,reviewer),users):
            fill(page,url="http://127.0.0.1:4192",id=eng,token=user["token"])
            click(page,"Connect and sync")
            page.get_by_text("Synced",exact=True).wait_for()
            click(page,"Quality")
        assert not reviewer.get_by_text("Start quality plan",exact=True).count()
        def plan(label,reason=""):
            click(partner,label)
            fill(partner,date="2026-03-02",scope="Firm policy",reviewer="Quinn",appointment="Technical lead",
                 eligibility="Eligible and independent",ethics="Confirmed independence",acceptance="Continue",
                 resources="Experienced team",supervision="Attend key meetings",monitoring="Checked findings",
                 consultation="Refer to technical lead")
            if reason:
                fill(partner,change=reason)
            click(partner,"Save quality plan")
            status(partner,"Review pending")
        plan("Start quality plan")
        status(reviewer,"Review pending")
        for page in (partner,reviewer):
            page.context.set_offline(True)
        plan("Revise plan","Updated supervision schedule")
        click(reviewer,"Evaluate judgements")
        fill(reviewer,date="2026-03-02",conclusion="Discussed planning with Pat.")
        click(reviewer,"Record review")
        reviewer.locator(".qRecord").filter(has_text="In progress").wait_for()
        for page in (partner,reviewer):
            page.context.set_offline(False)
        for page in (partner,reviewer):
            status(page,"Conflict")
            assert page.locator(".qRecord").count()==3
        plan("Reconcile plans","Reviewed both versions and retained the updated schedule.")
        status(reviewer,"Review pending")
        assert reviewer.locator(".qRecord").count()==4
        print("Partner plan and independent interim review reconciled after offline edits.")
    finally:
        server.terminate()
        server.wait()
        browser.close()

"""Exercise the hardened profile with a real vault and an encrypted local server."""
import base64
import json
import os
import secrets
import shutil
import subprocess
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    page=browser.new_page(viewport={"width":1300,"height":850})
    errors=[]
    page.set_default_timeout(15000)
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.goto("http://127.0.0.1:4173")
    page.locator("mark").wait_for()

    def click(label):
        page.get_by_role("button",name=label,exact=True).click()

    def fill(**fields):
        for key,value in fields.items():
            page.locator(f"[name={key}]").fill(value)

    click("Settings")
    fill(name="Taylor")
    click("Save")
    page.locator("button.client").click()
    fill(name="Synthetic firm test",period="FY26")
    click("Create engagement")
    click("Local workspace")
    engagement=page.locator("[name=id]").input_value()
    accounts=[dict(name=name,token=secrets.token_hex(32),role="manager",engagements=[engagement])
              for name in ("Taylor","Morgan")]
    env=dict(os.environ,AUDIT_MODE="hardened",AUDIT_USERS=json.dumps(accounts),HOST="127.0.0.1",
             PORT="4195",AUDIT_POSTGRES="",AUDIT_DB=":memory:",AUDIT_ORIGINS="http://127.0.0.1:4173",
             AUDIT_DATA_KEY=base64.b64encode(secrets.token_bytes(32)).decode())
    server=subprocess.Popen(["node","server.mjs"],env=env,stdout=subprocess.PIPE)
    try:
        assert server.stdout.readline()

        def connect(i):
            fill(url="http://127.0.0.1:4195",token=accounts[i]["token"])
            click("Connect and sync")

        connect(0)
        page.get_by_text("requires an encrypted workspace",exact=False).first.wait_for()
        click("Close")
        click("Settings")
        page.locator("summary").filter(has_text="Encrypt local").click()
        phrase=secrets.token_urlsafe(24)
        fill(**{"pass":phrase,"confirm":phrase})
        click("Encrypt and lock")
        page.get_by_text("Unlock OpenAudit").wait_for()
        fill(**{"pass":phrase})
        click("Unlock")
        click("Local workspace")
        connect(1)
        page.get_by_text("requires every pending record",exact=False).first.wait_for()
        connect(0)
        page.get_by_text("Synced",exact=True).wait_for()
        click("Synced")
        page.get_by_text("Hardened server",exact=False).wait_for()
        click("Close")
        click("Completion")
        page.locator(".standards summary").click()
        page.locator(".standards").get_by_text("ASA 230",exact=False).first.wait_for()
        assert "Attention" in page.locator(".standards").inner_text()
        assert not errors,errors
        print("Vault requirement, pre-upload identity, encrypted sync and standards checks passed.")
    finally:
        server.terminate()
        server.wait()
        browser.close()

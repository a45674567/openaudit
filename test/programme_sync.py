"""Two synthetic profiles approve a tailored cash programme offline on a local firm server."""
import json
import os
import secrets
import shutil
import subprocess
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    preparer, reviewer = browser.new_page(), browser.new_page()
    errors = []
    def click(page, label):
        page.get_by_role("button", name=label, exact=True).click()
    for page in (preparer, reviewer):
        page.set_default_timeout(24000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto("http://127.0.0.1:4173")
        page.locator("mark").wait_for()
        page.wait_for_function("!!navigator.serviceWorker.controller")
        page.get_by_text("Local workspace").click()
    eng = preparer.locator('[name="id"]').input_value()
    users = [dict(name=name, role=role, token=secrets.token_hex(24), engagements=[eng])
             for name, role in [("Jordan", "preparer"), ("Mia", "reviewer")]]
    env = dict(os.environ, AUDIT_USERS=json.dumps(users), PORT="4189", HOST="127.0.0.1",
               AUDIT_ORIGINS="http://127.0.0.1:4173", AUDIT_DB=":memory:", AUDIT_POSTGRES="")
    server = subprocess.Popen(["node", "server.mjs"], env=env, stdout=subprocess.PIPE)
    try:
        assert server.stdout.readline()
        for page, user in zip((preparer, reviewer), users):
            page.locator('[name=url]').fill("http://127.0.0.1:4189")
            page.locator('[name=id]').fill(eng)
            page.locator('[name=token]').fill(user["token"])
            page.get_by_text("Connect and sync").click()
            page.get_by_text("Synced").wait_for()
            page.context.set_offline(True)
        click(preparer, "Planning")
        preparer.locator("summary").filter(has_text="Tailor audit programme").click()
        form = preparer.locator(".programme")
        form.get_by_label("Audit area").select_option("Cash")
        form.locator('[name=exposure]').select_option("Yes")
        form.get_by_label("Planned reliance on controls").check()
        form.locator('[name=reason]').fill("Sweep accounts create a transfer cut-off risk.")
        click(preparer, "Create tailored risk draft")
        preparer.get_by_text("Draft created. Complete").wait_for()
        click(preparer, "Risks")
        preparer.locator(".riskName").click()
        click(preparer, "Revise risk")
        preparer.locator('[name=controls]').fill("Test the daily bank sweep reconciliation.")
        click(preparer, "Submit risk for review")
        preparer.get_by_text("Another auditor").wait_for()
        assert preparer.locator(".startPaper").count() == 0
        click(reviewer, "Risks")
        for page in (preparer, reviewer):
            page.context.set_offline(False)
        reviewer.locator(".riskName").click()
        reviewer.locator('[name=scope]').wait_for()
        for page in (preparer, reviewer):
            page.context.set_offline(True)
        reviewer.locator('[name=scope]').fill("Reviewed the four procedures including transfer cut-off.")
        click(reviewer, "Approve revision")
        reviewer.get_by_text("Reviewed by Mia").wait_for()
        expect(reviewer.locator(".startPaper")).to_have_count(0)
        expect(preparer.locator(".startPaper")).to_have_count(0)
        for page in (preparer, reviewer):
            page.context.set_offline(False)
        preparer.get_by_text("Reviewed by Mia").wait_for()
        expect(preparer.locator(".startPaper")).to_have_count(4)
        assert not errors, errors
        print("Separate offline preparer and reviewer synced a four-step cash programme.")
    finally:
        browser.close()
        server.terminate()
        server.wait(timeout=10)

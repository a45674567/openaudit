"""Roll a live test server back and confirm the device retains pending work."""
import base64
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright


def secret():
    return base64.b64encode(secrets.token_bytes(32)).decode()


with TemporaryDirectory() as folder, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    page = browser.new_page()
    page.set_default_timeout(20000)
    page.goto("http://127.0.0.1:4173")
    page.locator("mark").wait_for()
    page.get_by_text("Local workspace").click()
    eng = page.locator("[name=id]").input_value()
    user = dict(name="Alex", token=secret(), role="manager", engagements=[eng])
    url = "http://127.0.0.1:4196"
    key = "cursor:" + url + ":" + eng
    db, archive, restored = [str(Path(folder) / name) for name in ("live.sqlite", "trial.oabackup", "test.sqlite")]
    env = dict(os.environ, AUDIT_POSTGRES="", AUDIT_DATA_KEY=secret(), HOST="127.0.0.1", PORT="4196",
               AUDIT_USERS=json.dumps([user]), AUDIT_ORIGINS="http://127.0.0.1:4173")
    backup_env = dict(env, AUDIT_BACKUP_KEY=secret())

    def start(path, *args):
        process = subprocess.Popen(["node", "server.mjs", *args], env=dict(env, AUDIT_DB=path), stdout=subprocess.PIPE)
        assert process.stdout.readline()
        return process

    server = start(db)
    try:
        page.locator("[name=url]").fill(url)
        page.locator("[name=token]").fill(user["token"])
        page.get_by_text("Connect and sync").click()
        page.get_by_text("Synced", exact=True).wait_for()
        first = page.evaluate("k => JSON.parse(localStorage.getItem(k))", key)
        assert first["last"]
        subprocess.run(["node", "backup.mjs", "create", db, "-o", archive], env=backup_env, check=True)
        page.get_by_text("Accept match").click()
        page.wait_for_function("([k, n]) => JSON.parse(localStorage.getItem(k)).cursor > n", arg=[key, first["cursor"]])
        page.context.set_offline(True)
        page.get_by_label("Decision note").fill("Preserve local work")
        page.get_by_text("Update match").click()
        page.get_by_placeholder("Preserve local work").wait_for()
    finally:
        server.terminate()
        server.wait()
    subprocess.run(["node", "backup.mjs", "restore", archive, "-o", restored], env=backup_env, check=True)
    server = start(restored, "--require-existing")
    try:
        page.context.set_offline(False)
        page.get_by_text("Check recovery", exact=True).wait_for()
        page.get_by_text("Server history differs", exact=False).first.wait_for()
        assert page.evaluate("id => !sessionStorage.getItem('sync' + id)", eng)
        page.reload()
        page.get_by_placeholder("Preserve local work").wait_for()
        response = page.request.post(url + "/api/sync", headers={"Authorization": "Bearer " + user["token"]},
                                     data=dict(eng=eng, cursor=0, events=[])).json()
        assert response["last"] == first["last"] and response["cursor"] == first["cursor"]
        print("Recovery mismatch stopped automatic sync and retained local edits after reload.")
    finally:
        server.terminate()
        server.wait()
        browser.close()

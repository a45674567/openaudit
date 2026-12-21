"""Exercise offline conflict recovery on two independent replicas with a temporary server."""
from playwright.sync_api import sync_playwright
import json, os, secrets, shutil, subprocess

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    a, b = browser.new_page(), browser.new_page()
    for page in (a, b):
        page.goto('http://127.0.0.1:4173/')
        page.locator('mark').wait_for()
        page.get_by_text('Local workspace').click()
    eng = a.locator('[name=id]').input_value()
    users = [dict(name=name, token=secrets.token_hex(24), role='preparer', engagements=[eng])
             for name in ('Alex', 'Morgan')]
    env = dict(os.environ, AUDIT_USERS=json.dumps(users), PORT='4188', HOST='127.0.0.1',
               AUDIT_ORIGINS='http://127.0.0.1:4173', AUDIT_DB=':memory:')
    server = subprocess.Popen(['node', 'server.mjs'], env=env, stdout=subprocess.PIPE)
    try:
        assert server.stdout.readline()
        for page,user in zip((a,b),users):
            page.locator('[name=url]').fill('http://127.0.0.1:4188')
            page.locator('[name=id]').fill(eng)
            page.locator('[name=token]').fill(user['token'])
            page.get_by_text('Connect and sync').click()
            page.get_by_text('Synced').wait_for(timeout=15000)
            page.context.set_offline(True)
        a.get_by_text('Accept match').click()
        b.locator('[aria-label="Decision note"]').fill('Check')
        b.get_by_text('Flag',exact=True).click()
        for page in (a,b):
            page.get_by_text('Update match').wait_for()
            page.context.set_offline(False)
        for page in (a,b):
            page.locator('.conflict').wait_for(timeout=18000)
        a.locator('[aria-label="Decision note"]').fill('Reconciled')
        a.get_by_text('Accept match').click()
        b.locator('.conflict').wait_for(state='hidden',timeout=18000)
        b.get_by_placeholder('Reconciled').wait_for()
        print('Both replicas received the conflict and its resolution.')
    finally:
        server.terminate()
        server.wait()
        browser.close()

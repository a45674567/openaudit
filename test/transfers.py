"""Interrupt a staged upload and download. Exercise offline expiry and renewal."""
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
import base64, secrets, json, os, shutil, subprocess

with TemporaryDirectory() as folder, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'))
    a, b = browser.new_page(), browser.new_page()
    for page in (a,b):
        page.set_default_timeout(15000)
        page.on('pageerror',lambda e:print(e,flush=True))
        page.goto('http://127.0.0.1:4173')
        page.locator('mark').wait_for()
    f=Path(folder)/'large.pdf'
    c=Canvas(str(f),pageCompression=0)
    c.drawString(40,780,'Total AUD $10.00')
    c.addLiteral('%'+('x'*1750000))
    c.save()
    a.get_by_text('Import',exact=True).click()
    a.locator('input[accept=".pdf"]').set_input_files(f)
    a.locator('.doc').filter(has_text='large.pdf').wait_for()
    for page in (a,b):
        page.get_by_text('Local workspace').click()
    eng=a.locator('input[name=id]').input_value()
    users=[dict(name='Preparer',role='preparer',token=secrets.token_hex(30),engagements=[eng]),
           dict(name='Reviewer',role='reviewer',token=secrets.token_hex(30),engagements=[eng])]
    env=dict(os.environ,AUDIT_USERS=json.dumps(users),AUDIT_OFFLINE_HOURS='0.0015',
             PORT='4190',HOST='127.0.0.1',AUDIT_DB=str(Path(folder)/'test.sqlite'),
             AUDIT_ORIGINS='http://127.0.0.1:4173',AUDIT_DATA_KEY=os.environ.get("AUDIT_DATA_KEY") or base64.b64encode(secrets.token_bytes(32)).decode())
    server=subprocess.Popen(['node','server.mjs'],env=env,stdout=subprocess.PIPE)
    try:
        assert server.stdout.readline()
        for page,user,action in ((a,users[0],'write'),(b,users[1],'read')):
            called=[]
            def interrupt(route):
                if route.request.method=='POST':
                    body=route.request.post_data_json
                    if body['action']==action:
                        called.append(body['part'])
                        if len(called)==2:
                            route.abort()
                            return
                route.continue_()
            page.route('**/api/transfer',interrupt)
            page.locator('[name=url]').fill('http://127.0.0.1:4190')
            page.locator('[name=id]').fill(eng)
            page.locator('[name=token]').fill(user['token'])
            page.get_by_text('Connect and sync').click()
            page.locator('dialog [role=alert]').wait_for()
            page.get_by_text('Connect and sync').click()
            page.get_by_text('Synced').wait_for()
            assert called==[0,1,1,2],(action,called)
            page.unroute('**/api/transfer')
        b.get_by_text('Documents',exact=True).first.click()
        b.locator('.doc').filter(has_text='large.pdf').wait_for()
        b.context.set_offline(True)
        b.get_by_text('Firm access expired').wait_for()
        assert not b.locator('.doc').count()
        assert b.get_by_role('button',name='Export',exact=True).is_disabled()
        b.context.set_offline(False)
        b.get_by_text('Synced').wait_for()
        b.locator('.doc').filter(has_text='large.pdf').wait_for()
        assert b.get_by_role('button',name='Import',exact=True).is_disabled()
        print('Transfer resume, expiry, renewal and reviewer access passed')
    finally:
        server.terminate()
        server.wait()
        browser.close()

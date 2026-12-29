"""Temporary encrypted firm server and independent preparer and client profiles."""
from playwright.sync_api import sync_playwright
import json, os, secrets, shutil, subprocess, base64
from reportlab.pdfgen.canvas import Canvas
from tempfile import TemporaryDirectory
from pathlib import Path

with TemporaryDirectory() as folder, sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'))
    staff=browser.new_page()
    staff.goto('http://127.0.0.1:4173/')
    staff.locator('mark').wait_for()
    staff.get_by_text('Local workspace').click()
    eng=staff.locator('[name=id]').input_value()
    users=[dict(name=role,token=secrets.token_hex(20),role=role,engagements=[eng]) for role in ('preparer','client','reviewer')]
    db=Path(folder)/'audit.sqlite'
    env=dict(os.environ, AUDIT_USERS=json.dumps(users), PORT='4189', HOST='127.0.0.1',
        AUDIT_ORIGINS='http://127.0.0.1:4173',AUDIT_DB=str(db),
        AUDIT_DATA_KEY=os.environ.get("AUDIT_DATA_KEY") or base64.b64encode(secrets.token_bytes(32)).decode())
    server=subprocess.Popen(['node','server.mjs'],env=env,stdout=subprocess.PIPE)
    try:
        assert server.stdout.readline()
        origin='http://127.0.0.1:4189'
        staff.locator('[name=url]').fill(origin)
        staff.locator('[name=token]').fill(users[0]['token'])
        staff.get_by_text('Connect and sync').click()
        staff.get_by_text('Synced').wait_for(timeout=20000)
        staff.get_by_role('button',name='Requests').click()
        staff.locator('[name=recipient]').fill('client')
        staff.locator('[name=title]').fill('Outstanding purchase invoice')
        staff.locator('[name=due]').fill('2027-06-30')
        staff.get_by_text('Create request').click()
        staff.get_by_text('Outstanding purchase invoice',exact=True).wait_for(timeout=8000)
        staff.get_by_text('Prepare reminder',exact=True).click()
        draft=staff.get_by_label('Review before sending manually')
        assert draft.is_visible() and not draft.is_editable()
        assert 'Outstanding purchase invoice' in draft.input_value()
        assert '2027-06-30' in draft.input_value()
        staff.get_by_text('Log manual reminder',exact=True).click()
        staff.get_by_text('Logged by preparer',exact=False).wait_for(timeout=8000)
        assert staff.get_by_text('Log manual reminder',exact=True).is_disabled()
        c=browser.new_page()
        c.goto(origin+'/#client')
        c.locator('[name=token]').fill(users[1]['token'])
        c.get_by_text('View requests').click()
        assert c.request.post(origin+'/api/sync',headers={'Authorization':'Bearer '+users[1]['token']},data=dict(eng=eng,cursor=0,events=[])).status==403
        path=Path(folder)/'Client.pdf'
        canvas=Canvas(str(path))
        canvas.drawString(120,400,'Total AUD $6.45')
        canvas.save()
        c.get_by_text('Outstanding purchase invoice',exact=True).wait_for(timeout=9000)
        assert c.get_by_text('Prepare reminder',exact=True).count()==0
        c.locator('[type=file]').set_input_files(path,timeout=9000)
        c.get_by_text('Submitted',exact=False).wait_for(timeout=8000)
        staff.get_by_role('button',name='Refresh').click()
        staff.get_by_text('Return submission',exact=True).click(timeout=8000)
        staff.get_by_label('Reason for resubmission').fill('Please include support')
        staff.get_by_text('Request replacement',exact=True).click()
        staff.get_by_text('Please include support',exact=False).wait_for(timeout=8000)
        c.get_by_role('button',name='Refresh').click()
        c.get_by_text('Please include support',exact=False).wait_for(timeout=8000)
        extra=Path(folder)/'Support.pdf'
        canvas=Canvas(str(extra))
        canvas.drawString(120,400,'Total AUD $8.25')
        canvas.save()
        c.locator('[type=file]').set_input_files([path,extra],timeout=9000)
        c.get_by_text('Submitted',exact=False).wait_for(timeout=8000)
        staff.get_by_role('button',name='Refresh').click()
        staff.get_by_text('Import into evidence').click(timeout=8000)
        staff.get_by_text('Received',exact=False).wait_for(timeout=8000)
        staff.get_by_role('button',name='Documents').click()
        staff.locator('.doc').filter(has_text='Client.pdf').wait_for(timeout=8000)
        staff.locator('.doc').filter(has_text='Support.pdf').wait_for(timeout=8000)
        staff.get_by_role("button",name="Confirmations").click()
        staff.get_by_text("New request",exact=True).click()
        for key,value in dict(party="Example",address="test@example.invalid",replyTo="auditor@example.invalid",
                              asOf="2026-06-30",due="2026-07-15",book="6.45",
                              selection="Accuracy",verification="Independent callback").items():
            staff.locator("[name="+key+"]").fill(value)
        staff.get_by_text("Create request",exact=True).click()
        staff.get_by_text("Record dispatch or outcome",exact=True).click()
        upload=staff.locator(".confirm input[type=file]")
        warning=staff.get_by_role("alert").filter(has_text="client portal file")
        upload.set_input_files(path)
        warning.wait_for(timeout=8000)
        staff.locator("[name=role]").select_option("Alternative")
        upload.set_input_files(path)
        staff.locator(".replyPdf canvas").wait_for(timeout=8000)
        staff.get_by_text("Close preview").click()
        staff.get_by_label("Remove evidence 1").click()
        staff.locator("[name=role]").select_option("Direct reply")
        staff.get_by_text("Link page",exact=True).click()
        warning.wait_for(timeout=8000)
        assert staff.locator(".confirm .doc").count()==0
        for path in Path(folder).glob('audit.sqlite*'):
            data=path.read_bytes()
            assert b'Outstanding purchase invoice' not in data and b'Northline' not in data
        print('Client transfer, isolation and encrypted server storage passed')
    finally:
        server.terminate()
        server.wait()
        browser.close()

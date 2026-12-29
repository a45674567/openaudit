import os,sys,tempfile,base64,subprocess,json,time,datetime
from pathlib import Path
with tempfile.TemporaryDirectory() as folder:
    root=Path(folder)
    env={**os.environ,'HOST':'127.0.0.1','PORT':'0','AUDIT_MODE':'evaluation',
        'AUDIT_DB':str(root/'db'),'AUDIT_POSTGRES':'','AUDIT_USERS':'[]',
        'AUDIT_BACKUP_KEY':base64.b64encode(os.urandom(32)).decode(),'TMPDIR':folder}
    server=subprocess.Popen(['node','server.mjs'],env=env,stdout=subprocess.PIPE)
    try: assert server.stdout.readline().startswith(b'OpenAudit server ready')
    finally:server.terminate();server.wait()
    def cmd(*args,ok=True):
        p=subprocess.run([sys.executable,'deployment/snapshot.py',root,*args],env=env,capture_output=True)
        assert (p.returncode==0)==ok, p.stderr
        assert env['AUDIT_BACKUP_KEY'].encode() not in p.stderr+p.stdout
        if ok:return json.loads(p.stdout)
    r=cmd('--create',root/'db')
    assert cmd('--status')==r
    now=datetime.datetime.now(datetime.timezone.utc).isoformat()
    cmd('--as-of','2000-01-01T00:00:00Z','-o',root/'absent',ok=False)
    assert not (root/'absent').exists()
    args=['--as-of',now,'-o',root/'restore']
    assert cmd(*args)['restore']==r['inventory']
    cmd(*args,ok=False)
    file=next(root.glob('*.oabackup'))
    with file.open('ab') as f:f.write(b'!')
    cmd('--status',ok=False)
    cmd('--as-of',now,'-o',root/'invalid',ok=False)
    assert not (root/'invalid').exists()
    print('Snapshot verification, rehearsal, time selection and tamper refusal passed')

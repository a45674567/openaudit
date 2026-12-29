"""Scheduled encrypted snapshot, restore rehearsal and local inventory."""
from pathlib import Path
import argparse, datetime, json, os, subprocess, tempfile, time
from hashlib import sha256

TOOL=Path(__file__).resolve().parents[1]/'backup.mjs'

def backup(*args):
    run=subprocess.run(['node',TOOL,*args],check=True,stdout=subprocess.PIPE,timeout=3600)
    report=json.loads(run.stdout)
    report.pop('command')
    return report

def digest(path):
    with path.open('rb') as f:
        h=sha256()
        for part in iter(lambda:f.read(1024*1024),b''):h.update(part)
        return h.hexdigest()

def snapshots(directory):
    return sorted(directory.glob('????-??-??T??????.??????Z.oabackup'))

def run(source,out,now=None):
    start=time.monotonic()
    stamp=(now or datetime.datetime.now(datetime.timezone.utc)).strftime('%Y-%m-%dT%H%M%S.%fZ')
    path=out/(stamp+'.oabackup')
    original=backup('create',source,'-o',path)
    if original!=backup('verify',path):
        raise ValueError('Verification inventory mismatch')
    with tempfile.TemporaryDirectory(dir=out) as folder:
        if original!=backup('restore',path,'-o',Path(folder)/'restored.sqlite'):
            raise ValueError('Recovery inventory mismatch')
    report={'utc':stamp,'sha256':digest(path),'elapsedSeconds':round(time.monotonic()-start,2),'inventory':original}
    with path.with_suffix('.json').open('x') as f:
        json.dump(report,f)
    return report

def checked(path):
    record=json.loads(path.with_suffix('.json').read_bytes())
    if record['utc']!=path.stem or record['sha256']!=digest(path):
        raise ValueError('Snapshot does not match local rehearsal record')
    return record

def main():
    os.umask(0o077)
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('directory',type=Path)
    g=p.add_mutually_exclusive_group(required=True)
    g.add_argument('--create',type=Path)
    g.add_argument('--status',action='store_true')
    g.add_argument('--as-of',metavar='UTC')
    p.add_argument('-o','--output',type=Path)
    p.add_argument('--version',action='version',version='OpenAudit snapshot 1')
    a=p.parse_args()
    if not a.directory.is_dir() or bool(a.as_of)!=bool(a.output):
        p.error('Use a private existing directory and specify output only for recovery')
    if a.create:
        print(json.dumps(run(a.create,a.directory)))
        return
    paths=snapshots(a.directory)
    if a.status:
        failed=not paths
        for path in paths:
            try: print(json.dumps(checked(path)))
            except (ValueError,OSError,KeyError,TypeError):
                failed=True
                print(json.dumps({'snapshot':path.name,'status':'inspect'}))
        if failed:p.exit(1,'Missing or unverified snapshots\n')
        return
    moment=datetime.datetime.fromisoformat(a.as_of.replace('Z','+00:00'))
    if moment.tzinfo is None:p.error('Use ISO time with timezone')
    cutoff=moment.astimezone(datetime.timezone.utc).strftime('%Y-%m-%dT%H%M%S.%fZ')
    eligible=[f for f in paths if f.stem<=cutoff]
    if not eligible:p.error('No earlier snapshot')
    path=eligible[-1]
    record=checked(path)
    if backup('verify',path)!=record['inventory']:p.error('Inventory mismatch')
    print(json.dumps({'snapshot':path.name,'restore':backup('restore',path,'-o',a.output)}))
if __name__=='__main__':main()

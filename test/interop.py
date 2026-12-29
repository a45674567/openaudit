"""Check Python → Node → Python compatibility and migration of a legacy file."""
from hashlib import sha256
import json
from pathlib import Path
from subprocess import run
import sys
from tempfile import TemporaryDirectory
from uuid import uuid4
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'specifications'))
from portable import read, write, example


def migrate(source, output):
    run(['node', '--input-type=module', '-e', """
    import {snapshot,restore} from './src/archive.ts';
    import {readFileSync,writeFileSync} from 'node:fs';
    const events=await restore(new File([readFileSync(process.argv[1])],"input.audit"));
    writeFileSync(process.argv[2],await snapshot(events))
    """, str(source), str(output)], check=True)


with TemporaryDirectory() as directory:
    source = Path(directory) / 'input.audit'
    output = Path(directory) / 'output.audit'
    legacy = Path(directory) / 'old.audit'
    events, blobs = example()
    doc = str(uuid4())
    data = b'%PDF-1.7\n%Synthetic round-trip fixture\n'
    blobs['evidence/originals/'+doc+'.pdf'] = data
    value = dict(supplier='Example', invoice='INV-1', cents=2530, currency='AUD',
                 name='invoice.pdf', engine='fixture', date='2026-06-30', abn='',
                 gst='2.30', data='', hash=sha256(data).hexdigest())
    events.append(dict(events[0], id=str(uuid4()), target=doc, payload=dict(kind='doc', value=value)))
    write(source, events, blobs)
    migrate(source, output)
    assert read(output) == (events, blobs)
    with ZipFile(source) as first, ZipFile(legacy, 'w') as second:
        manifest = json.loads(first.read('manifest.json'))
        manifest['version'] = '0.2'
        for path in list(manifest['files']):
            if path.endswith('.json'):
                del manifest['files'][path]
            else:
                second.writestr(path, first.read(path))
        second.writestr('manifest.json', json.dumps(manifest))
    migrate(legacy, output)
    assert read(output) == (events, blobs)
    with ZipFile(output) as current:
        assert json.loads(current.read('manifest.json'))['version'] == '1.0'
    print('Independent reader, writer, evidence and 0.2 migration passed')

    from recover import recover
    preview=Path(directory)/'preview.audit'
    write(preview,events,blobs,v2=True)
    assert read(preview)==(events,blobs)
    run(['node','validate.mjs',str(preview)],check=True)
    run(['node','--input-type=module','-e',"""
    import {snapshot,restore} from './src/archive.ts';
    import {readFileSync,writeFileSync} from 'node:fs';
    const log=await restore(new File([readFileSync(process.argv[1])],"test.audit"));
    writeFileSync(process.argv[2],await snapshot(log,true))
    """,str(preview),str(output)],check=True)
    assert read(output)==(events,blobs)
    original=preview.read_bytes()
    broken=Path(directory)/'broken.audit'
    repair=Path(directory)/'repair.audit'
    broken.write_bytes(original.replace(data,b'x'*len(data)))
    try: recover(broken,preview,'0'*64,repair)
    except ValueError:pass
    else:raise AssertionError('Wrong inventory accepted')
    assert not repair.exists()
    assert recover(broken,preview,sha256(original).hexdigest(),repair)==list(blobs)
    assert repair.read_bytes()==original and broken.read_bytes()!=original
    print('2.0 preview and exact recovery passed')

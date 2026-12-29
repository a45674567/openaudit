"""Migrate one synthetic engagement to format 2.0 only after two independent reads."""
import argparse
from hashlib import sha256
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import json
from portable import read

root = Path(__file__).resolve().parents[1]


def migrate(source, output):
    before = read(source)
    with ZipFile(source) as z:
        version = json.loads(z.read('manifest.json'))['version']
    with TemporaryDirectory(dir=output.parent) as directory:
        temp = Path(directory) / 'new.audit'
        run(['node', '--input-type=module', '-e', """
          import {restore,snapshot} from './src/archive.ts';
          import {readFileSync,writeFileSync} from 'node:fs';
          const open=async path=>restore(new File([readFileSync(path)],'migration.audit'));
          const log=await open(process.argv[1]);
          writeFileSync(process.argv[2],await snapshot(log,true),{flag:'wx'});
          await open(process.argv[2]);
        """, str(source.resolve()), str(temp.resolve())], cwd=root, check=True)
        after = read(temp)
        if before != after:
            raise ValueError('Events, revisions, extensions or attachments changed')
        data = temp.read_bytes()
        with output.open('xb') as handle:
            handle.write(data)
    return dict(version=version, events=len(before[0]), attachments=len(before[1]),
                output_sha256=sha256(data).hexdigest())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('-o','--output',type=Path,required=True)
    args = parser.parse_args()
    print(json.dumps(migrate(args.source,args.output)))

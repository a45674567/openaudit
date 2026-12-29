"""Verify a synthetic archive and publish a separate format 2.0 copy."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from portable import read, LIMIT

root = Path(__file__).resolve().parents[1]


def fingerprint(path):
    digest = sha256()
    with path.open("rb") as stream:
        while block := stream.read(1024 * 1024):
            digest.update(block)
    return digest.hexdigest()


def migrate(source, output, rust_reader=None):
    if output.exists():
        raise FileExistsError("Choose a new output path")
    if source.stat().st_size > LIMIT:
        raise ValueError("Package exceeds limit")
    original = fingerprint(source)
    before = read(source)
    with ZipFile(source) as z:
        version = json.loads(z.read("manifest.json"))["version"]
    with TemporaryDirectory(dir=output.parent) as directory:
        temp = Path(directory) / "new.audit"
        run(["node", "--input-type=module", "-e", """
          import {inspectArchive,verifyCopy} from './src/archive.ts';
          import {readFileSync,writeFileSync} from 'node:fs';
          const source=new File([readFileSync(process.argv[1])],'migration.audit');
          const {events}=await inspectArchive(source,true);
          writeFileSync(process.argv[2],await verifyCopy(events),{flag:'wx',mode:0o600});
        """, str(source.resolve()), str(temp.resolve())], cwd=root, check=True)
        after = read(temp)
        # Compare decoded records as JSON, including scalar types. Python's
        # equality alone would consider True equal to 1.
        if (before[1] != after[1] or len(before[0]) != len(after[0]) or
                any(json.dumps(a, sort_keys=True) != json.dumps(b, sort_keys=True)
                    for a, b in zip(before[0], after[0]))):
            raise ValueError("Events, revisions, extensions or attachments changed")
        with ZipFile(temp) as z:
            manifest = json.loads(z.read("manifest.json"))
            if manifest["version"] != "2.0":
                raise ValueError("Output is not format 2.0")
        readers = ["Node", "Python"]
        if rust_reader:
            result = run([str(Path(rust_reader).resolve()), str(temp)], check=True,
                         capture_output=True, text=True)
            expected = f"{len(after[0])} events, {len(manifest['files'])} members"
            if result.stdout.strip() != expected:
                raise ValueError("Independent reader counts disagree")
            readers.append("Rust")
        digest = fingerprint(temp)
        if original != fingerprint(source):
            raise ValueError("Source changed during migration")
        # Both paths are on the same volume. Link only the completed output,
        # failing if a different process created the destination meanwhile.
        os.link(temp, output)
    return dict(version=version, output_version="2.0", events=len(before[0]),
                parents=sum(len(e["parents"]) for e in before[0]),
                attachments=len(before[1]), readers=readers,
                source_sha256=original, output_sha256=digest)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("-o","--output", type=Path, required=True)
    parser.add_argument("--rust-reader", type=Path, help="also verify with the trusted local openaudit-reader executable")
    parser.add_argument("--version", action="version", version="openaudit-migrate 2.0")
    args = parser.parse_args()
    print(json.dumps(migrate(args.source, args.output, args.rust_reader)))

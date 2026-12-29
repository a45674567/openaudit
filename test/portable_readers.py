"""Rebuild all package hashes after each deliberate logical error."""
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from uuid import uuid4
from zipfile import ZipFile
import json
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "specifications"))
from portable import encode, example, index, inventory, read

reader = sys.argv[1]
events, blobs = example()
root = events[0]
document, ledger = str(uuid4()), str(uuid4())
pdf_path = f"evidence/originals/{document}.pdf"
ledger_path = f"financials/{ledger}.parquet"
blobs[pdf_path] = b"%PDF-1.7\nSynthetic structural fixture\n"
blobs[ledger_path] = b"PAR1Synthetic structural fixturePAR1"


def digest(raw):
    return sha256(raw).hexdigest()


def add(target, payload, parents=None, event_id=None):
    event = dict(root, id=event_id or str(uuid4()), target=target, payload=payload, parents=parents or [])
    events.append(event)
    return event["id"]


add(document, dict(kind="doc", value=dict(supplier="Example", invoice="1", cents=500,
    currency="AUD", name="sample.pdf", engine="fixture", date="2026-06-30",
    abn="", gst="", data="", hash=digest(blobs[pdf_path]))))
add(str(uuid4()), dict(kind="ledger", source="sample", sourceHash="a"*64,
    hash=digest(blobs[ledger_path]), data="", accepted=0, rejected=0, flagged=0,
    imbalances=0, debit="0", credit="0", engine="fixture"), event_id=ledger)
target = str(uuid4())
paper = dict(kind="paper", title="Inventory", owner="", risk="", assertion="",
    procedure="Inspect", standard="", assessment="Moderate", result="", conclusion="",
    evidence=[], adjustment=0, corrected=False, ready=False)
first = add(target, paper)
second = add(target, dict(paper, result="Checked"), [first])
other = add(str(uuid4()), paper)


def package(path, log, files):
    data = {k:encode(v) for k, v in index(log).items()}
    data.update(files)
    data["audit-trail.jsonl"] = b"\n".join(map(encode, log))
    hashes = {k:digest(v) for k, v in data.items()}
    inv = "integrity/inventory.txt"
    data[inv] = inventory(log, hashes)
    hashes[inv] = digest(data[inv])
    data["manifest.json"] = encode(dict(version="2.0", engagement=root["eng"], files=hashes))
    with ZipFile(path, "x") as archive:
        for k, v in data.items():
            archive.writestr(k, v)


def check(path, good):
    try:
        read(path)
        valid = True
    except ValueError:
        valid = False
    assert valid == good, ("Python", path.name)
    for command in (["node","validate.mjs"], [reader]):
        proc = run([*command, str(path)], capture_output=True)
        assert (proc.returncode == 0) == good, (command, path.name, proc.stderr[:200])
        assert proc.returncode >= 0 and b"panicked" not in proc.stderr


with TemporaryDirectory() as tmp:
    cases = {
        "valid": lambda log, files: None,
        "cycle": lambda log, files: log[-3].update(parents=[second]),
        "other-target": lambda log, files: log[-2].update(parents=[other]),
        "missing-parent": lambda log, files: log[-2].update(parents=[str(uuid4())]),
        "duplicate-parent": lambda log, files: log[-2].update(parents=[first,first]),
        "duplicate-id": lambda log, files: log[-1].update(id=second),
        "missing-pdf": lambda log, files: files.pop(pdf_path),
        "substituted-pdf": lambda log, files: files.update({pdf_path:b"%PDF-Replacement"}),
        "substituted-ledger": lambda log, files: files.update({ledger_path:b"PAR1changedPAR1"}),
        "inline-data": lambda log, files: log[-4]["payload"].update(data="AQ=="),
        "orphan": lambda log, files: files.update({"financials/"+str(uuid4())+".parquet":b"orphan"}),
        "bad-index": lambda log, files: files.update({"workpapers/index.json":b"[]"}),
    }
    for name, change in cases.items():
        path = Path(tmp)/(name+".audit")
        log, files = deepcopy(events), dict(blobs)
        change(log, files)
        package(path,log,files)
        check(path, name == "valid")
    print("Node, Python and Rust agree on", len(cases), "structural fixtures")

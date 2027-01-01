from tempfile import TemporaryDirectory
from pathlib import Path
from hashlib import sha256
import json
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "deployment"))
from readiness import assess, GATES

with TemporaryDirectory() as folder:
    root = Path(folder)
    build = 'a'*40
    assert len(assess(root, build)['outstanding']) == len(GATES)
    report = root / 'synthetic.txt'
    report.write_bytes(b'synthetic example only')
    ref = dict(file=report.name, sha256=sha256(report.read_bytes()).hexdigest())
    data = dict(commit=build, date='2025-01-01', reviewer='Examiner',
                independent=True, decision='accepted', report=ref, findings=[])
    for gate in GATES[:-1]:
        (root/(gate+'.json')).write_text(json.dumps(data))
    packet = assess(root, build)
    assert list(packet["outstanding"]) == ["authorisation"]
    data["reviews"] = packet["accepted_records"]
    authorisation = root / "authorisation.json"
    authorisation.write_text(json.dumps(data))
    assert not assess(root, build)["packet_complete"]
    data["reviewer"] = "Director"
    authorisation.write_text(json.dumps(data))
    packet = assess(root, build)
    assert packet["packet_complete"] and not packet["client_data_enabled"]
    assert not assess(root, "b"*40)["packet_complete"]
    data["findings"] = [dict(remediation="Fixed", retest="pending", proof=ref)]
    (root/"numerical.json").write_text(json.dumps(data))
    assert set(assess(root, build)["outstanding"]) == {"numerical","authorisation"}
    report.write_bytes(b'changed')
    assert len(assess(root, build)["outstanding"]) == len(GATES)
print("Missing, stale, unremediated and changed review packets blocked")

with TemporaryDirectory() as folder:
    from readiness import prepare
    root = Path(folder) / "assessment"
    prepare(root, build)
    assert len(assess(root, build)['outstanding']) == len(GATES)
    for gate in GATES:
        text = (root / (gate + ".json")).read_text()
        assert json.loads(text)["decision"] == "pending"
    try:
        prepare(root, build)
    except FileExistsError:
        pass
    else:
        raise AssertionError("Refuse to reuse an assessment directory")
    (root/"synthetic.txt").write_bytes(b"synthetic example only")
    record = dict(commit=build, reviewer="Examiner", date="2025-01-01",
                  independent=True, decision="accepted", report=ref, findings=[])
    for gate in GATES[:-1]:
        (root/(gate+'.json')).write_text(json.dumps(record))
    auth = dict(record, reviewer="Director", date="2024-01-01",
                reviews=assess(root, build)["accepted_records"])
    (root/"authorisation.json").write_text(json.dumps(auth))
    assert "predates" in assess(root, build)["outstanding"]["authorisation"]
    for path in (str((root/"synthetic.txt").resolve()), "../assessment/synthetic.txt"):
        record["report"] = dict(ref, file=path)
        (root/"numerical.json").write_text(json.dumps(record))
        assert "numerical" in assess(root, build)["outstanding"]
    (root/"numerical.json").write_text('{"decision":"pending",'+json.dumps(data)[1:])
    assert "Duplicate" in assess(root, build)["outstanding"]["numerical"]
print("New assessment templates remain pending, preserve prior records and enforce review order")

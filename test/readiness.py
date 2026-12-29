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

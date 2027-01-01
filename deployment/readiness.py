"""Check a local production decision packet. This cannot enable client work."""
import argparse
from datetime import date
from hashlib import sha256
import json
from pathlib import Path

GATES = ("numerical", "professional", "security", "privacy", "accessibility",
         "recovery", "desktop", "office", "interoperability", "authorisation")


def check_commit(commit):
    if len(commit) != 40 or any(c not in '0123456789abcdef' for c in commit):
        raise ValueError("Expected a full lowercase Git commit ID")


def prepare(directory, commit):
    """Create an empty packet for independent reviewers without issuing a decision."""
    check_commit(commit)
    directory.mkdir(mode=0o700)
    for gate in GATES:
        data = dict(commit=commit, reviewer="", date="", independent=False,
                    decision="pending", report=dict(file=gate+".pdf", sha256=""), findings=[])
        if gate == "authorisation":
            data["reviews"] = {}
        with (directory/(gate+".json")).open("x", encoding="utf-8") as handle:
            print(json.dumps(data, indent=2), file=handle)


def unique_fields(items):
    fields = {}
    for key, value in items:
        if key in fields:
            raise ValueError("Duplicate review field")
        fields[key] = value
    return fields


def assess(directory, commit):
    check_commit(commit)
    root = directory.resolve(strict=True)
    latest = date.min
    issues = {}
    reviewers = set()
    outcomes = {}

    def require(condition, message):
        if not condition:
            raise ValueError(message)

    def evidence(ref):
        relative = Path(ref["file"])
        require(not relative.anchor and ".." not in relative.parts, "Expected a relative path inside the packet")
        path = (root / relative).resolve(strict=True)
        require(path.is_relative_to(root) and path.is_file(), "Expected a local evidence file")
        digest = sha256()
        with path.open('rb') as stream:
            for block in iter(lambda: stream.read(65536), b''):
                digest.update(block)
        require(path.stat().st_size and digest.hexdigest() == ref['sha256'], "Empty or changed evidence")
        return digest.hexdigest()

    for gate in GATES:
        path = root / (gate + '.json')
        try:
            require(path.is_file() and not path.is_symlink(), "Missing record")
            raw = path.read_bytes()
            data = json.loads(raw, object_pairs_hook=unique_fields)
            require(data['commit'] == commit, "Different build")
            reviewed = date.fromisoformat(data["date"])
            require(reviewed <= date.today(), "Future review")
            reviewer = data['reviewer'].strip().casefold()
            require(reviewer and data['independent'] is True, "Independent review required")
            require(data['decision'] == 'accepted', "Review remains open")
            require(isinstance(data['findings'], list), "List all findings")
            for item in data['findings']:
                require(item['remediation'].strip() and item['retest'] == 'passed', "Unresolved finding")
                evidence(item['proof'])
            if gate == "authorisation":
                require(reviewed >= latest, "Authorisation predates an assessment")
                require(reviewer not in reviewers, "Separate authoriser required")
                require(not issues and data['reviews'] == outcomes, "Bind all accepted review records")
            evidence(data['report'])
            reviewers.add(reviewer)
            latest = max(latest, reviewed)
            outcomes[gate] = sha256(raw).hexdigest()
        except (KeyError, TypeError, AttributeError, ValueError, OSError, RecursionError) as ex:
            issues[gate] = str(ex)
    return dict(commit=commit, accepted_records=outcomes, outstanding=issues,
                packet_complete=not issues, client_data_enabled=False)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--commit", required=True)
    parser.add_argument("-o", "--output", type=Path)
    parser.add_argument("--version", action="version", version="openaudit-readiness 0.105.0")
    parser.add_argument("--prepare", action="store_true", help="Create a new directory of pending reviews")
    args = parser.parse_args()
    if args.prepare:
        if args.output:
            parser.error("Use --output only when checking an existing directory")
        try:
            prepare(args.directory, args.commit)
        except (OSError, ValueError) as error:
            parser.error(str(error))
        print(f"Created {len(GATES)} pending records. Client work remains disabled.")
        raise SystemExit(0)
    report = assess(args.directory, args.commit)
    result = json.dumps(report, indent=2)
    if args.output:
        with args.output.open("x") as handle:
            print(result, file=handle)
    else:
        print(result)
    raise SystemExit(0 if report["packet_complete"] else 1)

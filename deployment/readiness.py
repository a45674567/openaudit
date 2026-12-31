"""Check a local production decision packet. This cannot enable client work."""
import argparse
from datetime import date
from hashlib import sha256
import json
from pathlib import Path

GATES = ("numerical", "professional", "security", "privacy", "accessibility",
         "recovery", "desktop", "office", "interoperability", "authorisation")


def assess(directory, commit):
    if len(commit) != 40 or any(c not in '0123456789abcdef' for c in commit):
        raise ValueError("Expected a full lowercase Git commit ID")
    root = directory.resolve(strict=True)
    issues = {}
    reviewers = set()
    outcomes = {}

    def require(condition, message):
        if not condition:
            raise ValueError(message)

    def evidence(ref):
        path = (root / ref['file']).resolve(strict=True)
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
            data = json.loads(path.read_bytes())
            require(data['commit'] == commit, "Different build")
            require(date.fromisoformat(data['date']) <= date.today(), "Future review")
            reviewer = data['reviewer'].strip().casefold()
            require(reviewer and data['independent'] is True, "Independent review required")
            require(data['decision'] == 'accepted', "Review remains open")
            require(isinstance(data['findings'], list), "List all findings")
            for item in data['findings']:
                require(item['remediation'].strip() and item['retest'] == 'passed', "Unresolved finding")
                evidence(item['proof'])
            if gate == "authorisation":
                require(reviewer not in reviewers, "Separate authoriser required")
                require(not issues and data['reviews'] == outcomes, "Bind all accepted review records")
            evidence(data['report'])
            reviewers.add(reviewer)
            outcomes[gate] = sha256(path.read_bytes()).hexdigest()
        except (KeyError, TypeError, AttributeError, ValueError, OSError) as ex:
            issues[gate] = str(ex)
    return dict(commit=commit, accepted_records=outcomes, outstanding=issues,
                packet_complete=not issues, client_data_enabled=False)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--commit", required=True)
    parser.add_argument("-o", "--output", type=Path)
    parser.add_argument("--version", action="version", version="openaudit-readiness 0.59.0")
    args = parser.parse_args()
    report = assess(args.directory, args.commit)
    result = json.dumps(report, indent=2)
    if args.output:
        with args.output.open("x") as handle:
            print(result, file=handle)
    else:
        print(result)
    raise SystemExit(0 if report["packet_complete"] else 1)

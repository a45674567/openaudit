"""Check repository-local links and section references without network access."""
from functools import lru_cache
from pathlib import Path
import re
import subprocess
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
LINK = re.compile(r'\]\(([^)]+)\)|(?:href|src)="([^"]+)"')


@lru_cache
def headings(path):
    text = path.read_text(encoding="utf-8")
    # GitHub retains repeated spaces around punctuation as separate hyphens.
    return {re.sub(r"[^\w -]", "", title.lower()).replace(" ", "-")
            for title in re.findall(r"^#+ (.+)$", text, re.M)}


def verify():
    names = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0")
    tracked = {ROOT / name for name in names if name}
    folders = {p.parent for p in tracked}
    errors = []
    count = 0
    for page in sorted(p for p in tracked if p.suffix == ".md"):
        inside = False
        for line_no, line in enumerate(page.read_text(encoding="utf-8").splitlines(), 1):
            if line.lstrip().startswith("```"):
                inside = not inside
                continue
            if inside:
                continue
            for match in LINK.finditer(line):
                ref = match[1] or match[2]
                url = urlsplit(ref)
                if url.scheme or url.netloc:
                    continue
                target = (page.parent / unquote(url.path)).resolve() if url.path else page
                exists = target in tracked or target in folders
                if not exists or (url.fragment and target.suffix == ".md"
                                  and unquote(url.fragment) not in headings(target)):
                    errors.append(f"{page.relative_to(ROOT)}:{line_no} {ref}")
                count += 1
    if errors:
        raise SystemExit("Unresolved documentation links\n" + "\n".join(errors))
    print(f"Checked {count} local documentation links.")


if __name__ == "__main__":
    verify()

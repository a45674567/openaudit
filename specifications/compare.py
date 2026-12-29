"""Compare synthetic .audit fixtures and kit contents with three offline readers."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_STORED, ZIP_DEFLATED
from migrate import migrate
from portable import LIMIT


def fixtures(sources):
    for source in sources:
        if source.suffix.lower() == ".audit":
            yield source.name, source
        elif source.suffix.lower() == ".zip":
            with ZipFile(source) as kit:
                for entry in kit.infolist():
                    if not entry.filename.endswith(".audit"):
                        continue
                    if entry.file_size > LIMIT or entry.compress_type not in (ZIP_STORED, ZIP_DEFLATED):
                        raise ValueError("Unsupported kit member")
                    with TemporaryDirectory() as tmp:
                        path = Path(tmp) / "original.audit"
                        path.write_bytes(kit.read(entry))
                        yield source.name + "/" + entry.filename, path
        else:
            raise ValueError("Expected a synthetic .audit file or kit ZIP")


def compare(sources, reader):
    rows = []
    for name, path in fixtures(sources):
        with TemporaryDirectory() as tmp:
            result = migrate(path, Path(tmp) / "verified.audit", reader)
            rows.append(dict(source=name, **result))
    if not rows:
        raise ValueError("No audit fixtures found")
    return dict(synthetic_only=True, files=len(rows), results=rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", type=Path, nargs="+")
    parser.add_argument("--rust-reader", type=Path, required=True, help="trusted local openaudit-reader executable")
    parser.add_argument("--version", action="version", version="openaudit-compare 2.0")
    options = parser.parse_args()
    print(json.dumps(compare(options.sources, options.rust_reader),indent=2))

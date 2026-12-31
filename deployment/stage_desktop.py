"""Collect trusted main-branch desktop builds into an existing empty release draft."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo


PLATFORMS = {
    "OpenAudit-Linux-X64": ("*.deb", "Linux-amd64.deb"),
    "OpenAudit-Windows-X64": ("*_x64-setup.exe", "Windows-x64-setup.exe"),
    "OpenAudit-macOS-ARM64": ("OpenAudit-macOS.zip", "macOS-arm64.zip"),
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def collect(artifacts, sha, version, downloads, output):
    prefix = f"OpenAudit-{version}-"
    docs = output / (prefix + "notices.zip")
    files = [docs]
    shared = {}
    with ZipFile(docs, "x") as notices:
        for name, (pattern, suffix) in PLATFORMS.items():
            meta, = [a for a in artifacts if a["name"] == name]
            require(meta["workflow_run"]["head_sha"] == sha, "Wrong build commit")
            archive = downloads(meta)
            require("sha256:" + digest(archive) == meta["digest"], "Build digest mismatch")
            with ZipFile(archive) as z:
                member, = [v for v in z.namelist() if Path(v).match(pattern)]
                out = output / (prefix + suffix)
                out.write_bytes(z.read(member))
                files.append(out)
                if name == "OpenAudit-Linux-X64":
                    addin = output / (prefix + "Excel.zip")
                    addin.write_bytes(z.read("Excel.zip"))
                    with ZipFile(addin) as package:
                        require("OpenAudit.xlam" in package.namelist() and package.testzip() is None,
                                "Invalid Excel distribution")
                    files.append(addin)
                documents = ["LICENSE", "README.md", "ROADMAP.md"]
                if "docs/README.md" in z.namelist():
                    # Require the same guides and screenshots as the checked-out commit.
                    for pattern in ("docs/*.md", "docs/images/*.png", "examples/*.csv", "examples/*.json"):
                        documents.extend(p.as_posix() for p in sorted(Path(".").glob(pattern)))
                    documents.extend(["src-tauri/icons/128x128.png", "deployment/HARDENING.md",
                                      "deployment/README.md", "deployment/readiness.py",
                                      "analytics/ALLOCATIONS.md", "excel/README.md", "specifications/README.md"])
                if "STANDARDS.md" in z.namelist():
                    documents.extend(["STANDARDS.md", "deployment/HARDENING.md", "deployment/README.md"])
                if "deployment/RECOVERY.md" in z.namelist():
                    documents.extend(["deployment/RECOVERY.md", "deployment/SIGNING.md"])
                if "MILESTONES.md" in z.namelist():
                    documents.extend(["MILESTONES.md", "ENGINEERING.md"])
                if "PILOT.md" in z.namelist():
                    documents.extend(["PILOT.md","EVIDENCE.md"])
                if "WORKFLOWS.md" in z.namelist():
                    documents.extend(["PRACTICE.md","WORKFLOWS.md","ANALYTICS.md","TRAINING.md",
                                      "examples/purchases.csv","examples/components.csv","examples/purchases.json",
                                      "examples/specialist.csv","deployment/readiness.py"])
                for doc in documents:
                    data = z.read(doc)
                    if not doc.endswith(".png"):
                        data = data.replace(b"\r\n", b"\n")
                    if doc not in shared:
                        shared[doc] = data
                        notices.writestr(ZipInfo(doc), data)
                    require(shared[doc] == data, "Inconsistent documentation")
                for doc in ["third-party.txt", "npm.cdx.json"]:
                    notices.writestr(ZipInfo(name + "/" + doc), z.read(doc))
    checksums = output / "SHA256SUMS.txt"
    checksums.write_text("".join(f"{digest(p)}  {p.name}\n" for p in sorted(files)))
    return files + [checksums]


def sign(files, repo):
    """Sign the exact bytes being distributed. Do not execute build artifacts."""
    identity = f"https://github.com/{repo}/.github/workflows/stage-desktop.yml@refs/heads/main"
    bundles = []
    env = {k: v for k, v in os.environ.items() if k != "GH_TOKEN"}
    for path in files:
        bundle = path.with_name(path.name + ".sigstore.json")
        subprocess.run(["cosign", "sign-blob", "--yes", "--bundle", bundle, path], check=True, env=env)
        subprocess.run(["cosign", "verify-blob", "--bundle", bundle,
                        "--certificate-identity", identity,
                        "--certificate-oidc-issuer", "https://token.actions.githubusercontent.com",
                        path], check=True, env=env)
        bundles.append(bundle)
    return bundles


def stage():
    build, draft = os.environ["BUILD_ID"], os.environ["DRAFT_ID"]
    require(build.isdecimal() and draft.isdecimal(), "Expected numeric IDs")
    repo = os.environ["GITHUB_REPOSITORY"]

    def api(path):
        return subprocess.check_output(["gh", "api", f"repos/{repo}/{path}"])

    run = json.loads(api(f"actions/runs/{build}"))
    release = json.loads(api(f"releases/{draft}"))
    sha = run["head_sha"]
    require(os.environ["GITHUB_SHA"] == sha, "Signing workflow must use the built commit")
    require(run["conclusion"] == "success" and run["path"] == ".github/workflows/build.yml"
            and run["event"] in ("push", "workflow_dispatch") and run["head_branch"] == "main"
            and run["head_repository"]["full_name"] == repo, "Expected a successful main build")
    require(release["draft"] and not release["assets"] and release["target_commitish"] == sha,
            "Expected an empty draft targeting the exact build commit")
    version = json.loads(api(f"contents/package.json?ref={sha}"))
    number = json.loads(base64.b64decode(version["content"]))["version"]
    require(re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", number)
            and release["tag_name"] == "v" + number, "Version mismatch")
    artifacts = json.loads(api(f"actions/runs/{build}/artifacts"))["artifacts"]
    with TemporaryDirectory() as folder:
        root = Path(folder)

        def download(meta):
            path = root / (meta["name"] + ".zip")
            path.write_bytes(api(f"actions/artifacts/{meta['id']}/zip"))
            return path

        files = collect(artifacts, sha, number, download, root)
        files.extend(sign(files, repo))
        subprocess.run(["gh", "release", "upload", release["tag_name"], *files, "--repo", repo], check=True)
        result = json.loads(api(f"releases/{draft}"))
        require(result["draft"] and {a["name"]: a["digest"] for a in result["assets"]} ==
                {p.name: "sha256:" + digest(p) for p in files}, "Verify draft assets before publication")
        print((root / "SHA256SUMS.txt").read_text())


if __name__ == "__main__":
    stage()

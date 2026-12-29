"""Verify a synthetic 1.x file offline without importing a second engagement."""
from hashlib import sha256
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect

sys.path.insert(0, str(Path("specifications").resolve()))
from portable import read

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    dest = Path(os.getenv("OA46_OUTPUT", tmp))
    dest.mkdir(exist_ok=True)
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    page = browser.new_page(viewport={"width":1280,"height":920})
    page.set_default_timeout(25000)
    errors = []
    page.on("pageerror", lambda e:errors.append(str(e)))

    def click(label):
        page.get_by_role("button", name=label, exact=True).click()

    def save(label, name):
        with page.expect_download() as download:
            click(label)
        path = dest / name
        download.value.save_as(path)
        return path

    page.goto("http://127.0.0.1:4173/")
    page.locator("mark").wait_for()
    page.wait_for_function("!!navigator.serviceWorker.controller")
    page.context.set_offline(True)
    click("Export")
    source = save("Portable audit file", "Original.audit")
    original = source.read_bytes()
    log, files = read(source)
    assert files
    click("Import")
    click("Check portable file")
    upload = page.get_by_label("Choose an unencrypted .audit file")
    upload.set_input_files(source)
    dialog = page.get_by_role("dialog")
    assert upload.input_value().endswith("Original.audit")
    dialog.get_by_text("Verified 2.0 copy", exact=True).wait_for()
    assert dialog.locator("dd").all_text_contents()[1:] == [
        str(len(log)), str(sum(len(e["parents"]) for e in log)), str(len(files))]
    if os.getenv("OA46_OUTPUT"):
        dialog.screenshot(path=dest / "Inspector.png")
    dialog.locator("summary").click()
    copy = save("Save 2.0 copy", "Verified.audit")
    for raw in [original, copy.read_bytes()]:
        assert sha256(raw).hexdigest() in dialog.inner_text()
    assert source.read_bytes() == original and read(copy) == (log,files)
    with ZipFile(copy) as package:
        assert package.read("integrity/inventory.txt").startswith(b"OpenAudit 2.0\n")
    subprocess.run(["node","validate.mjs",str(copy)], check=True)
    # A failed second inspection must remove any previous download button.
    upload.set_input_files({"name":"incomplete.audit", "mimeType":"application/zip", "buffer":original[:-12]})
    expect(dialog.get_by_role("alert")).to_contain_text("File check failed")
    expect(dialog.get_by_role("button",name="Save 2.0 copy")).to_have_count(0)
    page.keyboard.press("Escape")
    click("Export")
    new = save("Verified portable 2.0", "Direct.audit")
    assert read(new) == (log,files)
    assert not errors, errors
    browser.close()
    print("Offline inspection, invalid-file reset and 2.0 export passed")

"""Prior-year review runs offline with two synthetic reporting profiles."""
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect
import hashlib, json, os, shutil, subprocess

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(os.getenv("OA_COMPARATIVE_OUTPUT", tmp))
    subprocess.run(["node", "test/continuity.test.ts"], check=True,
                   env=dict(os.environ, OA_COMPARATIVE_OUTPUT=str(root)))
    for name in ["Previous.audit", "Current.audit"]:
        for cmd in [["node", "validate.mjs"], ["python", "specifications/portable.py"]]:
            subprocess.run([*cmd, str(root/name)], check=True)
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    p = browser.new_page(viewport={"width":1400,"height":950})
    errors = []
    p.on("pageerror", lambda err: errors.append(str(err)))
    p.set_default_timeout(15000)
    def click(label):
        p.get_by_role("button", name=label, exact=True).click()
    p.goto("http://127.0.0.1:4173")
    p.locator("mark").wait_for()
    p.wait_for_function("!!navigator.serviceWorker.controller")
    p.context.set_offline(True)
    click("Import")
    p.locator('dialog input[accept=".audit"]').set_input_files(root/"Current.audit")
    p.locator("dialog").wait_for(state="hidden")
    p.reload()
    click("Reporting")
    for name in ["Financial statement preparation","Check prior-year comparatives"]:
        p.locator("summary").filter(has_text=name).first.click()
    field=p.get_by_label("Prior-year snapshot")
    field.set_input_files(root/"Previous.audit")
    click("Compare prior year")
    box=p.get_by_role("region",name="Comparative results")
    expect(box).to_contain_text("22 lines checked · 11 exceptions · Entity name only")
    expect(box).to_contain_text("No rollover link")
    expect(box.locator("tbody tr")).to_have_count(11)
    box.get_by_label("Show results").select_option("Account")
    expect(box.locator("tbody tr")).to_have_count(2)
    box.get_by_label("Search comparatives").fill("Equity")
    expect(box.locator("tbody tr")).to_have_count(1)
    expect(box.locator("tbody td").last).to_have_text("-0.01")
    box.locator("summary").first.click()
    expect(box).to_contain_text("Equity")
    box.get_by_label("Search comparatives").fill("")
    box.evaluate("el=>el.scrollIntoView({block:'center'})")
    if os.getenv("OA_COMPARATIVE_OUTPUT"):
        p.screenshot(path=root/"comparatives.png",animations="disabled")
    click("Hide sidebar")
    p.set_viewport_size({"width":410,"height":850})
    assert box.evaluate("e=>e.scrollWidth<=e.clientWidth+1 && e.getBoundingClientRect().right<=innerWidth+1")
    with p.expect_download() as download:
        click("Download all comparatives")
    download.value.save_as(root/"Comparatives.json")
    data=json.loads((root/"Comparatives.json").read_text())
    assert len(data["rows"])==22 and data["exceptions"]==11
    assert data["fileHash"]==hashlib.sha256((root/"Previous.audit").read_bytes()).hexdigest()
    assert data["prior"]["report"]!=data["current"]["report"]
    assert data["prior"]["period"]=="2025-06-30"
    field.set_input_files(root/"Current.audit")
    expect(box).to_have_count(0)
    click("Compare prior year")
    p.get_by_text("Choose a different engagement for the preceding year.").wait_for()
    expect(box).to_have_count(0)
    assert not errors,errors
    browser.close()
    print("Prior-year comparison, signed balances, filtering, download and invalidation passed offline")

"""Offline visual review. Pass an output directory, then optionally the baseline directory."""
import json
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright

output = Path(sys.argv[1])
output.mkdir(parents=True, exist_ok=True)
inventory = {}
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 1360, "height": 880}, reduced_motion="reduce")
    page.set_default_timeout(12000)
    page.goto("http://127.0.0.1:4173/")
    page.locator("mark").wait_for()
    page.wait_for_function("!!navigator.serviceWorker.controller")
    page.context.set_offline(True)
    page.evaluate("document.fonts.ready")
    def capture(label):
        page.screenshot(path=output/(label+".png"), animations="disabled")
        inventory[label] = page.locator("button,input,textarea,select,a,h1,h2,h3").evaluate_all(
            "els=>els.map(e=>[e.tagName,e.getAttribute('aria-label')||e.innerText,e.disabled])")
    capture("evidence")
    for name in ["Completion", "Risks", "Sampling"]:
        control = page.get_by_role("button", name=name, exact=True)
        control.focus()
        page.keyboard.press("Enter")
        page.locator('aside button[aria-current=true]',has_text=name).wait_for()
        capture(name.lower())
    page.emulate_media(color_scheme="dark")
    capture("dark")
    page.emulate_media(forced_colors="active")
    page.keyboard.press("Tab")
    assert page.evaluate("document.activeElement.matches(':focus-visible')")
    capture("contrast")
    page.emulate_media(color_scheme="light",forced_colors="none")
    page.set_viewport_size({"width": 760, "height": 800})
    capture("narrow")
    browser.close()
(output/"controls.json").write_text(json.dumps(inventory, indent=2))
if len(sys.argv)>2:
    baseline = json.loads((Path(sys.argv[2])/"controls.json").read_text())
    for key, value in inventory.items():
        assert value == baseline[key], key

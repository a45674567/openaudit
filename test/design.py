"""Offline visual review. Pass an output directory, then optionally the baseline directory."""
import json
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright, expect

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
    def button(name):
        return page.get_by_role("button",name=name,exact=True)

    # Changing the preview is independent of accepting a transaction.
    expect(page.locator(".pageMini canvas")).to_have_count(5, timeout=24000)
    assert page.locator(".listing").evaluate("e=>e.scrollWidth<=e.clientWidth")
    expect(page.locator("html")).to_have_attribute("data-appearance","dark")
    def neutral_controls():
        for selector, prop in [(".workspaceNav [aria-current=true]","backgroundColor"),
                               (".score strong","color"),(".decisionArea .primary","backgroundColor"),
                               (".line[aria-current=true]","backgroundColor")]:
            rgb = page.locator(selector).evaluate("(e,prop)=>getComputedStyle(e)[prop]",prop)
            assert rgb.startswith("rgb(") and len(set(rgb[4:-1].split(", ")))==1, (selector,rgb)
    neutral_controls()
    capture("evidence")
    tabs = page.get_by_role("tablist",name="Audit workflow")
    def tab(name):
        return tabs.get_by_role("tab",name=name,exact=True)
    expect(tabs.get_by_role("tab")).to_have_count(6)
    expect(tab("Evidence")).to_have_attribute("aria-selected","true")
    button("Transaction list").press("Space")
    expect(page.locator(".listing")).to_be_hidden()
    expect(page.locator(".paper canvas")).to_be_visible()
    page.keyboard.press("Control+f")
    expect(page.get_by_label("Search transactions",exact=True)).to_be_focused()
    expect(page.locator(".matchFields .agrees")).to_have_count(4)
    button("Next suggestion").press("Enter")
    expect(button("Preview INV-1045.pdf")).to_have_attribute("aria-pressed","true")
    expect(page.locator(".matchFields")).to_contain_text("Atlas Office")
    expect(page.locator(".score")).to_have_attribute("data-caution","true")
    expect(page.locator(".line[aria-current=true]")).to_contain_text("Northline")
    button("Preview INV-1048.pdf").press("Enter")
    expect(page.locator(".matchFields")).to_contain_text("Northline")
    expect(button("Previous suggestion")).to_be_disabled()
    page.locator(".paper canvas").wait_for()
    before = page.locator(".paper canvas").bounding_box()["width"]
    button("Zoom in").click()
    assert page.locator(".paper canvas").bounding_box()["width"] > before
    page.get_by_title("Reset zoom").click()
    note = page.get_by_label("Decision note",exact=True)
    note.fill("Trace the July sale")
    button("Match inspector").press("Space")
    expect(note).to_be_hidden()
    button("Switch to light theme").press("Enter")
    button("Match inspector").press("Space")
    expect(note).to_have_value("Trace the July sale")
    note.fill("")
    neutral_controls()
    capture("light")
    page.reload()
    page.locator("mark").wait_for()
    expect(page.locator("html")).to_have_attribute("data-appearance","light")
    page.set_viewport_size({"width":1024,"height":720})
    expect(button("Match inspector")).to_be_visible()
    assert page.locator(".matchInspector").bounding_box()["y"] >= page.locator(".proof").bounding_box()["y"] + page.locator(".proof").bounding_box()["height"] - 1
    button("Settings").click()
    appearance = page.get_by_role("combobox",name="Appearance",exact=True)
    expect(appearance.locator("option")).to_have_text(["Charcoal","Light","Follow system"])
    expect(appearance).to_have_value("light")
    appearance.select_option("system")
    button("Close").click()
    page.set_viewport_size({"width":1360,"height":880})
    page.emulate_media(color_scheme="light")
    expect(button("Switch to dark theme")).to_be_visible()
    tab("Evidence").press("ArrowRight")
    expect(tab("Analyse")).to_be_focused()
    expect(tab("Evidence")).to_have_attribute("aria-selected","true")
    page.keyboard.press("Enter")
    expect(page.get_by_role("tabpanel",name="Analyse")).to_be_visible()
    button("Sampling").click()
    expect(page.locator(".workspaceNav h4").first).to_have_text("Analyse")
    button("Engagement inspector").click()
    expect(page.locator(".workflowInspector")).to_be_hidden()
    button("Engagement inspector").click()
    expect(page.locator(".workflowInspector")).to_be_visible()
    tab("Analyse").press("Home")
    expect(tab("Plan")).to_be_focused()
    page.keyboard.press("Enter")
    expect(button("Planning")).to_have_attribute("aria-current","true")
    tab("Analyse").click()
    expect(button("Sampling")).to_have_attribute("aria-current","true")
    for name in ["Completion", "Risks", "Sampling"]:
        control = page.get_by_role("button", name=name, exact=True)
        control.focus()
        page.keyboard.press("Enter")
        page.locator('aside button[aria-current=true]',has_text=name).wait_for()
        capture(name.lower())
    page.emulate_media(color_scheme="dark")
    expect(button("Switch to light theme")).to_be_visible()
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

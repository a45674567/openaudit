"""Synthetic, offline keyboard navigation, PDF selection and second window isolation."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import json, os, shutil, subprocess
from playwright.sync_api import sync_playwright, expect

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(os.environ.get("OA47_OUTPUT",tmp))
    root.mkdir(exist_ok=True)
    browser=pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    context=browser.new_context(viewport={"width":1360,"height":860},forced_colors="active")
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda err:errors.append(str(err)))
    page.set_default_timeout(22000)
    page.goto("http://127.0.0.1:4173/")
    page.locator("mark").wait_for()
    page.wait_for_function("!!navigator.serviceWorker.controller")
    context.set_offline(True)
    press=page.keyboard.press
    def tab_to(element):
        element.first.wait_for()
        for _ in range(80):
            if element.first.evaluate("e=>e===document.activeElement"):
                return
            press("Tab")
        raise AssertionError("Could not tab to "+str(element))
    def activate(name):
        tab_to(page.get_by_role("button",name=name,exact=True))
        press("Enter")
    def shot(name):
        if os.environ.get("OA47_OUTPUT"):
            page.screenshot(path=root/(name+".png"), animations="disabled")

    press("Control+f")
    search=page.get_by_label("Search transactions",exact=True)
    expect(search).to_be_focused()
    press("F6")
    expect(page.locator(".detailPane")).to_be_focused()
    press("F6")
    expect(page.locator("aside button[aria-current=true]")).to_be_focused()
    press("F6")
    expect(page.get_by_role("button",name="Import",exact=True)).to_be_focused()
    press("F6")
    expect(page.locator(".listing")).to_be_focused()
    press("Shift+F6")
    expect(page.get_by_role("button",name="Import",exact=True)).to_be_focused()
    press("F1")
    help_dialog=page.get_by_role("dialog",name="Workspaces and shortcuts")
    expect(help_dialog).to_be_visible()
    shot("Shortcuts")
    press("Escape")
    press("Control+f")
    press("Tab")
    rows=page.locator(".listing .line")
    expect(rows.first).to_be_focused()
    press("ArrowDown")
    expect(rows.nth(1)).to_be_focused()
    expect(rows.first).to_have_attribute("aria-current","true")
    press("Home")
    press("Enter")
    expect(page.locator(".detailPane")).to_be_focused()
    tab_to(page.locator(".readPage summary"))
    press("Enter")
    selector=page.get_by_role("combobox",name="Source line",exact=True)
    tab_to(selector)
    press("End")
    activate("Highlight line")
    expect(page.locator(".readPage [role=status]")).to_contain_text("Highlighted line")
    highlight=page.locator(".paper mark")
    highlighted=highlight.get_attribute("style")
    assert "width" in highlighted
    page.wait_for_function("""() => {
        const viewer = document.querySelector('.paper').getBoundingClientRect()
        const mark = document.querySelector('.paper mark').getBoundingClientRect()
        return mark.top >= viewer.top && mark.bottom <= viewer.bottom
    }""")
    expect(page.get_by_role("button", name="Highlight line")).to_be_focused()
    shot("Highlight")
    tab_to(page.get_by_text("Manual coordinates",exact=True))
    press("Enter")
    for name,value in [("Left","80"),("Top","20"),("Width","50"),("Height","15")]:
        field=page.get_by_label(name+" (%)",exact=True)
        tab_to(field)
        press("Control+a")
        page.keyboard.type(value)
    activate("Apply highlight")
    expect(page.locator(".rectFields + [role=alert]")).to_be_visible()
    assert highlight.get_attribute("style")==highlighted
    tab_to(page.get_by_label("Decision note"))
    page.keyboard.type("Verified the synthetic source line")
    activate("Accept match")
    page.get_by_role("button",name="Update match").wait_for()
    assert highlight.get_attribute("style")==highlighted
    press("Control+f")
    press("Shift+F6")
    with page.expect_download() as file:
        activate("Export")
        activate("Verified portable 2.0")
    archive=root/"Keyboard.audit"
    file.value.save_as(archive)
    subprocess.run(["node","validate.mjs",str(archive)],check=True)
    with ZipFile(archive) as z:
        events=[json.loads(line) for line in z.read("audit-trail.jsonl").splitlines()]
        decisions=[e["payload"]["value"] for e in events if e["payload"]["kind"]=="decision"]
        assert next(v for v in decisions if v["reason"]=="Verified the synthetic source line")["links"][0]["region"]["page"]==1
    press("F1")
    with context.expect_page() as opened:
        activate("Open second workspace")
    other=opened.value
    other.locator("mark").wait_for()
    assert other.evaluate("window.opener===null")
    assert other.url.endswith("#companion")
    other.get_by_role("button",name="Update match").wait_for()
    other.get_by_role("button",name="Documents",exact=True).click()
    other.keyboard.press("F6")
    expect(other.locator(".detailPane")).to_be_focused()
    other.keyboard.press("Shift+F6")
    expect(other.locator(".listing")).to_be_focused()
    other.get_by_role("button", name="Settings").click()
    assert not other.get_by_role("button",name="Open second workspace").count()
    other.keyboard.press("Escape")
    other.get_by_role("button",name="Hide sidebar").click()
    other.set_viewport_size({"width":420,"height":780})
    other.keyboard.press("Tab")
    other.locator(".listing .doc").first.focus()
    other.keyboard.press("Enter")
    expect(other.locator(".detailPane")).to_be_focused()
    other.keyboard.press("Tab")
    other.keyboard.press("Enter")
    expect(other.locator(".listing .doc").first).to_be_focused()
    assert page.title()!=other.title()
    expect(page.get_by_role("button",name="Update match")).to_be_visible()
    assert not errors,errors
    browser.close()
    print("Keyboard, forced colours, accessible evidence, preserved highlight and offline companion passed")

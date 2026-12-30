"""Offline workbook refresh with a second reviewed correction and a stable lead."""
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright, expect

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(tmp)
    subprocess.run(["node", "test/inventory.test.ts"], check=True,
                   env=dict(os.environ, OA_INVENTORY_OUTPUT=tmp))
    subprocess.run(["node", "test/office-fixture.ts", tmp], check=True)
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    p = browser.new_page(viewport={"width": 1400, "height": 950})
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(12000)
    p.goto("http://127.0.0.1:4173")
    p.locator("mark").wait_for()
    p.wait_for_function("!!navigator.serviceWorker.controller")
    p.context.set_offline(True)

    def click(name):
        p.get_by_role("button", name=name, exact=True).click()

    def save(label, name):
        with p.expect_download() as dl:
            click(label)
        dl.value.save_as(root/name)

    click("Import")
    p.locator('input[accept=".audit"]').set_input_files(root/"Revised.audit")
    p.locator("dialog").wait_for(state="hidden")
    p.reload()
    p.locator("mark").wait_for()
    click("Reporting")
    for title in ("Balance trail", "Excel review and refresh"):
        p.locator("summary").filter(has_text=title).first.click()
    validate = p.get_by_label("Validate balance workbook")
    refresh = p.get_by_label("Review workbook to refresh")
    validate.set_input_files(root/"Original.xlsx")
    expect(p.get_by_text("Stale balance review.")).to_be_visible()
    refresh.set_input_files(root/"Edited.xlsx")
    expect(p.get_by_text("edited or stale linked balances")).to_be_visible()
    expect(p.get_by_text("Save refreshed copy")).to_have_count(0)
    refresh.set_input_files(root/"Original.xlsx")
    expect(p.get_by_text("2 of 4 accounts changed. Notes to carry forward · 1")).to_be_visible()
    changes = p.get_by_role("region", name="Balance changes")
    expect(changes).to_contain_text("Recheck July dispatch.")
    p.set_viewport_size({"width": 420, "height": 880})
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    p.set_viewport_size({"width": 1400, "height": 950})
    if os.getenv("OA49_OUTPUT"):
        p.locator(".excelReview").evaluate("e=>e.scrollIntoView({block:'center'})")
        p.screenshot(path=root/"Preview.png", animations="disabled")
    save("Save refreshed copy", "Refreshed.xlsx")
    validate.set_input_files(root/"Refreshed.xlsx")
    expect(p.get_by_text("4 balance rows match")).to_be_visible()
    refresh.set_input_files(root/"Refreshed.xlsx")
    expect(p.get_by_text("This review already matches")).to_be_visible()
    save("Start Excel review", "Fresh.xlsx")
    original = load_workbook(root/"Original.xlsx")
    current = load_workbook(root/"Refreshed.xlsx")
    data = current["Linked balances"]
    assert data["K2"].value != original["Linked balances"]["K2"].value
    assert data["B2"].value == original["Linked balances"]["B2"].value
    assert current.active["G2"].value == original["Linked balances"]["K2"].value
    for name in ("Fresh.xlsx", "Refreshed.xlsx"):
        with ZipFile(root/name) as z:
            assert not any("vba" in s.lower() or "externalLinks" in s for s in z.namelist())
        ws = load_workbook(root/name, data_only=True).active
        assert [ws[c+"3"].value for c in "ACD"] == ["1200", "85.00", "100.00"]
        assert (ws["E3"].value or "") == ("" if name=="Fresh.xlsx" else "Recheck July dispatch.")
        assert load_workbook(root/name).active["C3"].value == "='Linked balances'!H3"
    browser.close()
    assert not errors, errors
    if os.getenv("OA49_OUTPUT"):
        out = Path(os.environ["OA49_OUTPUT"])
        out.mkdir(exist_ok=True)
        for name in ("Inventory.audit","Revised.audit","Original.xlsx","Refreshed.xlsx","Preview.png"):
            shutil.copy(root/name, out/name)
    print("Offline refresh, stale rejection and macro-free Excel references passed.")

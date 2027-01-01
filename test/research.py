"""Local search, Excel handoff and simulated offline model outputs."""
from pathlib import Path
from tempfile import TemporaryDirectory
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright, expect
import json
import shutil
import os

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    p = browser.new_page(service_workers='block')
    p.set_default_timeout(10000)
    p.goto('http://127.0.0.1:4173')
    p.locator('mark').wait_for()
    calls = []
    quote = "Northline"
    def stub(route):
        calls.append(route.request.url)
        if route.request.url.endswith('/ps'):
            route.fulfill(json=dict(models=[dict(name='test:local',size=1024)]))
        else:
            data = route.request.post_data_json
            assert 'Northline' in data["prompt"]
            assert 'disclosure' in data["system"]
            claim = dict(note='Check Northline', source=1, excerpt=quote)
            route.fulfill(json=dict(response=json.dumps(dict(claims=[claim]))))

    def workbook():
        with p.expect_download() as download:
            p.get_by_text('Export research worksheet').click()
        path = Path(tmp)/"review.xlsx"
        download.value.save_as(path)
        return list(load_workbook(path)["Unverified research"].values)

    p.route('http://127.0.0.1:11434/**',stub)
    p.get_by_text('Research',exact=True).first.click()
    p.locator('[name=q]').fill('Northline')
    p.get_by_text('Search evidence').click()
    p.locator('summary').first.click()
    assert workbook()[3][4] in (None, "") and not calls
    p.locator('[name=model]').fill('test:local')
    p.get_by_label("Review focus").select_option("disclosure")
    p.get_by_text('Ask local model').click()
    p.get_by_text('Check Northline', exact=True).wait_for()
    if path := os.getenv("OA99_OUTPUT"):
        p.get_by_role("button",name="Open source [1]",exact=False).evaluate("el => el.scrollIntoView({block: 'center'})")
        p.screenshot(path=str(Path(path)/"research.png"))
        shutil.copyfile(Path(tmp)/"review.xlsx",Path(path)/"Search.xlsx")
    assert len(calls)==2
    assert workbook()[3][4:6] == ("Check Northline","Northline")
    if path := os.getenv("OA99_OUTPUT"):
        shutil.copyfile(Path(tmp)/"review.xlsx",Path(path)/"Suggestions.xlsx")
    quote = "Unsupported quote"
    p.get_by_text('Ask local model').click()
    p.get_by_text('Could not verify every source citation.',exact=False).wait_for()
    expect(p.get_by_text('Check Northline', exact=True)).to_have_count(0)
    quote = "Northline"
    p.get_by_text('Ask local model').click()
    p.get_by_role("button",name="Open source [1]",exact=False).click()
    p.locator('canvas').wait_for()
    browser.close()
    print('Local evidence search, worksheet, direct source and simulated citation checks passed')

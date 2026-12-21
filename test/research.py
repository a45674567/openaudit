"""Offline research and local model contract with simulated loopback responses."""
from playwright.sync_api import sync_playwright
import shutil,json
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    p=browser.new_page(service_workers='block')
    p.set_default_timeout(10000)
    p.goto('http://127.0.0.1:4173')
    p.locator('mark').wait_for()
    calls=[]
    def stub(route):
        calls.append(route.request.url)
        if route.request.url.endswith('/tags'):
            route.fulfill(json=dict(models=[dict(name='test:local')]))
        else:
            assert 'Northline' in route.request.post_data
            route.fulfill(json=dict(response='Check Northline [1]'))
    p.route('http://127.0.0.1:11434/**',stub)
    p.get_by_text('Research',exact=True).first.click()
    p.locator('[name=q]').fill('Northline')
    p.get_by_text('Search evidence').click()
    p.locator('summary').first.click()
    assert not calls
    p.locator('[name=model]').fill('test:local')
    p.get_by_text('Ask local model').click()
    p.get_by_text('Check Northline [1]').wait_for()
    assert len(calls)==2
    p.locator('.doc').first.click()
    p.locator('canvas').wait_for()
    browser.close()
    print('Evidence search, citation and simulated model tests passed')

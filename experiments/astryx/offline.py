"""Test both standalone screens from in-memory local assets with Chromium disconnected."""
import shutil
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    for name in ["control", "prototype"]:
        page = browser.new_page(viewport={"width":1024,"height":600})
        page.set_default_timeout(5000)
        page.context.set_offline(True)
        failures = []
        page.on("pageerror", lambda e: failures.append(str(e)))
        origin = "http://127.0.0.1/"
        assets = {origin+file.name: file for file in (Path(__file__).parent / "dist" / name).glob("*")}
        def local(route):
            path = assets.get(route.request.url)
            if path:
                return route.fulfill(path=path)
            failures.append(route.request.url)
            route.abort()
        page.route("**/*", local)
        page.goto(origin+"index.html")
        page.get_by_role("button",name="Show open risks").focus()
        page.keyboard.press("Enter")
        page.get_by_text("2 risks", exact=True).wait_for()
        assert page.get_by_text("Valuation").count() == 0
        page.get_by_role("button", name="View R03").click()
        page.get_by_text("Check July payments", exact=False).wait_for()
        if len(sys.argv)>1:
            page.screenshot(path=Path(sys.argv[1])/(name+".png"))
        page.get_by_role("button", name="Show all risks").click()
        page.get_by_text("Valuation").wait_for()
        assert not failures, failures
        page.close()
        print(name, "offline filter, keyboard and detail tests passed")
    browser.close()

"""Run the standalone workshop offline with a disposable profile and clock."""
import os
from pathlib import Path
import json
import shutil
from playwright.sync_api import sync_playwright, expect

url = Path("training/practice.html").resolve().as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    ctx = browser.new_context(offline=True, color_scheme="dark")
    page = ctx.new_page()
    page.set_default_timeout(10000)
    requests, errors = [], []
    page.on("request", lambda req: requests.append(req.url) if not req.url.startswith("file:") else None)
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.clock.install(time="2026-01-01T05:00:00Z")

    def click(label):
        page.get_by_role("button", name=label, exact=True).click()

    def answer(choice="correct"):
        # Read the answer from the bundled exercise in this test only.
        label = page.evaluate("i => bank[active.id][i]", 4 if choice == "correct" else 5)
        click(label)
        click("Continue")

    def stored():
        return page.evaluate("JSON.parse(localStorage.getItem('openaudit.training'))")

    def check(text):
        expect(page.locator("main")).to_contain_text(text)

    page.goto(url+"?engagement=sample")
    assert page.locator("button:not(#stop)").count() == 0
    page.goto(url)
    check("Which assertion")
    click("I’m unsure")
    click("Continue")
    answer()
    answer()
    check("Which assertion")
    answer()
    check("Risk 1/5")
    assert stored() is None
    click("Exit and erase")
    page.reload()
    click("Remember progress on this device")
    for _ in range(9):
        answer()
    check("Final exercise")
    if path := os.getenv("OA99_OUTPUT"):
        page.screenshot(path=str(Path(path)/"training.png"),full_page=True)
    exam = set()
    for i in range(6):
        exam.add(page.locator("aside").inner_text())
        assert not page.get_by_text("Hint", exact=False).count()
        answer("incorrect" if i == 0 else "correct")
    check("5/6")
    check("Critical error")
    click("Review gaps")
    answer()
    for i in range(6):
        assert page.locator("aside").inner_text() not in exam
        answer()
    check("6/6")
    check("Practice complete")
    saved = stored()
    assert "invoice" not in json.dumps(saved).lower()
    page.clock.fast_forward(5 * 86400000)
    page.reload()
    check("Delayed review")
    answer("incorrect")
    answer()
    answer()
    check("Practice complete")
    check("Risk 2/5")
    check("Sampling 5/5")
    page.reload()
    check("Practice complete")
    page.clock.fast_forward(86400000)
    page.reload()
    check("Delayed review")
    check("Risk")
    answer()
    check("Practice complete")
    page.evaluate("""() => {
        const k = 'openaudit.training', v = JSON.parse(localStorage.getItem(k))
        v.revision = 'obsolete'
        localStorage.setItem(k, JSON.stringify(v))
    }""")
    page.reload()
    check("Which assertion")
    click("Exit and erase")
    assert stored() is None and not requests and not errors, (requests, errors)
    browser.close()
    print("Offline workshop isolation, scoring, remediation, retest, review dates and erasure passed.")

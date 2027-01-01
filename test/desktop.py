"""Test the Windows components and the web side of the Swift bridge offline."""
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    errors = []

    def workspace(agent, bridge=""):
        page = browser.new_page(user_agent=f"Mozilla/5.0 ({agent}) AppleWebKit/537.36 Safari/537.36",
                                viewport={"width":1320,"height":860})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.set_default_timeout(15000)
        if bridge:
            page.add_init_script(bridge)
        page.goto("http://127.0.0.1:4173")
        page.locator("mark").wait_for()
        if bridge:
            # Tauri serves bundled workflow chunks from disk. This simulated
            # bridge runs over HTTP, so give it the same local files offline.
            page.evaluate("navigator.serviceWorker.register('/sw.js')")
        page.wait_for_function("!!navigator.serviceWorker.controller")
        page.context.set_offline(True)
        return page

    win = workspace("Windows NT 10.0; Win64; x64")
    def click(label):
        win.get_by_role("button", name=label, exact=True).click()

    assert win.locator('[data-shell="fluent"] nav .fui-Button').count()==30
    assert win.locator('[aria-current=page]').inner_text()=="Workbench"
    click("Settings")
    win.get_by_role("combobox",name="Appearance",exact=True).select_option("system")
    click("Close")
    win.emulate_media(color_scheme="light")
    win.wait_for_function("getComputedStyle(document.querySelector('.windows')).backgroundColor==='rgb(255, 255, 255)'")
    click("Analytical procedures")
    win.get_by_text("Start analytical procedures",exact=True).wait_for()
    click("Service organisations")
    win.get_by_text("Start service register",exact=True).wait_for()
    click("Governance")
    win.get_by_text("Start governance register",exact=True).wait_for()
    click("Litigation and claims")
    win.get_by_text("Start claims register",exact=True).wait_for()
    click("Laws and regulations")
    win.get_by_text("Start assessment",exact=True).wait_for()
    win.locator("nav").get_by_role("button", name="Representations", exact=True).click()
    win.get_by_text("Prepare letter",exact=True).wait_for()
    click("Related parties")
    win.get_by_text("Start register",exact=True).wait_for()
    click("Group audit")
    win.get_by_text("Start group audit",exact=True).wait_for()
    click("File assembly")
    win.get_by_text("Prepare for assembly",exact=True).wait_for()
    click("Firm quality")
    win.get_by_role("button",name="Set up system").wait_for()
    click("Workbench")
    click("Import")
    win.get_by_role("dialog", name="Import").wait_for()
    click("Close")
    search = win.get_by_label("Find a tool")
    search.fill("esti")
    assert win.locator("nav button").count()==1
    search.press("Enter")
    click("New estimate")
    win.locator("[name=title]").fill("Unpublished edit")
    click("Hide sidebar")
    win.emulate_media(color_scheme="dark")
    win.wait_for_function("getComputedStyle(document.querySelector('.windows')).getPropertyValue('--colorNeutralBackground1').trim().toLowerCase()==='#292929' || getComputedStyle(document.querySelector('.windows')).backgroundColor !== 'rgb(255, 255, 255)'")
    win.set_viewport_size({"width":390,"height":780})
    assert win.locator(".winBar").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    click("Show sidebar")
    win.mouse.click(350,400)
    assert win.locator("[name=title]").input_value()=="Unpublished edit"
    click("Show sidebar")
    click("Workbench")
    win.emulate_media(forced_colors="active")
    click("Show sidebar")
    click("Settings")
    click("Close")
    win.set_viewport_size({"width":1320,"height":860})
    win.emulate_media(forced_colors="none")
    click("Export")
    win.get_by_role("dialog", name="Export").wait_for()
    click("Close")
    win.reload()
    win.locator('[data-shell="fluent"] mark').wait_for()
    win.close()

    mac = workspace("Macintosh; Intel Mac OS X 14_6", """
        window.__TAURI_INTERNALS__ = {invoke: async (cmd,args)=>{
          if(cmd === "workspace_displays") return [["left", "Display 1"]];
          if(cmd === "companion") {
            window.selected = args.display;
            if(args.display==="left") throw Error("Display detached");
            return;
          }
          if(cmd !== "mac_shell") throw Error(cmd);
          const first=!window.shell;
          window.shell=JSON.parse(args.state);
          if(first) window.dispatchEvent(new CustomEvent("openaudit-shell",{detail:"ready"}));
        }}
    """)
    def send(action):
        mac.evaluate("action => window.dispatchEvent(new CustomEvent('openaudit-shell',{detail:action}))",action)
    mac.wait_for_function("window.shell?.canImport&&!window.shell.blocked")
    assert mac.locator('[data-shell=swift] main').bounding_box()["x"]==232
    assert mac.locator("aside").count()==0
    assert mac.evaluate("window.shell.sections.flatMap(g=>g.items).length")==30
    assert mac.evaluate("window.shell.appearance")=="dark"
    send("Settings")
    mac.get_by_role("combobox",name="Appearance",exact=True).select_option("light")
    mac.get_by_role("button",name="Close").click()
    mac.wait_for_function("window.shell.appearance==='light' && !window.shell.blocked")
    send("Workspace")
    dialog = mac.get_by_role("dialog",name="Workspaces and shortcuts")
    display = dialog.get_by_role("combobox",name="Second workspace display")
    display.select_option("left")
    open_second = dialog.get_by_role("button",name="Open second workspace")
    open_second.click()
    dialog.get_by_role("alert").wait_for()
    assert mac.evaluate("window.selected") == "left"
    dialog.get_by_role("button",name="Refresh displays").click()
    mac.wait_for_function("document.querySelector('dialog select').value===''")
    display.select_option("here")
    open_second.click()
    mac.wait_for_function("!window.shell.blocked && window.selected==='here'")
    send("Analytical procedures")
    mac.get_by_text("Start analytical procedures",exact=True).wait_for()
    send("Service organisations")
    mac.get_by_text("Start service register",exact=True).wait_for()
    send("Governance")
    mac.get_by_text("Start governance register",exact=True).wait_for()
    send("Litigation and claims")
    mac.get_by_text("Start claims register",exact=True).wait_for()
    send("Laws and regulations")
    mac.get_by_text("Start assessment",exact=True).wait_for()
    send("Representations")
    mac.get_by_text("Prepare letter",exact=True).wait_for()
    send("Related parties")
    mac.get_by_text("Start register",exact=True).wait_for()
    send("Group audit")
    mac.get_by_text("Start group audit",exact=True).wait_for()
    send("File assembly")
    mac.get_by_text("Prepare for assembly",exact=True).wait_for()
    send("Firm quality")
    mac.wait_for_function("window.shell.view==='Firm quality'&&!window.shell.canExport")
    send("Estimates")
    mac.wait_for_function("window.shell.view==='Estimates'")
    send("Toggle")
    mac.wait_for_function("!window.shell.side")
    assert mac.locator("main").bounding_box()["x"]==0
    send("Import")
    mac.wait_for_function("window.shell.blocked")
    send("Workbench")
    send("Export")
    mac.get_by_role("dialog",name="Import").wait_for()
    mac.get_by_role("button",name="Close").click()
    mac.wait_for_function("!window.shell.blocked")
    send("Invalid command")
    mac.locator(".estimates").wait_for()
    assert mac.locator(".estimates").count()==1
    mac.close()
    fallback = workspace("Macintosh; Intel Mac OS X 14_6",
                         "window.__TAURI_INTERNALS__={invoke:async()=>{throw Error('offline')}}")
    assert fallback.locator('[data-shell=standard] aside').count()==1
    fallback.close()
    assert not errors,errors
    browser.close()
    print("Fluent 2 navigation, offline reload, compact forms, native action guards and fallback passed.")

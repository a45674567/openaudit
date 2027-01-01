"""Upgrade an inline Dexie 5 engagement, then browse a large invoice list offline."""
import shutil
from playwright.sync_api import sync_playwright, expect

origin = "http://127.0.0.1:4173/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    seed = browser.new_page()
    parsers=[]
    seed.on("worker", lambda w: parsers.append(w.url) if "pdf.worker" in w.url else None)
    seed.goto(origin)
    seed.locator("mark").wait_for(timeout=45000)
    # One batch parser and the open viewer, plus up to five delayed filmstrip previews.
    assert 1 <= len(parsers) <= 7, parsers
    # Use the actual synthetic PDF and hash, reconstituting the old inline record.
    events = seed.evaluate("""async () => {
        const read = req => new Promise((resolve,reject) => {
            req.onsuccess=()=>resolve(req.result)
            req.onerror=()=>reject(req.error)
        })
        const db=await read(indexedDB.open('openaudit'))
        const get = table => db.transaction(table).objectStore(table)
        const rows=await read(get('events').getAll())
        const doc=rows.find(r=>r.record?.payload.kind==='doc')
        if(!doc || doc.record.payload.value.data || await read(get('search').count()))throw Error('Unexpected plaintext layout')
        const blob=await read(get('blobs').get(doc.ref))
        doc.record.payload.value.data=btoa(String.fromCharCode(...blob.data))
        return [rows.find(r=>r.payload?.kind==='eng'),doc.record]
    }""")
    seed.wait_for_function("!!navigator.serviceWorker.controller")
    seed.context.set_offline(True)
    seed.get_by_role("button",name="Settings",exact=True).click()
    seed.locator("summary").filter(has_text="Encrypt local").click()
    phrase="Fictional recovery exercise 105"
    for field in ("pass","confirm"):
        seed.locator("[name="+field+"]").fill(phrase)
    seed.get_by_text("Encrypt and lock",exact=True).click()
    seed.get_by_text("Unlock OpenAudit").wait_for()
    seed.locator("[name=pass]").fill(phrase)
    seed.get_by_role("button", name="Unlock",exact=True).click()
    seed.locator("mark").wait_for()
    def search():
        seed.get_by_role("button",name="Research",exact=True).click()
        seed.locator("[name=q]").fill("Northline")
        seed.get_by_text("Search evidence",exact=True).click()
        seed.get_by_text("Export research worksheet").wait_for()
        return seed.locator(".content button.doc").all_text_contents()
    first=search()
    assert first
    assert seed.evaluate("""async () => {
        const read=req=>new Promise((resolve,reject)=>{
            req.onsuccess=()=>resolve(req.result)
            req.onerror=()=>reject(req.error)
        })
        const db=await read(indexedDB.open('openaudit'))
        const get=table=>read(db.transaction(table).objectStore(table).getAll())
        const pages=await get('search'), blobs=await get('blobs')
        const decode=r=>new TextDecoder().decode(r.data)
        return pages.length===11 && blobs.length===11 &&
            pages.every(r=>r.data instanceof Uint8Array && !decode(r).includes('Northline')) &&
            blobs.every(r=>!r.id.includes('/') && !decode(r).startsWith('%PDF'))
    }""")
    seed.get_by_role("button",name="Activity",exact=True).click()
    seed.get_by_text("Audit history",exact=True).wait_for()
    workers=[]
    seed.on("worker", lambda w:workers.append(w.url))
    assert search()==first
    assert not any("pdf.worker" in url for url in workers), workers
    seed.close()
    p = browser.new_page(viewport={"width":1360,"height":860})
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(30000)
    p.goto(origin+"third-party.txt")
    p.evaluate("""([root,doc])=>new Promise((resolve,reject)=>{
        localStorage.setItem('eng',root.eng)
        const req=indexedDB.open('openaudit',50)
        req.onupgradeneeded=()=>{
            const db=req.result
            for(const name of ['events','outbox','config','receipts','grants','parts','firms']){
                const table=db.createObjectStore(name,{keyPath:name==='grants'?'eng':'id'})
                if(['events','outbox'].includes(name))table.createIndex('eng','eng')
            }
            const events=req.transaction.objectStore('events')
            events.add(root)
            for(let i=0;i<240;i++){
                doc.payload.value.name='Test '+i+'.pdf'
                events.add({...doc,id:crypto.randomUUID(),target:crypto.randomUUID()})
            }
            // Unreadable data in an unrelated folder must not block startup.
            events.add({eng:crypto.randomUUID(),id:crypto.randomUUID(),data:new Uint8Array(0)})
        }
        req.onsuccess=()=>{req.result.close();resolve()}
        req.onerror=()=>reject(req.error)
    })""", events)
    p.goto(origin)
    p.wait_for_function("!!navigator.serviceWorker.controller")
    p.context.set_offline(True)
    p.reload()
    def click(name):
        p.get_by_role("button",name=name,exact=True).click()
    click("Documents")
    expect(p.locator(".listing h2 em")).to_have_text("240")
    buttons = p.locator(".listing button.doc")
    buttons.first.focus()
    assert buttons.count() < 80
    p.keyboard.press("End")
    expect(p.locator('[data-index="239"]')).to_be_focused()
    p.keyboard.press("Home")
    expect(p.locator('[data-index="0"]')).to_be_focused()
    click("Activity")
    click("Older events")
    click("Older events")
    expect(p.get_by_text("201–241 of 241",exact=True)).to_be_visible()
    assert not errors, errors
    browser.close()
    print("Offline inline upgrade, isolated loading, virtual keyboard navigation and history passed")

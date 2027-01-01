"""Exercise offline conflict recovery on two independent replicas with a temporary server."""
from playwright.sync_api import sync_playwright
import json, os, secrets, shutil, subprocess

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'))
    a, b = browser.new_page(), browser.new_page()
    for page in (a, b):
        page.goto('http://127.0.0.1:4173/')
        page.locator('mark').wait_for()
        page.wait_for_function("!!navigator.serviceWorker.controller", timeout=12000)
        if page is a:
            page.get_by_role('button', name="Analytics").click()
            page.get_by_label("Run full-population tests",exact=True).set_input_files("examples/ledger.csv")
            page.locator(".balance").wait_for()
            page.get_by_role('button', name="Sampling").click()
            page.locator('[name=size]').fill("1")
            page.locator('[name=reason]').fill("Sample evaluation conflict")
            page.get_by_text("Draw sample").click()
            page.locator(".content summary").filter(has_text=" of ").first.wait_for()
            page.get_by_role('button',name='Risks').click()
            page.get_by_text('New risk',exact=True).click()
            page.locator('[name=area]').fill("Receivables")
            page.get_by_label("Existence",exact=True).check()
            page.locator('[name=timing]').fill("June")
            page.locator('[name=controls]').fill("Monthly reconciliation")
            page.locator('[name=rationale]').fill("Overdue balances")
            page.get_by_text("Save draft",exact=True).click()
            page.get_by_text("Revise risk",exact=True).wait_for()
            page.get_by_role('button', name="Workbench").click()
        page.get_by_text('Local workspace').click()
    eng = a.locator('[name=id]').input_value()
    users = [dict(name=name, token=secrets.token_hex(24), role='preparer', engagements=[eng])
             for name in ('Alex', 'Morgan')]
    env = dict(os.environ, AUDIT_USERS=json.dumps(users), PORT='4188', HOST='127.0.0.1',
               AUDIT_ORIGINS='http://127.0.0.1:4173', AUDIT_DB=':memory:')
    server = subprocess.Popen(['node', 'server.mjs'], env=env, stdout=subprocess.PIPE)
    try:
        assert server.stdout.readline()
        for page,user in zip((a,b),users):
            page.locator('[name=url]').fill('http://127.0.0.1:4188')
            page.locator('[name=id]').fill(eng)
            page.locator('[name=token]').fill(user['token'])
            page.get_by_text('Connect and sync').click()
            page.get_by_text('Synced').wait_for(timeout=15000)
            page.context.set_offline(True)
        a.get_by_text('Accept match').click()
        b.locator('[aria-label="Decision note"]').fill('Check')
        b.get_by_text('Flag',exact=True).click()
        for page in (a,b):
            page.get_by_text('Update match').wait_for()
            page.context.set_offline(False)
        for page in (a,b):
            page.locator('.conflict').wait_for(timeout=18000)
        a.locator('[aria-label="Decision note"]').fill('Reconciled')
        a.get_by_text('Accept match').click()
        b.locator('.conflict').wait_for(state='hidden',timeout=18000)
        b.get_by_placeholder('Reconciled').wait_for()
        print('Both replicas received the conflict and its resolution.')
        for page, test in ((a,'trial-balance'), (b,'differences')):
            page.context.set_offline(True)
            page.get_by_role('button', name="Analytics").click()
            page.get_by_text('Reopen ledger.csv',exact=False).click()
            page.locator('.balance,[role=alert]').first.wait_for(timeout=12000)
            assert page.locator('.balance').count(), page.locator('.content').inner_text()[:500]
            page.locator('.balance input[type=file]').set_input_files('examples/'+test+'.csv')
            page.locator('[name=investigation]').fill("Checked "+test)
            page.locator('[name=conclusion]').fill("Provisional "+test)
            page.get_by_text("Submit reconciliation for review").click()
            page.get_by_text("Another auditor",exact=False).wait_for()
        for page in (a,b):
            page.context.set_offline(False)
        for page in (a,b):
            page.locator('.balance .conflict').wait_for(timeout=18000)
            assert page.locator('.balance table').count()==2
        a.locator('.balance h3').filter(has_text='trial-balance.csv').locator('..').get_by_text("Use this trial balance").click()
        a.locator('[name=investigation]').fill('Superseded preliminary spreadsheet')
        a.locator('[name=conclusion]').fill('Agreed final balances')
        a.get_by_text('Submit reconciliation for review').click()
        b.get_by_text("Conclusion · Agreed final balances").wait_for(timeout=18000)
        assert b.locator('.balance .conflict').count()==0
        print('Concurrent offline comparisons reconciled on both devices.')
        for page,amount in ((a,'10.90'),(b,'10.95')):
            page.context.set_offline(True)
            page.get_by_role('button',name='Sampling').click()
            page.locator('.content summary').filter(has_text=' of ').first.click()
            page.get_by_label('Audited AUD').fill(amount)
            page.get_by_text('Save evaluation draft').click()
            page.get_by_text('Revise evaluation').wait_for()
        for page in (a,b):
            page.context.set_offline(False)
        for page in (a,b):
            page.locator('.evaluation .conflict').wait_for(timeout=20000)
            assert page.locator('.evaluation table').count()==2
        a.locator('.evaluation section.group').filter(has_text='10.95').get_by_text('Use this revision').click()
        a.locator('[name=assessment]').fill("Compared both versions")
        a.get_by_text('Save evaluation draft').click()
        b.get_by_text("Compared both versions").wait_for(timeout=20000)
        assert b.locator('.evaluation .conflict').count()==0
        assert '10.95' in b.locator('.evaluation table').inner_text()
        print('Both sample drafts retained and explicitly reconciled.')
        for page,description in ((a,'Invalid accounts'), (b,'Fictitious debtors')):
            page.context.set_offline(True)
            page.get_by_role('button',name='Risks').click()
            page.locator('.riskName').click()
            page.get_by_text('Revise risk',exact=True).click()
            page.locator('[name=description]').fill(description)
            page.get_by_text('Submit risk for review').click()
            page.get_by_text('Another auditor',exact=False).wait_for()
        for page in (a,b):
            page.context.set_offline(False)
        for page in (a,b):
            page.locator('.risks .conflict').wait_for(timeout=20000)
            assert page.locator('.risks article').count()==2
        a.locator('.risks article').filter(has_text='Invalid accounts').get_by_text('Use this revision').click()
        a.locator('[name=description]').fill('Invalid accounts and fictitious debtors')
        a.get_by_text('Submit risk for review').click()
        a.get_by_text('Start workpaper',exact=True).click()
        a.get_by_text('Save draft',exact=True).click()
        a.get_by_text('Receivables · Existence',exact=True).first.wait_for()
        b.get_by_text('Open Receivables · Existence',exact=True).wait_for(timeout=25000)
        assert b.locator('.risks .conflict').count()==0
        b.get_by_text('Open Receivables · Existence',exact=True).click()
        assert 'Invalid accounts and fictitious debtors' in b.locator('.programmeLink').inner_text()
        print('Concurrent risks resolved and linked workpaper synced with exact revision.')
        for page,source in ((a,"Preliminary comparatives"),(b,"Revised comparatives")):
            page.context.set_offline(True)
            page.get_by_role("button",name="Lead schedules").click()
            page.get_by_text("Map accounts",exact=True).click()
            page.locator(".leads input[type=file]").set_input_files("examples/captions.csv")
            page.get_by_text("4 of 4 accounts",exact=False).wait_for()
            page.locator("[name=source]").fill(source)
            page.get_by_text("Save schedule draft").click()
            page.get_by_text("Draft",exact=True).wait_for()
        for page in (a,b):
            page.context.set_offline(False)
        for page in (a,b):
            page.locator(".leads .conflict").wait_for(timeout=25000)
            assert page.locator(".leads article").count()==2
        a.locator(".leads article").filter(has_text="Revised comparatives").get_by_text("Use this schedule").click()
        a.locator("[name=source]").fill("Verified prior balances")
        a.get_by_text("Save schedule draft").click()
        b.get_by_text("Verified prior balances",exact=False).wait_for(timeout=25000)
        assert b.locator(".leads .conflict").count()==0
        print("Concurrent caption mappings retained, compared and reconciled.")
        for page,amount in ((a,"5.00"),(b,"8.00")):
            page.context.set_offline(True)
            page.get_by_role("button",name="Misstatements").click()
            page.get_by_text("Start register",exact=True).click()
            page.get_by_text("Add difference",exact=True).click()
            page.locator("[name=description]").fill("Fee discrepancy")
            page.locator("[name=amount]").fill(amount)
            page.get_by_text("Apply to register",exact=True).click()
            page.get_by_text("Save register draft",exact=True).click()
            page.get_by_text("ASA 450 · Draft").wait_for()
        for page in (a,b):
            page.context.set_offline(False)
        for page in (a,b):
            page.locator(".differences .conflict").wait_for(timeout=25000)
            assert page.locator(".differences article").count()==2
        a.locator(".differences article").filter(has_text="$8.00").get_by_text("Use this register").click()
        a.locator("[name=qualitative]").fill("Agreed fee to subsequent invoice")
        a.get_by_text("Save register draft").click()
        b.get_by_text("Agreed fee to subsequent invoice",exact=False).wait_for(timeout=25000)
        assert b.locator(".differences .conflict").count()==0
        assert "$8.00" in b.locator(".finding").inner_text()
        print("Concurrent offline misstatements reconciled with both parents.")
        for page in (a,b):
            page.get_by_role("button",name="Confirmations").click()
        a.get_by_text("New request",exact=True).click()
        for key,value in dict(party="Kingfisher",address="client@example.invalid",replyTo="audit@example.invalid",
                              asOf="2026-06-30",due="2026-07-15",book="123.45",
                              selection="Existence",verification="Independent callback").items():
            a.locator("[name="+key+"]").fill(value)
        a.get_by_text("Create request",exact=True).click()
        b.locator(".confirm .doc").filter(has_text="Kingfisher").click(timeout=25000)
        for page,ref in ((a,"Record one"),(b,"Record two")):
            page.context.set_offline(True)
            page.get_by_text("Record dispatch or outcome",exact=True).click()
            page.locator("[name=sent]").fill("2026-07-01")
            page.locator("[name=dispatch]").fill(ref)
            page.get_by_text("Save progress",exact=True).click()
            page.get_by_text("Update outcome",exact=True).wait_for()
        for page in (a,b):
            page.context.set_offline(False)
        for page in (a,b):
            page.locator(".confirm .conflict").wait_for(timeout=25000)
            assert page.locator(".confirm article").count()==2
        a.locator(".confirm article").filter(has_text="Record two").get_by_text("Use this outcome").click()
        a.locator("[name=dispatch]").fill("Checked original delivery reference")
        a.get_by_text("Save progress",exact=True).click()
        b.get_by_text("Checked original delivery reference",exact=False).wait_for(timeout=25000)
        assert b.locator(".confirm .conflict").count()==0
        print("Concurrent confirmation records reconciled on both replicas.")
        for page,basis in ((a,"Annual horizon"),(b,"Extended horizon")):
            page.context.set_offline(True)
            page.get_by_role("button",name="Finalisation",exact=True).click()
            page.get_by_text("Start finalisation",exact=True).click()
            page.locator("[name=basis]").fill(basis)
            page.get_by_text("Save finalisation draft",exact=True).click()
            page.get_by_text("Revise finalisation",exact=True).wait_for()
        for page in (a,b):
            page.context.set_offline(False)
        for page in (a,b):
            page.locator(".closing .conflict").wait_for(timeout=25000)
            assert page.locator(".closing article").count()==2
        a.locator(".closing article").filter(has_text="Extended horizon").get_by_text("Use this assessment").click()
        a.locator("[name=basis]").fill("Agreed revised assessment period")
        a.get_by_text("Save finalisation draft",exact=True).click()
        b.get_by_text("Agreed revised assessment period",exact=True).wait_for(timeout=25000)
        assert b.locator(".closing .conflict").count()==0
        print("Independent first finalisation drafts reconciled across devices.")
        for page,recipient in ((a,"Members"),(b,"Shareholders")):
            page.context.set_offline(True)
            page.get_by_role("button",name="Reporting",exact=True).click()
            page.get_by_text("Start reporting",exact=True).click()
            page.get_by_text("Opinion",exact=True).click()
            page.locator("[name=recipient]").fill(recipient)
            page.get_by_text("Key audit matters",exact=True).click()
            page.get_by_text("Start assessment",exact=True).click()
            page.locator("[name=kamrisks]").fill("Cut-off" if page is a else "Valuation")
            page.get_by_role("button",name="Other information",exact=True).click()
            page.get_by_text("Start annual report review",exact=True).click()
            page.locator("[name=oiarrangements]").fill("Chair report" if page is a else "Directors report")
            page.get_by_text("Save report draft",exact=True).click()
            page.get_by_text("Revise report",exact=True).wait_for()
        for page in (a,b):
            page.context.set_offline(False)
        for page in (a,b):
            page.locator(".reporting .conflict").wait_for(timeout=25000)
            assert page.locator(".reporting article").count()==2
        a.locator(".reporting article").filter(has_text="Shareholders").get_by_text("Use this report").click()
        a.get_by_text("Key audit matters",exact=True).click()
        assert a.locator("[name=kamrisks]").input_value()=="Valuation"
        a.locator("[name=kamrisks]").fill("Cut-off and valuation")
        a.get_by_role("button",name="Other information",exact=True).click()
        assert a.locator("[name=oiarrangements]").input_value()=="Directors report"
        a.locator("[name=oiarrangements]").fill("Chair and directors reports")
        a.get_by_text("Opinion",exact=True).click()
        a.locator("[name=recipient]").fill("Agreed addressee")
        a.get_by_text("Save report draft",exact=True).click()
        b.get_by_text("Agreed addressee",exact=False).wait_for(timeout=25000)
        assert b.locator(".reporting .conflict").count()==0
        b.get_by_text("Key audit matters",exact=True).click()
        b.locator(".kamNote").filter(has_text="Cut-off and valuation").wait_for()
        b.get_by_role("button",name="Other information",exact=True).click()
        b.locator(".kamNote").filter(has_text="Chair and directors reports").wait_for()
        print("Competing reports, key audit matters and other information reconciled.")
        for page in (a,b):
            page.get_by_role("button",name="Estimates",exact=True).click()
        a.get_by_text("New estimate",exact=True).click()
        a.locator("[name=title]").fill("Warranty")
        a.get_by_text("Save estimate draft",exact=True).click()
        b.locator(".estimates .doc").filter(has_text="Warranty").click(timeout=25000)
        for page,method in ((a,"Past claims"),(b,"Claims by cohort")):
            page.context.set_offline(True)
            page.get_by_text("Revise estimate",exact=True).click()
            page.locator("[name=method]").fill(method)
            page.get_by_text("Save estimate draft",exact=True).click()
            page.get_by_text("Revise estimate",exact=True).wait_for()
        for page in (a,b):
            page.context.set_offline(False)
        for page in (a,b):
            page.locator(".estimates .conflict").wait_for(timeout=25000)
            assert page.locator(".estimates article").count()==2
        a.locator(".estimates article").filter(has_text="Claims by cohort").get_by_text("Use this estimate").click()
        a.locator("[name=method]").fill("Reconciled assumptions")
        a.get_by_text("Save estimate draft").click()
        b.get_by_text("Reconciled assumptions",exact=False).wait_for(timeout=25000)
        assert b.locator(".estimates .conflict").count()==0
        print("Concurrent estimate methods reconciled after reconnecting.")
        for page,scope in ((a,"North unit"),(b,"East unit")):
            page.context.set_offline(True)
            page.get_by_role("button",name="Group audit",exact=True).click()
            page.get_by_text("Start group audit",exact=True).click()
            page.locator("[name=scope]").fill(scope)
            page.get_by_text("Save group draft",exact=True).click()
            page.get_by_text("Revise group audit",exact=True).wait_for()
        for page in (a,b):
            page.context.set_offline(False)
        for page in (a,b):
            page.locator(".groupDesk .riskStatus").filter(has_text="Conflict").wait_for(timeout=25000)
            assert page.get_by_text("Use as starting version",exact=True).count()==2
        a.get_by_text("Use as starting version",exact=True).first.click()
        a.locator("[name=scope]").fill("North and East units")
        a.locator("[name=resolution]").fill("Retained both components")
        a.get_by_text("Save group draft",exact=True).click()
        b.locator(".groupDesk").get_by_text("North and East units",exact=False).wait_for(timeout=25000)
        assert b.locator(".groupDesk .riskStatus").inner_text()=="Draft"
        print("Competing group scopes preserved and reconciled.")
        for page,name in ((a,"West Supplies"),(b,"Eastern Services")):
            page.context.set_offline(True)
            page.get_by_role("button",name="Related parties",exact=True).click()
            page.get_by_text("Start register",exact=True).click()
            page.get_by_text("Add party",exact=True).click()
            page.locator("[name=partyName]").fill(name)
            page.get_by_text("Save register draft",exact=True).click()
            page.get_by_text("Revise register",exact=True).wait_for()
        for page in (a,b):
            page.context.set_offline(False)
        for page in (a,b):
            page.locator(".related .riskStatus").filter(has_text="Conflict").wait_for(timeout=25000)
            assert page.locator(".related article").count()==2
        a.locator(".related article").filter(has_text="West Supplies").get_by_text("Use this register").click()
        a.locator("[name=resolution]").fill("Included both suppliers")
        a.get_by_text("Add party",exact=True).click()
        a.locator("[name=partyName]").fill("Eastern Services")
        a.get_by_text("Save register draft",exact=True).click()
        b.locator(".related .riskStatus").filter(has_text="Draft").wait_for(timeout=25000)
        assert b.locator(".related article .partyLine").count()==2
        print("Two offline related party registers reconciled with both suppliers.")
        for page,auditor in ((a,"Banksia Audit"),(b,"Eastern Audit")):
            page.context.set_offline(True)
            page.get_by_role("button", name="Representations",exact=True).click()
            page.get_by_text("Prepare letter",exact=True).click()
            page.locator("[name=auditor]").fill(auditor)
            page.get_by_text("Save letter draft",exact=True).click()
            page.get_by_text("Revise letter",exact=True).wait_for()
        for page in (a,b):
            page.context.set_offline(False)
        for page in (a,b):
            page.locator(".reps .riskStatus").filter(has_text="Conflict").wait_for(timeout=25000)
            assert page.locator(".reps article").count()==2
        a.locator(".reps article").filter(has_text="Banksia Audit").get_by_text("Use this version").click()
        a.locator("[name=resolution]").fill("Checked both addresses")
        a.locator("[name=auditor]").fill("Banksia Audit Group")
        a.get_by_text("Save letter draft",exact=True).click()
        b.locator(".reps article").get_by_text("Banksia Audit Group",exact=False).wait_for(timeout=25000)
        assert b.locator(".reps .riskStatus").inner_text()=="Draft"
        print("Offline representation letters reconciled and synced.")
        for page,framework in ((a,"Permit register"),(b,"Licence register")):
            page.context.set_offline(True)
            page.get_by_role("button", name="Laws and regulations",exact=True).click()
            page.get_by_text("Start assessment",exact=True).click()
            page.locator("[name=framework]").fill(framework)
            page.get_by_text("Save assessment draft",exact=True).click()
            page.get_by_text("Revise assessment",exact=True).wait_for()
        for page in (a,b):
            page.context.set_offline(False)
        for page in (a,b):
            page.locator(".laws .riskStatus").filter(has_text="Conflict").wait_for(timeout=25000)
            assert page.locator(".laws article").count()==2
        a.locator(".laws article").filter(has_text="Permit register").get_by_text("Use this version").click()
        a.locator("[name=resolution]").fill("Checked both frameworks")
        a.locator("[name=framework]").fill("Permits and licences")
        a.get_by_text("Save assessment draft",exact=True).click()
        b.locator(".laws article").get_by_text("Permits and licences",exact=False).wait_for(timeout=25000)
        assert b.locator(".laws .riskStatus").inner_text()=="Draft"
        print("Offline laws registers reconciled and synced.")
        for page,enquiries in ((a,"Enquired of directors"),(b,"Enquired of management")):
            page.context.set_offline(True)
            page.get_by_role("button", name="Litigation and claims",exact=True).click()
            page.get_by_text("Start claims register",exact=True).click()
            page.locator("[name=enquiries]").fill(enquiries)
            page.get_by_text("Save claims draft",exact=True).click()
            page.get_by_text("Revise claims",exact=True).wait_for()
        for page in (a,b):
            page.context.set_offline(False)
        for page in (a,b):
            page.locator(".claims .riskStatus").filter(has_text="Conflict").wait_for(timeout=25000)
            assert page.locator(".claims article").count()==2
        a.locator(".claims article").filter(has_text="Enquired of directors").get_by_text("Use this version").click()
        a.locator("[name=resolution]").fill("Retained both enquiries")
        a.locator("[name=enquiries]").fill("Enquired of both directors and management")
        a.get_by_text("Save claims draft",exact=True).click()
        b.locator(".claims article").get_by_text("Enquired of both directors and management",exact=False).wait_for(timeout=25000)
        assert b.locator(".claims .riskStatus").inner_text()=="Draft"
        print("Offline claims registers reconciled and synced.")
        for page,recipients in ((a,"Audit committee"),(b,"Board chair")):
            page.context.set_offline(True)
            page.get_by_role("button", name="Governance",exact=True).click()
            page.get_by_text("Start governance register",exact=True).click()
            page.locator("[name=recipients]").fill(recipients)
            page.get_by_text("Save governance draft",exact=True).click()
            page.get_by_text("Revise governance",exact=True).wait_for()
        for page in (a,b):
            page.context.set_offline(False)
        for page in (a,b):
            page.locator(".governance .riskStatus").filter(has_text="Conflict").wait_for(timeout=25000)
            assert page.locator(".governance article").count()==2
        a.locator(".governance article").filter(has_text="Audit committee").get_by_text("Use this version").click()
        a.locator("[name=resolution]").fill("Retained both recipients")
        a.locator("[name=recipients]").fill("Committee and board chair")
        a.get_by_text("Save governance draft",exact=True).click()
        b.locator(".governance article").get_by_text("Committee and board chair",exact=False).wait_for(timeout=25000)
        assert b.locator(".governance .riskStatus").inner_text()=="Draft"
        print("Offline governance registers reconciled and synced.")
        for title,start,kind in (("Service organisations","Start service register","services"),
                                 ("Analytical procedures","Start analytical procedures","procedures")):
            root="."+kind
            for page,position in ((a,"East division"),(b,"West division")):
                page.context.set_offline(True)
                page.get_by_role("button",name=title,exact=True).click()
                page.get_by_text(start,exact=True).click()
                page.locator("[name=conclusion]").fill(position)
                page.get_by_text("Save draft",exact=True).click()
                page.locator(root+" .riskStatus").filter(has_text="Draft").wait_for()
            for page in (a,b):
                page.context.set_offline(False)
            for page in (a,b):
                page.locator(root+" .riskStatus").filter(has_text="Conflict").wait_for(timeout=25000)
                assert page.locator(root+" article").count()==2
            a.locator(root+" article").filter(has_text="East division").get_by_text("Use this version").click()
            a.locator("[name=resolution]").fill("Included both divisions")
            a.locator("[name=conclusion]").fill("East and West divisions")
            a.get_by_text("Save draft",exact=True).click()
            b.locator(root+" article").get_by_text("East and West divisions",exact=True).wait_for(timeout=25000)
            assert b.locator(root+" .riskStatus").inner_text()=="Draft"
            print(title,"reconciled and synced.")
    finally:
        server.terminate()
        server.wait()
        browser.close()

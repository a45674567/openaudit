"""Standalone Python 3.10+ reader and writer for OpenAudit snapshots.

The standard library is sufficient for structural and integrity checks. Use the
published JSON Schemas and Node validator for additional semantic validation.
"""
import argparse
from datetime import datetime
from hashlib import sha256
import json
import re
import unicodedata
from pathlib import Path
from uuid import UUID, uuid4
from zipfile import ZipFile, ZIP_STORED

SECTIONS = {
    'eng':'engagement.json', 'plan':'planning/strategy.json',
    'threshold':'planning/materiality.json', 'row':'financials/transactions.json',
    'batch':'financials/imports.json', 'ledger':'financials/ledgers.json', 'balance':'financials/trial-balances.json',
    'doc':'evidence/index.json', 'decision':'evidence/decisions.json',
    'letter':'confirmations/requests.json', 'confirmation':'confirmations/outcomes.json',
    'quality':'reviews/quality.json', 'filing':'archive/filing.json',
    'services':'planning/services.json', 'procedures':'workpapers/analytical-procedures.json',
    'governance':'reporting/governance.json',
    'claims':'workpapers/claims.json',
    'laws':'planning/laws.json',
    'representations':'reporting/representations.json',
    'related':'planning/related-parties.json',
    'group':'group/audit.json',
    'estimate':'workpapers/estimates.json',
    'report':'reporting/drafts.json',
    'closing':'reporting/finalisation.json',
    'register':'financials/misstatements.json',
    'lead':'financials/lead-schedules.json',
    'risk':'planning/risks.json', 'paper':'workpapers/index.json', 'review':'reviews/approvals.json',
    'note':'reviews/comments.json', 'resolution':'reviews/resolutions.json',
    'evaluation':'sampling/evaluations.json', 'sample':'sampling/index.json', 'checkpoint':'reporting/assessments.json',
}
LIMIT = 200_000_000


def encode(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()


def index(events):
    result = {}
    for event in events:
        path = SECTIONS[event['payload']['kind']]
        result.setdefault(path, []).append(event['id'])
    return result


def has_annual(events):
    return any((p['kind']=='report' and 'otherInformation' in p) or
               (p['kind']=='doc' and p['value'].get('annualPages')) for p in (e['payload'] for e in events))


def check_annual(p, lookup):
    a=p['otherInformation']
    docs=a['documents']
    checks=[c for d in docs for c in d['checks']]
    if (len(docs)>50 or len(docs)!=len({d['id'] for d in docs}) or len(checks)>500
            or len(checks)!=len({c['id'] for c in checks})):
        raise ValueError('Invalid annual report documents or comparisons')
    if p['ready']:
        if not docs or not a['arrangements'].strip() or not a['conclusion'].strip():
            raise ValueError('Incomplete annual report review')
        if p['opinion'] in ('Qualified','Adverse') and not a['modification'].strip():
            raise ValueError('Assess the impact of the modified opinion')
        if a['mandated'] and not a['legalBasis'].strip():
            raise ValueError('Missing legislative basis')
        if 'governanceRevision' in p and a['listed']!=lookup[p['governanceRevision']]['payload']['listed']:
            raise ValueError('Inconsistent listed status')
    for d in docs:
        if d['doc']:
            pdf=lookup[d['doc']]['payload']
            if pdf['kind']!='doc' or not pdf['value'].get('annualPages') or any(
                    c['page'] is not None and not 1<=c['page']<=pdf['value']['annualPages'] for c in d['checks']):
                raise ValueError('Invalid annual report PDF or page')
        if not p['ready']:
            continue
        if not d['title'].strip():
            raise ValueError('Missing document title')
        if not d['received']:
            if (d['doc'] or d['reference'] or d['checks'] or d['outcome']!='Pending' or not d['owner'].strip()
                    or not d['due'] or d['due']<=p['reportDate'] or not d['request'].strip()):
                raise ValueError('Invalid expected annual report document')
            continue
        if (d['received']>p['reportDate'] or not (d['doc'] or d['reference'].strip()) or
                not d['work'].strip() or not d['knowledge'].strip() or d['outcome']=='Pending'):
            raise ValueError('Incomplete final document review')
        if d['outcome']!='Consistent' and not d['investigation'].strip():
            raise ValueError('Missing investigation')
        if d['outcome']=='Uncorrected other information' and not all(
                d[k].strip() for k in ('escalation','correction','description','response')):
            raise ValueError('Unresolved other information misstatement')


def has_kam(events):
    return any(p['kind']=='report' and 'kam' in p for p in (e['payload'] for e in events))


def check_kam(p, governance):
    k=p['kam']
    items=k['candidates']
    if len(items)>100 or len({c['id'] for c in items})!=len(items):
        raise ValueError('Invalid key audit matter list')
    sent={c['id']:c['sent'] for c in governance.get('communications',[])
          if c['audience']=='Governance' and c['sent']}
    final=sent.get(k['notice'])
    if k['notice'] and (not final or (p['reportDate'] and final>p['reportDate'])):
        raise ValueError('Invalid determination communication')
    for c in items:
        source=sent.get(c['source'])
        if c['source'] and (not source or (final and source>final)):
            raise ValueError('Invalid matter communication')
    if not p['ready']:
        return
    if (not k['basis'].strip() or not k['conclusion'].strip()
            or (k['mandate']=='Listed entity' and not governance.get('listed'))
            or (k['mandate']=='Voluntary' and governance.get('listed'))):
        raise ValueError('Check ASA 701 basis and conclusion')
    if p['opinion']=='Disclaimer' and k['mandate']!='Law or regulation':
        return
    if not final or not all(k[field].strip() for field in ('risks','judgements','events','record')):
        raise ValueError('Incomplete key audit matter determination')
    for c in items:
        if not c['source'] or c['outcome']=='Undecided' or not all(
                c[field].strip() for field in ('title','reasoning','attention')):
            raise ValueError('Missing key audit matter decision')
        if c['outcome']=='Describe in report' and not all(c[field].strip() for field in ('why','how','disclosure')):
            raise ValueError('Missing report description')
        if c['outcome'] in ('Disclosure prohibited','Exceptional omission') and not c['restriction'].strip():
            raise ValueError('Missing omission basis')
        if c['outcome']=='Exceptional omission' and c['publicStatus']!='Not disclosed':
            raise ValueError('Check public disclosure')


def has_contracts(events):
    return any((p['kind']=='doc' and 'contractPages' in p['value']) or
               (p['kind'] in ('claims','laws') and 'contracts' in p)
               for p in (e['payload'] for e in events))


def check_contracts(p, lookup):
    if p['kind']=='doc' and 'contractPages' in p['value']:
        v=p['value']
        if type(v['contractPages']) is not int or not 1<=v['contractPages']<=100000 or any(
                key in v for key in ('request','confirmationPages','claimPages','representationPages',
                                     'communicationPages','annualPages','servicePages')):
            raise ValueError('Invalid contract document')
    if p['kind'] not in ('laws','claims') or 'contracts' not in p:
        return
    if not 1<=len(p['contracts'])<=100:
        raise ValueError('Invalid contract count')
    for f in p['contracts']:
        doc=lookup[f['doc']]['payload']
        b=f['region']
        if (doc['kind']!='doc' or doc['value']['hash']!=f['hash'] or type(b['page']) is not int
                or not 1<=b['page']<=doc['value'].get('contractPages',0)
                or type(f['paragraph']) is not int or f['paragraph']<1
                or not (b['x']>=0 and b['y']>=0 and b['w']>0 and b['h']>0
                        and b['x']+b['w']<=1.00001 and b['y']+b['h']<=1.00001)
                or not all(0<len(f[k].strip())<=4000 for k in ('quote','reason'))
                or f['topic'] not in ('Debt covenants','Related parties','Termination and renewal',
                    'Litigation and indemnities','Regulatory obligations','Subsequent events',
                    'Estimates and contingent payments','Guarantees and commitments')):
            raise ValueError('Invalid contract evidence')
        k,ref=f['kind'],f['link']
        if not ((k=='register' and ref is None)
                or (k=='claim' and p['kind']=='claims' and any(m['id']==ref for m in p['matters']))
                or (k=='obligation' and p['kind']=='laws' and any(m['id']==ref for m in p['obligations']))
                or (k in ('risk','paper') and lookup[ref]['payload']['kind']==k)):
            raise ValueError('Invalid contract link')


def has_procedures(events):
    return any(p['kind'] in ('services','procedures')
               or (p['kind']=='doc' and p['value'].get('servicePages'))
               or (p['kind']=='report' and ('services' in p or 'procedures' in p))
               for p in (e['payload'] for e in events))


def check_procedures(e, lookup):
    p = e['payload']
    services = p['kind']=='services'
    if not e['by'].strip():
        raise ValueError('Missing preparer')
    if (e['target']!=format(int(e['eng'][0],16)^(11 if services else 12),'x')+e['eng'][1:]
            or any(lookup[v]['payload']['kind']!=p['kind'] for v in e['parents'])
            or (len(e['parents'])>1 and not p['resolution'].strip())):
        raise ValueError('Invalid procedure history')
    if p['paper'] or p['ready']:
        work=lookup[p['paper']]['payload']
        if work['kind']!='paper' or not work['ready']:
            raise ValueError('Invalid procedure workpaper')
    rows=p['providers' if services else 'comparisons']
    if (len(set(v['id'] for v in rows))!=len(rows) or
            (p['ready'] and (not rows or not p['periodEnd'] or p['periodEnd']>p['reportDate']))):
        raise ValueError('Invalid procedure scope')
    if services:
        for v in rows:
            if v['doc']:
                doc=lookup[v['doc']]['payload']
                if doc['kind']!='doc' or not doc['value'].get('servicePages') or v['reportType']=='None':
                    raise ValueError('Missing service auditor report')
            if v['route']=='Type 2 report' and v['reportType']!='Type 2':
                raise ValueError('Invalid reliance on report')
            if v['reportType']=='Type 2' and p['ready']:
                if not v['start'] or not v['end'] or not p['periodStart'] or v['start']>v['end'] or (
                        (v['start']>p['periodStart'] or v['end']<p['periodEnd']) and not v['bridge'].strip()):
                    raise ValueError('Invalid testing coverage')
                if v['route']=='Type 2 report' and (v['end']<p['periodStart'] or v['start']>p['periodEnd']):
                    raise ValueError('No overlap with the audit period')
    elif p['ready']:
        if all(c['purpose']=='Substantive' for c in rows):
            raise ValueError('Missing overall review')
        for c in rows:
            amounts=[]
            for key in ('actual','expected','limit'):
                amount=c[key].strip()
                whole,_,fraction=amount.removeprefix('-').partition('.')
                if not re.fullmatch(r'-?[0-9]+(?:\.[0-9]{1,2})?',amount) or len(amount)>64:
                    raise ValueError('Invalid AUD amount')
                amounts.append(int(whole+fraction.ljust(2,'0'))*(-1 if amount.startswith('-') else 1))
            actual,expected,limit=amounts
            if limit<0 or ((abs(actual-expected)>limit or c['inconsistent']) and
                           (not c['enquiry'].strip() or not c['corroboration'].strip())):
                raise ValueError('Invalid threshold or missing investigation')


def has_governance(events):
    return any(p['kind']=='governance' or (p['kind']=='doc' and p['value'].get('communicationPages'))
               for p in (e['payload'] for e in events))


def has_claims(events):
    return any(p['kind']=='claims' or (p['kind']=='doc' and p['value'].get('claimPages'))
               for p in (e['payload'] for e in events))


def has_representations(events):
    return any(p['kind']=='representations' or (p['kind']=='doc' and p['value'].get('representationPages'))
               for p in (e['payload'] for e in events))


def check_receipts(events):
    """Check the membership of an accepted response independently of ZIP integrity."""
    groups = {}
    key = "org.openaudit.request-receipt"
    for event in events:
        if key not in event.get("extensions", {}):
            continue
        receipt = event["extensions"][key]
        payload = event["payload"]
        if (payload["kind"] != "doc" or payload["value"].get("request") != receipt["request"]
                or receipt["receivedBy"] != event["by"]):
            raise ValueError("Client receipt origin mismatch")
        if "acknowledgement" in receipt and receipt["acknowledgement"] != {
            "by": receipt["recipient"],
            "declaration": "I confirm these synthetic files are my response to this request."
        }:
            raise ValueError("Client acknowledgement mismatch")
        original, actual = groups.setdefault(receipt["submission"], (receipt, {}))
        doc = payload["value"]
        if original != receipt or doc["hash"] in actual:
            raise ValueError("Conflicting client receipts")
        actual[doc["hash"]] = doc["name"]
    for receipt, actual in groups.values():
        files = receipt["files"]
        if (not 1 <= len(files) <= 10 or len(files) != len(actual)
                or actual != {f["hash"]: f["name"] for f in files}):
            raise ValueError("Client attachments do not match the receipt")


def check_revisions(events):
    # Iterative traversal allows long histories and children before parents.
    from graphlib import TopologicalSorter, CycleError
    versioned = set("plan decision paper risk threshold balance lead register closing report quality "
                    "estimate group related representations laws claims services procedures governance "
                    "confirmation evaluation".split())
    by_id = {e["id"]: e for e in events}
    edges = {}
    unique = set()
    for e in events:
        parents, target, kind = e["parents"], e["target"], e["payload"]["kind"]
        if kind in {"eng", "row", "doc"}:
            if target in unique:
                raise ValueError("Duplicate evidence or source target")
            unique.add(target)
        if (not isinstance(parents, list) or len(set(parents)) != len(parents)
                or (parents and kind not in versioned)):
            raise ValueError("Invalid revision parents")
        for parent in parents:
            if (parent not in by_id or by_id[parent]["target"] != target
                    or by_id[parent]["payload"]["kind"] != kind):
                raise ValueError("Missing or unrelated parent")
        edges[e["id"]] = parents
    try:
        TopologicalSorter(edges).prepare()
    except CycleError as error:
        raise ValueError("Cyclic revision history") from error


def digital_cents(value):
    if not isinstance(value, str) or len(value) > 64 or not re.fullmatch(r"-?[0-9]+(?:[.][0-9]{1,2})?", value):
        raise ValueError("Invalid digital fact amount")
    whole, _, part = value.lstrip("-").partition(".")
    return (-1 if value.startswith("-") else 1) * int(whole + part.ljust(2, "0"))


def check_disclosure_returns(e, lookup):
    """Check historic references. Later retests only affect current readiness."""
    key = 'org.openaudit.disclosure'
    returned = 'org.openaudit.returned-accounts'

    def assessed(event):
        record = event.get('extensions', {}).get(key, {})
        if 'evidence' in record.get('assessment', {}):
            return record

    def name(text):
        return ' '.join(unicodedata.normalize('NFKC', text).split()).lower()

    def valid_review(review, source, others):
        r = review['payload']
        return (r['kind'] == 'review' and r['revision'] == source['id']
                and review['eng'] == source['eng'] and review['target'] == source['target']
                and source['payload']['kind'] == 'paper' and source['payload']['ready']
                and r['text'].strip() and name(review['by']) and name(source['by'])
                and name(review['by']) not in {name(x) for x in [source['by'], *others]}
                and datetime.fromisoformat(review['at'].replace('Z','+00:00')) >=
                    datetime.fromisoformat(source['at'].replace('Z','+00:00')))

    p = e['payload']
    if p['kind'] == 'review':
        source = lookup[p['revision']]
        record = assessed(source)
        if record and not valid_review(e, source, [
                record['preparer'], record['assessment']['evidence']['accountsBy']]):
            raise ValueError('Invalid disclosure reviewer')
    parents = [assessed(lookup[i]) for i in e['parents']] if p['kind'] == 'paper' else []
    d = assessed(e)
    if d is None:
        if any(parents):
            raise ValueError('Detached disclosure record')
        return
    refs = d['assessment']['evidence']
    if (p['kind'] != 'paper' or returned in e['extensions']
            or d['assessment']['edition'] != 'AU-1' or len(d['items']) != 21
            or set(refs) != {'accountsBy', 'returns'} or not name(refs['accountsBy'])
            or not name(d['preparer']) or not isinstance(refs['returns'], list)
            or len(refs['returns']) > 500
            or any(parent and parent['template'] != d['template'] for parent in parents)
            or (d not in parents and name(e['by']) != name(d['preparer']))):
        raise ValueError('Invalid disclosure reassessment')
    report = lookup[d['report']]['payload']
    if report['kind'] != 'report' or not report['ready']:
        raise ValueError('Invalid disclosure reporting revision')
    ids = [report['balance'], report['lead']] + ([report['register']] if report.get('register') else [])
    if e['extensions'].get('org.openaudit.financial-source') != ids:
        raise ValueError('Invalid disclosure financial sources')
    targets = {e['target']}
    for ref in refs['returns']:
        source = lookup.get(ref.get('revision'))
        review = lookup.get(ref.get('review'))
        record = source and source.get('extensions', {}).get(returned)
        if (set(ref) != {'revision', 'review', 'topic', 'conclusion'}
                or not record or not review or source['eng'] != e['eng'] or source['target'] in targets
                or type(ref['topic']) != int or not 1 <= ref['topic'] <= 21
                or not isinstance(ref['conclusion'], str) or not 1 <= len(ref['conclusion'].strip()) <= 1000
                or record['report'] != d['report'] or record['template'] != d['template']
                or any(not f['explanation'].strip() for f in record['findings'])
                or source['extensions'].get('org.openaudit.financial-source') != ids
                or not valid_review(review, source, [record['checkedBy']])):
            raise ValueError('Invalid disclosure return reference')
        targets.add(source['target'])


def check_word_return(e, lookup, reviewed):
    key = 'org.openaudit.returned-accounts'

    def word(event):
        data = event.get('extensions', {}).get(key)
        return data if isinstance(data, dict) and 'word' in data else None

    def author(text):
        return ' '.join(unicodedata.normalize('NFKC', text).split()).lower()

    p = e['payload']
    if p['kind'] == 'review':
        source = lookup[p['revision']]
        checked = word(source)
        if checked is not None and (
                not source['payload']['ready'] or not p['text'].strip()
                or e['target'] != source['target'] or e['eng'] != source['eng']
                or not author(e['by']) or author(e['by']) in
                (author(source['by']), author(checked['checkedBy']))):
            raise ValueError('Invalid Word reviewer')
    data = word(e)
    parents = [lookup[i] for i in e['parents']] if p['kind'] == 'paper' else []
    if data is None:
        if any(word(v) is not None for v in parents):
            raise ValueError('Detached Word record')
        return
    required = {'word', 'preparation', 'file', 'checkedBy', 'template', 'report',
                'checks', 'findings', 'cleared', 'previous', 'restart'}
    if (set(data) != required or p['kind'] != 'paper' or not author(data['checkedBy'])
            or not data['file'].lower().endswith('.docx') or type(data['restart']) is not bool
            or type(data['checks']) is not int or data['checks'] <= 0
            or data['report'] not in reviewed
            or not all(re.fullmatch('[0-9a-f]{64}', data[k]) for k in ('word', 'preparation'))
            or not all(isinstance(data[k], list) and len(data[k]) <= 500 for k in ('findings', 'cleared'))
            or len(data['findings']) > data['checks']):
        raise ValueError('Invalid Word comparison')
    report = lookup[data['report']]['payload']
    if report['kind'] != 'report' or not report['ready']:
        raise ValueError('Invalid Word report')
    ids = [report['balance'], report['lead']] + ([report['register']] if report.get('register') else [])
    if e['extensions'].get('org.openaudit.financial-source') != ids:
        raise ValueError('Wrong Word financial revisions')
    locations = set()
    for f in data['findings'] + data['cleared']:
        if (set(f) != {'cell','check','label','expected','observed','explanation'}
                or not all(isinstance(s, str) for s in f.values())
                or f['check'] != 'Word comparison' or f['expected'] == f['observed']
                or not re.fullmatch(r'Word!(?:P[1-9]\d{0,5}|T[1-9]\d{0,5}R[1-9]\d{0,5}C[1-9]\d?)', f['cell'])
                or f['cell'] in locations):
            raise ValueError('Invalid Word difference')
        locations.add(f['cell'])
    if p['ready'] and any(not f['explanation'].strip() for f in data['findings']):
        raise ValueError('Unresolved Word comparison')
    if any(word(v) == data and v['target'] == e['target'] for v in parents):
        return
    prior = data['previous']
    if (p['ready'] or author(e['by']) != author(data['checkedBy'])
            or e['parents'] != ([] if prior is None else [prior]) or prior == e['id']):
        raise ValueError('Invalid Word history')
    restart, cleared = False, []
    if prior is not None:
        before = word(lookup[prior])
        if (not before or before['template'] != data['template']
                or lookup[prior]['target'] != e['target']):
            raise ValueError('Different Word workpaper')
        restart = any(before[k] != data[k] for k in ('report', 'preparation'))
        if not restart:
            current = {f['cell'] for f in data['findings']}
            cleared = [f for f in before['findings'] if f['cell'] not in current]
    if data['restart'] != restart or data['cleared'] != cleared:
        raise ValueError('Invalid Word retest')


def check_specialist(e, lookup):
    """Recompute exceptions independently with integer decimal scaling."""
    key = 'org.openaudit.specialist'
    replay = 'org.openaudit.specialist-replay'

    def require(ok):
        if not ok:
            raise ValueError('Invalid specialist assessment or replay')

    def named(text):
        return ' '.join(unicodedata.normalize('NFKC', text).split()).lower()

    def units(s, precision, digits=15):
        require(isinstance(s, str) and re.fullmatch(
            r'[0-9]{1,%d}(?:\.[0-9]{1,%d})?' % (digits, precision), s))
        whole, _, fraction = s.partition('.')
        return int(whole + fraction.ljust(precision, '0'))

    def record(event):
        return event.get('extensions', {}).get(key, {})

    def counts(d):
        practice = d['practice']
        require(practice in ['SMSF', 'Review engagement', 'Agreed-upon procedures',
                             'Internal audit', 'Sustainability'])
        flags, seen = set(), set()
        require(isinstance(d['rows'], list) and 1 <= len(d['rows']) <= 5000)
        for r in d['rows']:
            ref = r['reference'].strip()
            require(ref and ref != '[formula]' and ref not in seen)
            seen.add(ref)
            q, rate = units(r['quantity'], 8), units(r['rate'], 8)
            actual = units(r['observed'], 2, 16)
            minimum = practice in ['Internal audit', 'SMSF']
            if minimum:
                require(rate <= 10**8)
            if practice == 'Internal audit':
                require(q % 10**8 == actual % 100 == 0 and actual * 10**6 <= q)
                expected = ((q * rate + 10**16 - 1) // 10**16) * 100
            else:
                expected = (q * rate + 5 * 10**13) // 10**14
            if actual < expected or (not minimum and actual != expected):
                flags.add(ref)
        f = d['followUp']
        require(set(f) == {'by', 'previous', 'context', 'answers'} and named(f['by']))
        require(isinstance(f['answers'], list) and isinstance(f['context'], str))
        pending = flags.copy()
        escalated = 0
        for a in f['answers']:
            ref = a['reference'].strip()
            require(ref in pending and a['outcome'] in ['Explained', 'Escalated']
                    and a['evidence'].strip() and a['reason'].strip())
            pending.remove(ref)
            escalated += a['outcome'] == 'Escalated'
        return pending, dict(hash=d['hash'], practice=practice, count=len(seen),
                             flagged=len(flags), escalated=escalated)

    p, ext = e['payload'], e.get('extensions', {})
    source = lookup.get(p.get('revision')) if p['kind'] == 'review' else None
    if replay in ext or (source and 'followUp' in record(source)):
        require(source and 'followUp' in record(source) and replay in ext)
        original = record(source)
        pending, receipt = counts(original)
        require(not pending and ext[replay] == receipt and source['payload']['ready']
                and all(type(ext[replay][k]) is int for k in ('count', 'flagged', 'escalated'))
                and source['eng'] == e['eng'] and source['target'] == e['target']
                and p['text'].strip() and named(e['by']) and named(e['by']) not in
                (named(source['by']), named(original['followUp']['by']))
                and datetime.fromisoformat(e['at'].replace('Z', '+00:00')) >=
                datetime.fromisoformat(source['at'].replace('Z', '+00:00')))
    parents = [lookup[i] for i in e['parents']] if p['kind'] == 'paper' else []
    d = record(e)
    if 'followUp' not in d:
        require(not any('followUp' in record(v) for v in parents))
        return
    require(p['kind'] == 'paper' and re.fullmatch('[a-f0-9]{64}', d['hash']))
    f = d['followUp']
    pending, _ = counts(d)
    require(not p['ready'] or (not pending and f['context'].strip()))
    require(all(v['target'] == e['target'] and v['eng'] == e['eng'] and
                record(v).get('practice') == d['practice'] for v in parents))
    if not any(record(v) == d for v in parents):
        require(not p['ready'] and named(e['by']) == named(f['by']) and
                ((not parents and f['previous'] is None) or
                 (len(parents) == 1 and parents[0]['id'] == f['previous'] != e['id'])))


def check_comparatives(e, lookup, reviewed):
    work = 'org.openaudit.comparative-review'
    replay = 'org.openaudit.comparative-replay'
    fields = {'report', 'prior', 'snapshot', 'comparison', 'schedule', 'changes'}

    def name(text):
        return " ".join(unicodedata.normalize("NFKC", text).split()).lower()
    def record(event):
        return event.get('extensions', {}).get(work)

    ext, p = e.get('extensions', {}), e['payload']
    original = lookup[p['revision']] if p['kind'] == 'review' else None
    checked = record(original) if original else None
    if checked is not None or replay in ext:
        if (not checked or not original['payload']['ready'] or not p['text'].strip()
                or not name(e['by']) or name(e['by']) in (name(checked['checkedBy']), name(original['by']))
                or e['target'] != original['target'] or e['eng'] != original['eng']
                or ext.get(replay) != {k: checked[k] for k in fields}
                or type(ext[replay]['changes']) is not int):
            raise ValueError('Invalid comparative replay or reviewer')
    parents = [lookup[i] for i in e['parents']] if p['kind'] == 'paper' else []
    if work not in ext:
        if any(record(parent) for parent in parents):
            raise ValueError('Detached comparative workpaper')
        return
    data = record(e)
    if (p['kind'] != 'paper' or 'org.openaudit.digital-review' in ext
            or not isinstance(data, dict) or set(data) != fields | {'checkedBy', 'previous'}
            or data['report'] not in reviewed or data['prior'] == data['report']
            or str(UUID(data['prior'])) != data['prior'].lower()
            or not name(e['by']) or not name(data['checkedBy'])
            or type(data['changes']) is not int or not 0 <= data['changes'] <= 500
            or not all(re.fullmatch('[0-9a-f]{64}', data[k]) for k in ('snapshot', 'comparison', 'schedule'))):
        raise ValueError('Invalid comparative check')
    report = lookup[data['report']]['payload']
    if report['kind'] != 'report' or not report['ready']:
        raise ValueError('Invalid comparative report')
    ids = [report['balance'], report['lead']] + ([report['register']] if report.get('register') else [])
    if ext.get('org.openaudit.financial-source') != ids:
        raise ValueError('Wrong comparative financial revisions')
    if not any(record(v) == data for v in parents):
        prior = data['previous']
        if (p['ready'] or name(e['by']) != name(data['checkedBy'])
                or e['parents'] != ([] if prior is None else [prior])
                or (prior is not None and not record(lookup[prior]))):
            raise ValueError('Invalid comparative check history')


def check_digital(e, lookup, reviewed):
    key = 'org.openaudit.digital-review'
    def name(s):
        return " ".join(unicodedata.normalize("NFKC", s).split()).lower()
    def record(event):
        return event.get('extensions', {}).get(key)
    p = e['payload']
    if p['kind'] == 'review':
        source = lookup[p['revision']]
        check = record(source)
        if check and (not source['payload']['ready'] or not p['text'].strip() or not name(e['by'])
                      or e['target'] != source['target']
                      or name(e['by']) in (name(source['by']), name(check['checkedBy']))):
            raise ValueError('Independent digital review required')
    data = record(e)
    parents = [lookup[v] for v in e['parents']] if p['kind'] == 'paper' else []
    if key not in e.get('extensions', {}):
        if any(record(v) for v in parents):
            raise ValueError('Detached digital workpaper')
        return
    if (p['kind'] != 'paper' or not isinstance(data, dict)
            or data['report'] not in reviewed or not name(data['checkedBy'])
            or not all(re.fullmatch('[0-9a-f]{64}', data[k]) for k in ('taxonomyHash', 'instanceHash'))):
        raise ValueError('Invalid digital workpaper')
    report = lookup[data['report']]['payload']
    if report['kind'] != 'report' or not report['ready']:
        raise ValueError('Invalid digital report')
    basis = [report['balance'], report['lead']]
    if report.get('register'):
        basis.append(report['register'])
    if e['extensions'].get('org.openaudit.financial-source') != basis:
        raise ValueError('Wrong digital financial revisions')
    if not any(record(v) == data for v in parents):
        prior = data['previous']
        if (p['ready'] or name(e['by']) != name(data['checkedBy'])
                or e['parents'] != ([] if prior is None else [prior])
                or (prior is not None and not record(lookup[prior]))):
            raise ValueError('Invalid digital comparison history')
    rows = data['rows']
    if not isinstance(rows, list) or not 2 <= len(rows) <= 2000 or len(rows) % 2:
        raise ValueError('Invalid digital row count')
    for i, r in enumerate(rows):
        period = 'Prior' if i % 2 else 'Current'
        mode = 'Instant' if r['statement'] == 'Financial position' else 'Duration'
        delta = digital_cents(r['observed']) - digital_cents(r['expected'])
        if (r['concept'] != 'Line' + str(1+i//2) or r['period'] != period
                or r['periodType'] != mode or r['context'] != period + mode
                or (i % 2 and any(r[k] != rows[i-1][k] for k in ('label', 'statement', 'note')))
                or digital_cents(r['difference']) != delta or len(r['explanation']) > 500
                or (delta and p['ready'] and not r['explanation'].strip())
                or (not delta and r['explanation'].strip())):
            raise ValueError('Invalid digital fact or unresolved explanation')


def check_returns(e, lookup):
    p = e['payload']
    key = 'org.openaudit.component-recheck'
    if key in e.get('extensions', {}):
        detail = e['extensions'][key]
        if (p['kind'] != 'group' or e['by'] != 'Component return check'
                or len(e['parents']) != 1 or not isinstance(detail, dict)
                or set(detail) != {'version', 'codes'} or type(detail['version']) is not int
                or detail['version'] != 1):
            raise ValueError('Invalid component reassessment')
        parent = lookup[e['parents'][0]]
        prior = parent['payload']
        codes = detail['codes']
        if (parent['target'] != e['target'] or prior['kind'] != 'group'
                or not isinstance(codes, list) or not 1 <= len(codes) <= 100
                or not all(isinstance(c, str) for c in codes)
                or len(set(codes)) != len(codes)
                or not set(codes) <= {c['code'] for c in prior['components'] if c['data']}):
            raise ValueError('Invalid component references')
        rows = [dict(c, data=None, received=None, paper=None, review='', findings='')
                if c['code'] in codes else c for c in prior['components']]
        expected = dict(prior, ready=False, conclusion='', resolution='', components=rows)
        if p != expected:
            raise ValueError('Unexpected changes in component reassessment')
    if p['kind'] != 'group':
        return
    for c in p['components']:
        data = c['data']
        if not data or 'snapshot' not in data:
            continue
        ref = data['snapshot']
        if (not isinstance(ref, dict) or set(ref) != {'workspace', 'revision', 'review', 'period'}
                or not isinstance(ref['period'], str) or not 1 <= len(ref['period'].strip()) <= 160
                or any(not isinstance(v, str) or str(UUID(v)) != v.lower()
                       for v in [ref['workspace'], ref['revision'], ref['review']])):
            raise ValueError('Invalid component snapshot')
        label = ' · '.join(['Reviewed component', c['code'], ref['period'], ref['workspace'],
                            'balance ' + ref['revision'], 'review ' + ref['review']])
        if data['source'] != label:
            raise ValueError('Invalid component source label')


def check(engagement, events, blobs):
    check_receipts(events)
    if not events or len({e['id'] for e in events}) != len(events):
        raise ValueError('Empty or duplicate events')
    check_revisions(events)
    required = {}
    roots = []
    ledgers = {e['id']:e['payload']['hash'] for e in events if e['payload']['kind']=='ledger'}
    lookup = {e['id']:e for e in events}
    reviewed = {v['payload']['revision'] for v in events if v['payload']['kind'] == 'review'}
    checks = [e for e in events if e['payload']['kind']=='filing']
    chain = {e['payload']['previous']:e for e in checks}
    if len(chain)!=len(checks):
        raise ValueError('Competing file records')
    previous, day, pending, locked = None, '', None, False
    while chain:
        entry = chain.pop(previous, None)
        if not entry or entry['parents'] or entry['target']!=engagement:
            raise ValueError('Broken filing chain')
        p = entry['payload']
        record = p['record']
        stage = record['stage']
        if p['date'] < day or (stage=='Report')!=(previous is None):
            raise ValueError('Invalid filing chronology')
        if stage=='Report':
            opening = format(int(engagement[0],16)^1,'x')+engagement[1:]
            if entry['id']!=opening or any(lookup[record[k]]['payload']['kind']!=v for k,v in
                    [('clearance','quality'),('report','report'),('checkpoint','checkpoint')]):
                raise ValueError('Invalid filing basis')
            if lookup[record['report']]['payload']['reportDate']!=p['date']:
                raise ValueError('Report date mismatch')
        elif stage=='Assembly':
            if pending or locked:
                raise ValueError('Premature or duplicate assembly')
            locked = True
        elif stage=='Addendum':
            if pending or record['source'] not in lookup:
                raise ValueError('Invalid addendum')
            pending = entry
        elif stage=='Review':
            if not pending or record['addition']!=pending['id'] or pending['by'].strip().casefold()==entry['by'].strip().casefold():
                raise ValueError('Invalid addendum review')
            pending = None
        elif stage!='Retention':
            raise ValueError('Unknown filing action')
        previous, day = entry['id'], p['date']
    for e in events:
        if e['eng'] != engagement:
            raise ValueError('Foreign engagement')
        p = e['payload']
        check_contracts(p, lookup)
        check_returns(e, lookup)
        check_digital(e, lookup, reviewed)
        check_comparatives(e, lookup, reviewed)
        check_word_return(e, lookup, reviewed)
        check_disclosure_returns(e, lookup)
        check_specialist(e, lookup)
        if p['kind'] == 'eng':
            roots.append(e['target'])
        if p['kind']=='balance' and ledgers.get(e['target'])!=p['ledgerHash']:
            raise ValueError('Invalid linked ledger')
        if p['kind']=='confirmation':
            letter = lookup[e['target']]['payload']
            if letter['kind']!='letter':
                raise ValueError('Invalid confirmation request')
            if p['paper']:
                paper = lookup[p['paper']]['payload']
                if paper['kind']!='paper' or not paper['ready']:
                    raise ValueError('Invalid confirmation workpaper')
            for ref in p['evidence']:
                doc = lookup[ref['revision']]['payload']
                if (doc['kind']!='doc' or not 1<=ref['page']<=doc['value'].get('confirmationPages',0)
                        or (ref['role']=='Direct reply' and doc['value'].get('request'))):
                    raise ValueError('Invalid confirmation evidence')
            if p['ready'] and p['outcome']=='Direct reply':
                if (not any(r['role']=='Direct reply' for r in p['evidence']) or
                        int(p['confirmed'])-int(letter['book'])!=sum(int(r['amount']) for r in p['reconciliation'])):
                    raise ValueError('Missing reply or unexplained difference')
        if p['kind']=='quality':
            q=p['record']
            if e['target']!=format(int(engagement[0],16)^2,'x')+engagement[1:]:
                raise ValueError('Invalid quality target')
            if any(lookup[v]['payload']['kind']!='quality' for v in e['parents']):
                raise ValueError('Invalid quality parent')
            if q['stage']!='Plan':
                plan=lookup[q['plan']]
                if plan['payload']['kind']!='quality' or plan['payload']['record']['stage']!='Plan' or len(e['parents'])!=1:
                    raise ValueError('Invalid quality plan')
                actor=plan['payload']['record']['reviewer'] if q['stage']=='Review' else plan['by']
                if actor.strip().casefold()!=e['by'].strip().casefold():
                    raise ValueError('Wrong quality actor')
            basis=q.get('basis',[])
            if basis!=sorted(set(basis)) or any(lookup[v]['payload']['kind'] in ('quality','checkpoint') for v in basis):
                raise ValueError('Invalid quality work basis')
            if q.get('report') and (q['report'] not in basis or lookup[q['report']]['payload']['kind']!='report'):
                raise ValueError('Invalid quality report')
            if any(j['source'] not in basis for j in q.get('judgements',[])):
                raise ValueError('Missing judgement source')
        if p['kind'] in ('services','procedures'):
            check_procedures(e,lookup)
        if p['kind']=='governance':
            if e['target']!=format(int(engagement[0],16)^10,'x')+engagement[1:] or any(
                    lookup[v]['payload']['kind']!='governance' for v in e['parents']):
                raise ValueError('Invalid governance register')
            if len(e['parents'])>1 and not p['resolution'].strip():
                raise ValueError('Missing reconciliation')
            if p['paper'] or p['ready']:
                work=lookup[p['paper']]['payload']
                if work['kind']!='paper' or not work['ready']:
                    raise ValueError('Invalid governance workpaper')
            defects={d['id']:d for d in p['deficiencies']}
            records=p['communications']
            if len(defects)!=len(p['deficiencies']) or len({c['id'] for c in records})!=len(records):
                raise ValueError('Duplicate deficiency or communication')
            for c in records:
                if (len(set(c['items']))!=len(c['items']) or not set(c['items'])<=defects.keys()
                        or len(set(c['topics']))!=len(c['topics'])):
                    raise ValueError('Invalid communication references')
                if c['audience']=='Management' and (c['topics'] or any(
                        defects[i]['management']!='Communicate' for i in c['items'])):
                    raise ValueError('Invalid management disclosure')
                if c['doc']:
                    doc=lookup[c['doc']]['payload']
                    if doc['kind']!='doc' or not doc['value'].get('communicationPages'):
                        raise ValueError('Invalid communication document')
                if c['channel']=='Oral' and (c['doc'] or c['copy']):
                    raise ValueError('Copy on oral communication')
                if p['ready'] and (not c['sent'] or not c['record'].strip() or
                        (c['channel']=='Written' and not (c['doc'] or c['copy'].strip()))):
                    raise ValueError('Missing delivery record')
            if p['ready']:
                for topic in ['Planning','Ethics and independence','Significant findings']:
                    written=topic=='Ethics and independence' or (topic=='Significant findings' and p['writtenFindings'])
                    if not any(c['audience']=='Governance' and topic in c['topics'] and
                               (not written or c['channel']=='Written') for c in records):
                        raise ValueError('Missing governance communication')
                for i,d in defects.items():
                    linked=[c for c in records if i in c['items']]
                    if d['rating'] in ('Significant','Significant in combination'):
                        written={c['audience'] for c in linked if c['channel']=='Written'}
                        if ('Governance' not in written or
                                (d['management']=='Communicate' and 'Management' not in written) or
                                d['management'] not in ('Communicate','Inappropriate')):
                            raise ValueError('Missing written communication')
                    if d['management']=='Communicate' and not any(c['audience']=='Management' for c in linked):
                        raise ValueError('Missing management communication')
        if p['kind']=='claims':
            if e['target']!=format(int(engagement[0],16)^9,'x')+engagement[1:] or any(
                    lookup[v]['payload']['kind']!='claims' for v in e['parents']):
                raise ValueError('Invalid claims register')
            if len(e['parents'])>1 and not p['resolution'].strip():
                raise ValueError('Missing reconciliation')
            if p['paper'] or p['ready']:
                work=lookup[p['paper']]['payload']
                if work['kind']!='paper' or not work['ready']:
                    raise ValueError('Invalid claims workpaper')
            if p['letter']:
                letter=lookup[p['letter']]['payload']
                if (letter['kind']!='representations' or not letter['ready'] or
                        not any(c['reference']=='ASA 502' for c in letter['clauses'][3:]) or
                        (p['ready'] and any(letter[k]!=p[k] for k in ('periodEnd','reportDate')))):
                    raise ValueError('Invalid ASA 502 letter')
            ids={m['id'] for m in p['matters']}
            if len(ids)!=len(p['matters']) or len({r['id'] for r in p['requests']})!=len(p['requests']):
                raise ValueError('Duplicate claim or enquiry')
            for r in p['requests']:
                if len(set(r['items']))!=len(r['items']) or not set(r['items'])<=ids:
                    raise ValueError('Invalid enquiry scope')
                if r['doc']:
                    doc=lookup[r['doc']]['payload']
                    if doc['kind']!='doc' or not 1<=r['page']<=doc['value'].get('claimPages',0):
                        raise ValueError('Invalid counsel response page')
                if p['ready']:
                    replied=r['outcome'] in ('Response received','Incomplete response')
                    if (r['outcome']=='Pending' or r['result']=='Unassessed' or replied!=bool(r['doc']) or
                            (replied and not (r['asAt']<=r['received']<=p['reportDate'] and r['sent']<=r['received']))):
                        raise ValueError('Incomplete counsel response')
            if p['ready']:
                external=[r for r in p['requests'] if r['route']=='External']
                if ((p['otherRisk'] and not external) or
                        (p['inHouse'] and not any(r['route']=='In-house' for r in p['requests'])) or
                        any(m['risk'] and not any(m['id'] in r['items'] for r in external) for m in p['matters'])):
                    raise ValueError('Missing counsel enquiry')
                if (not p['periodEnd']<=p['updateDate']<=p['reportDate'] or
                        any(r['sent'] and r['sent']>p['updateDate'] for r in p['requests'])):
                    raise ValueError('Invalid final enquiry date')
        if p['kind']=='laws':
            if e['target']!=format(int(engagement[0],16)^7,'x')+engagement[1:] or any(
                    lookup[v]['payload']['kind']!='laws' for v in e['parents']):
                raise ValueError('Invalid laws register')
            if len(e['parents'])>1 and not p['resolution'].strip():
                raise ValueError('Missing reconciliation')
            if p['paper'] or p['ready']:
                work=lookup[p['paper']]['payload']
                if work['kind']!='paper' or not work['ready']:
                    raise ValueError('Invalid laws workpaper')
            if p['letter']:
                letter=lookup[p['letter']]['payload']
                if (letter['kind']!='representations' or not letter['ready'] or
                        not any(c['reference']=='ASA 250' for c in letter['clauses'][3:]) or
                        (p['ready'] and any(letter[k]!=p[k] for k in ('periodEnd','reportDate')))):
                    raise ValueError('Invalid ASA 250 letter')
            ids={o['id'] for o in p['obligations']}
            if len(ids)!=len(p['obligations']) or (p['ready'] and not ids):
                raise ValueError('Invalid obligations')
            for m in p['matters']:
                if (m['obligation'] or p['ready']) and m['obligation'] not in ids:
                    raise ValueError('Missing obligation')
                if p['ready'] and (m['stage']=='Investigating' or m['effect']=='Unassessed' or
                                   m['external']=='Undecided' or m['governance']=='Undecided'):
                    raise ValueError('Incomplete investigation')
        if p['kind']=='representations':
            if e['target']!=format(int(engagement[0],16)^5,'x')+engagement[1:]:
                raise ValueError('Invalid representation target')
            if any(lookup[v]['payload']['kind']!='representations' for v in e['parents']):
                raise ValueError('Invalid representation parent')
            if p['paper'] or p['ready']:
                work=lookup[p['paper']]['payload']
                if work['kind']!='paper' or not work['ready']:
                    raise ValueError('Invalid representation workpaper')
            pages={}
            for source in p['sources']:
                doc=lookup[source['doc']]['payload']
                if doc['kind']!='doc' or not doc['value'].get('representationPages') or source['doc'] in pages:
                    raise ValueError('Invalid representation document')
                pages[source['doc']]=doc['value']['representationPages']
            if [c['reference'] for c in p['clauses'][:3]]!=['ASA 580.10','ASA 580.11(a)','ASA 580.11(b)']:
                raise ValueError('Missing core representations')
            for c in p['clauses']:
                if c['doc'] and not 1<=c['page']<=pages[c['doc']]:
                    raise ValueError('Invalid representation page')
                if p['ready'] and (c['status'] in ('Pending','Inconsistent') or
                                   (c['status']!='Not provided' and not c['doc'])):
                    raise ValueError('Unresolved representation')
        if p['kind']=='related':
            if e['target']!=format(int(engagement[0],16)^3,'x')+engagement[1:]:
                raise ValueError('Invalid related party target')
            if any(lookup[v]['payload']['kind']!='related' for v in e['parents']):
                raise ValueError('Invalid register parent')
            population=set(p['population'])
            if sorted(population)!=p['population'] or any(lookup[v]['payload']['kind']!='row' for v in population):
                raise ValueError('Invalid related party population')
            links={v['id']:v['via'] for v in p['parties']}
            if len(links)!=len(p['parties']):
                raise ValueError('Duplicate party ID')
            for party in links:
                seen=set()
                while party:
                    if party in seen:
                        raise ValueError('Circular relationship')
                    seen.add(party)
                    party=links[party]
            for v in p['tests']:
                if v['party'] not in links or (v['row'] and v['row'] not in population):
                    raise ValueError('Invalid related transaction')
                if v['risk']:
                    risk=lookup[v['risk']]['payload']
                    if risk['kind']!='risk' or not risk['ready'] or risk['retirement'] or risk['assessment']!='Significant':
                        raise ValueError('Invalid significant risk')
            for ref in [p['paper']]+[v['paper'] for v in p['tests']]:
                if ref and (lookup[ref]['payload']['kind']!='paper' or not lookup[ref]['payload']['ready']):
                    raise ValueError('Invalid related party workpaper')
        if p['kind']=='group':
            if e['target']!=format(int(engagement[0],16)^6,'x')+engagement[1:]:
                raise ValueError('Invalid group target')
            if any(lookup[v]['payload']['kind']!='group' for v in e['parents']):
                raise ValueError('Invalid group parent')
            for key in ('threshold','balance'):
                if (p['ready'] or p[key]) and lookup[p[key]]['payload']['kind']!=key:
                    raise ValueError('Invalid group source')
            for c in p['components']:
                if p['ready'] or c['paper']:
                    paper=lookup[c['paper']]['payload']
                    if paper['kind']!='paper' or not paper['ready']:
                        raise ValueError('Invalid component workpaper')
        if p['kind']=='estimate':
            if e['target']==engagement:
                raise ValueError('Invalid estimate target')
            if p['paper']:
                paper=lookup[p['paper']]['payload']
                if paper['kind']!='paper' or not paper['ready']:
                    raise ValueError('Invalid estimate workpaper')
            elif p['ready'] and not p['retirement']:
                raise ValueError('Missing estimate workpaper')
        if p['kind']=='review':
            source=lookup[p['revision']]
            if source['payload']['kind'] in ('services','procedures'):
                authors=[' '.join(unicodedata.normalize('NFKC',v['by']).split()).lower() for v in (source,e)]
                if not authors[1] or authors[0]==authors[1]:
                    raise ValueError('Independent review required')
            if source['payload']['kind'] in ('estimate','group','related','representations','laws','claims','governance','services','procedures') and (
                    not source['payload']['ready'] or e['target']!=source['target'] or
                    not p['text'].strip() or e['by']==source['by']):
                raise ValueError('Invalid review')
        if p['kind']=='report':
            for kind in ('services','procedures'):
                if kind in p:
                    register=lookup[p[kind]]['payload']
                    if register['kind']!=kind or not register['ready'] or (
                            p['ready'] and any(p[k]!=register[k] for k in ('periodEnd','reportDate'))):
                        raise ValueError('Invalid procedure reference')
                    if (kind=='services' and p['ready'] and p['matter']!='Evidence limitation'
                            and any(s['evidence']=='Insufficient' for s in register['providers'])):
                        raise ValueError('Missing evidence limitation')
            if 'governanceRevision' in p:
                register=lookup[p['governanceRevision']]['payload']
                if register['kind']!='governance' or not register['ready'] or (
                        p['ready'] and any(p[k]!=register[k] for k in ('periodEnd','reportDate'))):
                    raise ValueError('Invalid governance register reference')
            if 'otherInformation' in p:
                check_annual(p, lookup)
            if 'kam' in p:
                check_kam(p, register if 'governanceRevision' in p else {})
            if 'claims' in p:
                claims=lookup[p['claims']]['payload']
                if claims['kind']!='claims' or not claims['ready']:
                    raise ValueError('Invalid claims register reference')
                if p['ready']:
                    if (any(p[k]!=claims[k] for k in ('periodEnd','reportDate')) or
                            (claims['letter'] and claims['letter']!=p.get('representations'))):
                        raise ValueError('Claims coverage differs from the report')
                    if (any(r['result']=='Insufficient evidence' for r in claims['requests']) and
                            (p['opinion'] not in ('Qualified','Disclaimer') or p['matter']!='Evidence limitation')):
                        raise ValueError('Check ASA 502 and ASA 705')
            if 'laws' in p:
                laws=lookup[p['laws']]['payload']
                if laws['kind']!='laws' or not laws['ready']:
                    raise ValueError('Invalid laws register reference')
                if p['ready']:
                    if (any(p[k]!=laws[k] for k in ('periodEnd','reportDate')) or
                            (laws['letter'] and laws['letter']!=p.get('representations'))):
                        raise ValueError('Laws coverage differs from the report')
                    effects={m['effect'] for m in laws['matters']}
                    if ('Material effect inadequately reflected' in effects and
                            p['opinion'] not in ('Qualified','Adverse')):
                        raise ValueError('Check ASA 250.26')
                    if ('Potentially material limitation imposed by management or governance' in effects and
                            p['opinion'] not in ('Qualified','Disclaimer')):
                        raise ValueError('Check ASA 250.27')
            if 'representations' in p:
                rep=lookup[p['representations']]['payload']
                if rep['kind']!='representations' or not rep['ready']:
                    raise ValueError('Invalid representation reference')
                if p['ready'] and any(p[k]!=rep[k] for k in ('reportDate','periodEnd','framework')):
                    raise ValueError('Representation coverage differs from the report')
                if (p['ready'] and p['opinion']!='Disclaimer' and
                        (any(c['status']=='Not provided' for c in rep['clauses'][:3]) or
                         rep['integrity']=='Integrity doubts make core representations unreliable')):
                    raise ValueError('Disclaimer required')
            if 'related' in p:
                register=lookup[p['related']]['payload']
                if register['kind']!='related' or not register['ready']:
                    raise ValueError('Invalid report register reference')
            if 'group' in p:
                group=lookup[p['group']]['payload']
                if group['kind']!='group' or not group['ready'] or group['balance']!=p['balance']:
                    raise ValueError('Invalid report group reference')
            refs=p.get('estimates',[])
            if refs!=sorted(set(refs)) or ('estimates' in p and not refs):
                raise ValueError('Invalid estimate revision order')
            targets=set()
            for key in refs:
                source=lookup[key]
                estimate=source['payload']
                if estimate['kind']!='estimate' or not estimate['ready'] or source['target'] in targets:
                    raise ValueError('Invalid report estimate reference')
                targets.add(source['target'])
            if e['target']!=format(int(engagement[0],16)^4,'x')+engagement[1:]:
                raise ValueError('Invalid reporting target')
            for key in ('lead','balance','register','closing'):
                if p[key] and lookup[p[key]]['payload']['kind']!=key:
                    raise ValueError('Invalid reporting source')
            if p['lead']:
                schedule=lookup[p['lead']]['payload']
                if (not schedule['ready'] or schedule['retirement'] or schedule['balance']!=p['balance'] or
                    {m['caption'] for m in p['mapping']}!={l['caption'] for l in schedule['lines']}):
                    raise ValueError('Invalid statement mapping')
            elif p['ready'] or p['mapping'] or p['balance']:
                raise ValueError('Missing reporting schedule')
        if p['kind']=='closing':
            if e['target']!=format(int(engagement[0],16)^8,'x')+engagement[1:]:
                raise ValueError('Invalid finalisation target')
            for revision in (p['forecastPaper'],p['eventsPaper']):
                if revision:
                    paper=lookup[revision]['payload']
                    if paper['kind']!='paper' or not paper['ready']:
                        raise ValueError('Invalid finalisation workpaper')
                elif p['ready']:
                    raise ValueError('Missing finalisation evidence')
        if p['kind']=='register':
            if lookup[e['target']]['payload']['kind']!='eng':
                raise ValueError('Invalid register target')
            if p['threshold'] and lookup[p['threshold']]['payload']['kind']!='threshold':
                raise ValueError('Invalid materiality reference')
            for item in p['items']:
                if item['paper']:
                    paper = lookup[item['paper']]['payload']
                    if (paper['kind']!='paper' or not paper['ready'] or
                            paper['adjustment'] not in (0, int(item['amount']))):
                        raise ValueError('Invalid difference reference')
                if item['balance']:
                    balance = lookup[item['balance']]['payload']
                    if balance['kind']!='balance':
                        raise ValueError('Invalid comparison reference')
                    accounts = {r['account'] for r in balance['trial']}
                    if any(r['account'] not in accounts for r in item['lines']):
                        raise ValueError('Unknown journal account')
                if item['posting']=='Journal':
                    entries = [int(row['cents']) for row in item['lines']]
                    if (not item['balance'] or not entries or 0 in entries or sum(entries) or
                            sum(v for v in entries if v>0)!=abs(int(item['amount']))):
                        raise ValueError('Invalid journal amounts')
                elif item['lines']:
                    raise ValueError('Unexpected journal lines')
        if p['kind']=='lead':
            ledger = lookup[p['ledger']]
            source = lookup[p['balance']]
            if (ledger['payload']['kind']!='ledger' or ledger['target']!=e['target'] or
                    source['payload']['kind']!='balance' or source['target']!=ledger['id']):
                raise ValueError('Invalid schedule source')
            accounts = [line['account'] for line in p['lines']]
            if (len(accounts)!=len(set(accounts)) or
                    set(accounts)!={r['account'] for r in source['payload']['trial']}):
                raise ValueError('Invalid account mapping')
            for note in p['notes']:
                for key in note['papers']:
                    work = lookup[key]['payload']
                    if work['kind']!='paper' or not work['ready']:
                        raise ValueError('Invalid schedule workpaper')
        if p['kind']=='paper' and 'response' in p:
            link = p['response']
            risk = lookup[link['revision']]
            r = risk['payload']
            if (risk['target']!=link['risk'] or r['kind']!='risk' or not r['ready'] or r['retirement'] or
                    p['assessment']!=r['assessment'] or p['risk']!=r['description'] or
                    not any(step['id']==link['step'] and step['assertion']==p['assertion']
                            and step['procedure']==p['procedure'] for step in r['steps'])):
                raise ValueError('Invalid audit programme link')
        if p['kind']=='evaluation':
            sample = lookup[e['target']]['payload']
            records = [lookup[k] for k in p['members']]
            if sample['kind']!='sample' or any(r['payload']['kind']!='row' for r in records):
                raise ValueError('Invalid sample references')
            population = sorted([r['target'],r['payload']['value']['cents'],r['payload']['value']['currency']] for r in records)
            if len(population)!=sample['count'] or sha256(encode(population)).hexdigest()!=sample['population']:
                raise ValueError('Incorrect sample population')
            selected = set(sample['selected'])
            tests = p['tests']
            if not p['retired'] and (len(tests)!=len(selected) or {t['row'] for t in tests}!=selected):
                raise ValueError('Inconsistent selection')
            for t in tests:
                if t.get('revision'):
                    source = lookup[t['revision']]
                    if source['payload']['kind']!='decision' or source['target']!=t['row']:
                        raise ValueError('Invalid evidence revision')
        if p['kind'] == 'doc':
            if p['value'].get('servicePages') and any(p['value'].get(k) for k in (
                    'request','confirmationPages','claimPages','representationPages','communicationPages','annualPages')):
                raise ValueError('Service report used for another purpose')
            if p['value'].get('annualPages') and any(p['value'].get(k) for k in (
                    'request','confirmationPages','claimPages','representationPages','communicationPages')):
                raise ValueError('Annual report used for another purpose')
            if p['value'].get('communicationPages') and any(p['value'].get(k) for k in (
                    'request','confirmationPages','claimPages','representationPages')):
                raise ValueError('Retained communication reused for another purpose')
            if p['value'].get('claimPages') and any(p['value'].get(k) for k in ('request','confirmationPages','representationPages')):
                raise ValueError('Counsel response reused for another purpose')
            if p['value']['data'] != '':
                raise ValueError("Inline evidence in portable history")
            required['evidence/originals/'+e['target']+'.pdf'] = p['value']['hash']
        if p['kind'] == 'ledger':
            if p['data'] != '':
                raise ValueError("Inline ledger in portable history")
            required['financials/'+e['id']+'.parquet'] = p['hash']
    if any(len(v)>20_000_000 for v in blobs.values()):
        raise ValueError("Attachment exceeds 20 MB")
    if roots != [engagement] or required != {k:sha256(v).hexdigest() for k,v in blobs.items()}:
        raise ValueError('Missing root or inconsistent attachments')


def inventory(events,files):
    lines=['OpenAudit 2.0','Sequence\tEvent\tKind\tTarget']
    for n,e in enumerate(events,1):
        lines.append('\t'.join([str(n),e['id'],e['payload']['kind'],e['target']]))
    lines.append('SHA256\tFile')
    lines.extend(files[k]+'\t'+k for k in sorted(files) if k!='integrity/inventory.txt')
    return ('\n'.join(lines)+'\n').encode()

def read(source):
    if isinstance(source,(str,Path)) and Path(source).stat().st_size>LIMIT:
        raise ValueError("Package exceeds limit")
    with ZipFile(source) as archive:
        entries = archive.infolist()
        if (len(set(archive.namelist())) != len(entries) or
                any(len(f.filename)>256 or f.compress_type != ZIP_STORED or f.flag_bits & ~0x808
                    or f.compress_size != f.file_size or (f.is_dir() and f.file_size)
                    or not re.fullmatch(r"[a-zA-Z0-9_.-]+(?:/[a-zA-Z0-9_.-]+)*/?",f.filename)
                    or set(f.filename.split("/")) & {".",".."} for f in entries)):
            raise ValueError("Invalid ZIP entry")
        files = [f for f in archive.infolist() if not f.is_dir()]
        names = {f.filename for f in files}
        if sum(f.file_size for f in files)>LIMIT:
            raise ValueError('Invalid ZIP structure')
        manifest = json.loads(archive.read('manifest.json'))
        if manifest['version'] not in ['0.1','0.2','2.0'] + [f'1.{i}' for i in range(22)]:
            raise ValueError('Unsupported version')
        if names-{'manifest.json'} != set(manifest['files']):
            raise ValueError('Incomplete manifest')
        data = {}
        for path, digest in manifest['files'].items():
            data[path] = archive.read(path)
            if sha256(data[path]).hexdigest() != digest:
                raise ValueError('Invalid fingerprint')
    events = [json.loads(s) for s in data.pop('audit-trail.jsonl').splitlines()]
    minor = int(manifest['version'][2:]) if manifest['version'].startswith('1.') else -1
    if manifest['version']=='2.0':
        minor=21
        if data.pop('integrity/inventory.txt')!=inventory(events,manifest['files']):
            raise ValueError('Invalid integrity inventory')
    if minor<21 and has_contracts(events):
        raise ValueError("Contracts require format 1.21")
    if minor<20 and has_procedures(events):
        raise ValueError("Procedures require format 1.20")
    if minor<19 and has_annual(events):
        raise ValueError('Other information requires format 1.19')
    if minor<18 and has_kam(events):
        raise ValueError('Key audit matters require format 1.18')
    if minor<17 and has_governance(events):
        raise ValueError('Governance requires format 1.17')
    if minor<16 and has_claims(events):
        raise ValueError('Claims require format 1.16')
    if minor<15 and any(e['payload']['kind']=='laws' for e in events):
        raise ValueError('Laws require format 1.15')
    if minor<14 and has_representations(events):
        raise ValueError('Representations require format 1.14')
    if minor<13 and any(e['payload']['kind']=='related' for e in events):
        raise ValueError('Related parties require format 1.13')
    if minor<12 and any(e['payload']['kind']=='group' for e in events):
        raise ValueError('Group audit requires format 1.12')
    if minor<11 and any(e['payload']['kind']=='filing' for e in events):
        raise ValueError('Filing requires format 1.11')
    if minor<10 and any(e['payload']['kind']=='quality' for e in events):
        raise ValueError('Quality review requires format 1.10')
    if minor<9 and any(e['payload']['kind']=='estimate' or (e['payload']['kind']=='report' and 'estimates' in e['payload']) for e in events):
        raise ValueError('Estimates require format 1.9')
    if minor<8 and any(e['payload']['kind']=='report' for e in events):
        raise ValueError('Reporting requires format 1.8')
    if minor<7 and any(e['payload']['kind']=='closing' for e in events):
        raise ValueError('Finalisation requires format 1.7')
    if minor<6 and any(
            e['payload']['kind'] in ('letter','confirmation') or
            (e['payload']['kind']=='doc' and e['payload']['value'].get('confirmationPages'))
            for e in events):
        raise ValueError('Confirmations require format 1.6')
    if minor<5 and any(e['payload']['kind']=='register' for e in events):
        raise ValueError('Register requires format 1.5')
    if minor<4 and any(e['payload']['kind']=='lead' for e in events):
        raise ValueError('Lead schedules require format 1.4')
    if minor<3 and any(e['payload']['kind']=='risk' for e in events):
        raise ValueError('Risk register requires format 1.3')
    if minor<2 and any(e['payload']['kind']=='evaluation' for e in events):
        raise ValueError('Sample evaluation requires format 1.2')
    if minor<1 and any(e['payload']['kind']=='balance' for e in events):
        raise ValueError('Trial balance requires format 1.1')
    if minor>=0:
        for path, ids in index(events).items():
            if json.loads(data.pop(path)) != ids:
                raise ValueError('Inconsistent index')
    check(manifest['engagement'], events, data)
    return events, data


def write(destination, events, blobs, v2=False):
    engagement = events[0]['eng']
    check(engagement, events, blobs)
    data = dict(blobs)
    data.update({k:encode(v) for k,v in index(events).items()})
    data['audit-trail.jsonl'] = b'\n'.join(map(encode, events))
    version = '1.1' if any(e['payload']['kind']=='balance' for e in events) else '1.0'
    if any(e['payload']['kind']=='evaluation' for e in events):
        version = '1.2'
    if any(e['payload']['kind']=='risk' for e in events):
        version = '1.3'
    if any(e['payload']['kind']=='lead' for e in events):
        version = '1.4'
    if any(e['payload']['kind']=='register' for e in events):
        version = '1.5'
    if any(e['payload']['kind'] in ('letter','confirmation') or
           (e['payload']['kind']=='doc' and e['payload']['value'].get('confirmationPages'))
           for e in events):
        version = '1.6'
    if any(e['payload']['kind']=='closing' for e in events):
        version = '1.7'
    if any(e['payload']['kind']=='report' for e in events):
        version = '1.8'
    if any(e['payload']['kind']=='estimate' for e in events):
        version = '1.9'
    if any(e['payload']['kind']=='quality' for e in events):
        version = '1.10'
    if any(e['payload']['kind']=='filing' for e in events):
        version = '1.11'
    if any(e['payload']['kind']=='group' for e in events):
        version = '1.12'
    if any(e['payload']['kind']=='related' for e in events):
        version = '1.13'
    if has_representations(events):
        version = '1.14'
    if any(e['payload']['kind']=='laws' for e in events):
        version = '1.15'
    if has_claims(events):
        version = '1.16'
    if has_governance(events):
        version = '1.17'
    if has_kam(events):
        version = '1.18'
    if has_annual(events):
        version = '1.19'
    if has_procedures(events):
        version = '1.20'
    if has_contracts(events):
        version = '1.21'
    manifest = {'version':version, 'engagement':engagement,
                'files':{k:sha256(v).hexdigest() for k,v in data.items()}}
    if v2:
        manifest['version']='2.0'
        path='integrity/inventory.txt'
        data[path]=inventory(events,manifest['files'])
        manifest['files'][path]=sha256(data[path]).hexdigest()
    data['manifest.json'] = encode(manifest)
    if sum(map(len, data.values())) + sum(2*len(k)+76 for k in data)+22 > LIMIT:
        raise ValueError('Package exceeds limit')
    with ZipFile(destination, 'x', compression=ZIP_STORED, allowZip64=True) as archive:
        for path, raw in data.items():
            archive.writestr(path, raw)


def example():
    eng = str(uuid4())
    return [{'eng':eng,'target':eng,'id':str(uuid4()),'at':'2026-06-30T10:30:00.000Z',
             'by':'Example','parents':[],'extensions':{'example.org':{'locale':'en-AU'}},
             'payload':{'kind':'eng','name':'Example Ltd','period':'FY 2026'}}], {}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, nargs='?')
    parser.add_argument('--write', type=Path, help='write a new archive, or an example without a source')
    parser.add_argument('--v2',action='store_true',help='write the 2.0 profile')
    parser.add_argument('--version', action='version', version='OpenAudit format 2.0')
    options = parser.parse_args()
    if not (options.source or options.write):
        parser.error('Provide a snapshot or --write FILE')
    log, files = read(options.source) if options.source else example()
    if options.write:
        write(options.write, log, files, v2=options.v2)
    print(f'{len(log)} events and {len(files)} attachments')

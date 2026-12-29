//! Validate relationships independently from the checksums in the inventory.
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};
use std::error::Error;
type Result<T> = std::result::Result<T, Box<dyn Error>>;

fn section(kind: &str) -> Result<&'static str> {
    Ok(match kind {
        "eng" => "engagement.json",
        "plan" => "planning/strategy.json",
        "threshold" => "planning/materiality.json",
        "row" => "financials/transactions.json",
        "batch" => "financials/imports.json",
        "ledger" => "financials/ledgers.json",
        "balance" => "financials/trial-balances.json",
        "doc" => "evidence/index.json",
        "decision" => "evidence/decisions.json",
        "letter" => "confirmations/requests.json",
        "confirmation" => "confirmations/outcomes.json",
        "quality" => "reviews/quality.json",
        "filing" => "archive/filing.json",
        "services" => "planning/services.json",
        "procedures" => "workpapers/analytical-procedures.json",
        "governance" => "reporting/governance.json",
        "claims" => "workpapers/claims.json",
        "laws" => "planning/laws.json",
        "representations" => "reporting/representations.json",
        "related" => "planning/related-parties.json",
        "group" => "group/audit.json",
        "estimate" => "workpapers/estimates.json",
        "report" => "reporting/drafts.json",
        "closing" => "reporting/finalisation.json",
        "register" => "financials/misstatements.json",
        "lead" => "financials/lead-schedules.json",
        "risk" => "planning/risks.json",
        "paper" => "workpapers/index.json",
        "review" => "reviews/approvals.json",
        "note" => "reviews/comments.json",
        "resolution" => "reviews/resolutions.json",
        "evaluation" => "sampling/evaluations.json",
        "sample" => "sampling/index.json",
        "checkpoint" => "reporting/assessments.json",
        _ => return Err("unknown event kind".into()),
    })
}

fn versioned(kind: &str) -> bool {
    matches!(
        kind,
        "plan"
            | "decision"
            | "paper"
            | "risk"
            | "threshold"
            | "balance"
            | "lead"
            | "register"
            | "closing"
            | "report"
            | "quality"
            | "estimate"
            | "group"
            | "related"
            | "representations"
            | "laws"
            | "claims"
            | "services"
            | "procedures"
            | "governance"
            | "confirmation"
            | "evaluation"
    )
}

fn identifier(value: &Value) -> Result<&str> {
    let s = value.as_str().ok_or("missing identifier")?;
    if s.len() != 36
        || !s.bytes().enumerate().all(|(i, b)| {
            if matches!(i, 8 | 13 | 18 | 23) {
                b == b'-'
            } else {
                b.is_ascii_hexdigit()
            }
        })
    {
        return Err("invalid identifier".into());
    }
    Ok(s)
}

pub fn check(
    engagement: &str,
    events: &[Value],
    members: &BTreeMap<String, Vec<u8>>,
    files: &serde_json::Map<String, Value>,
) -> Result<()> {
    let mut identifiers = BTreeMap::new();
    let mut unique = BTreeSet::new();
    let mut indexes: BTreeMap<&str, Vec<&str>> = BTreeMap::new();
    let mut expected = BTreeSet::from([
        "audit-trail.jsonl".to_owned(),
        "integrity/inventory.txt".to_owned(),
    ]);
    let mut root = false;
    for (i, e) in events.iter().enumerate() {
        let id = identifier(&e["id"])?;
        let target = identifier(&e["target"])?;
        if identifiers.insert(id, i).is_some() {
            return Err("duplicate event".into());
        }
        let p = &e["payload"];
        let kind = p["kind"].as_str().ok_or("missing kind")?;
        indexes.entry(section(kind)?).or_default().push(id);
        if matches!(kind, "eng" | "row" | "doc") && !unique.insert(target) {
            return Err("duplicate source target".into());
        }
        if kind == "eng" {
            if root || target != engagement {
                return Err("invalid engagement root".into());
            }
            root = true;
        }
        let (path, record) = match kind {
            "doc" => (format!("evidence/originals/{target}.pdf"), &p["value"]),
            "ledger" => (format!("financials/{id}.parquet"), p),
            _ => continue,
        };
        let attachment = members.get(&path).ok_or("missing attachment")?;
        if attachment.len() > 20_000_000
            || record["data"] != ""
            || files.get(&path) != Some(&record["hash"])
            || !expected.insert(path)
        {
            return Err("inconsistent attachment".into());
        }
    }
    if !root {
        return Err("no engagement root".into());
    }
    for (name, ids) in indexes {
        let raw = members.get(name).ok_or("missing event index")?;
        if serde_json::from_slice::<Vec<String>>(raw)? != ids {
            return Err("incorrect event index".into());
        }
        expected.insert(name.to_owned());
    }
    if members.len() != expected.len() {
        return Err("unexpected member".into());
    }

    // Topological traversal does not depend on timestamp or storage order.
    let mut remaining = vec![0usize; events.len()];
    let mut children = vec![Vec::new(); events.len()];
    let mut ready = Vec::new();
    for (i, e) in events.iter().enumerate() {
        let parents = e["parents"].as_array().ok_or("missing parents")?;
        if parents.is_empty() {
            ready.push(i);
            continue;
        }
        if !versioned(e["payload"]["kind"].as_str().ok_or("missing kind")?) {
            return Err("invalid revision".into());
        }
        let mut seen = BTreeSet::new();
        for parent in parents {
            let &j = identifiers
                .get(identifier(parent)?)
                .ok_or("unknown parent")?;
            if !seen.insert(j)
                || events[j]["target"] != e["target"]
                || events[j]["payload"]["kind"] != e["payload"]["kind"]
            {
                return Err("unrelated or duplicate parent".into());
            }
            remaining[i] += 1;
            children[j].push(i);
        }
    }
    let mut processed = 0;
    while let Some(i) = ready.pop() {
        processed += 1;
        for &child in &children[i] {
            remaining[child] -= 1;
            if remaining[child] == 0 {
                ready.push(child)
            }
        }
    }
    if processed != events.len() {
        return Err("cyclic history".into());
    }
    Ok(())
}

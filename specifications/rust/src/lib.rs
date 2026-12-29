//! Structural reader for local OpenAudit 2.0 envelopes.
//! No extraction to disk. Domain validation remains with the application.
mod history;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{collections::BTreeMap, error::Error, fs::File, io::Read, path::Path};
use zip::{CompressionMethod, ZipArchive};

pub struct Snapshot {
    pub engagement: String,
    pub events: Vec<Value>,
    pub members: BTreeMap<String, Vec<u8>>,
}

pub fn read(path: &Path) -> Result<Snapshot, Box<dyn Error>> {
    const LIMIT: u64 = 200_000_000;
    let file = File::open(path)?;
    if file.metadata()?.len() > LIMIT {
        return Err("package too large".into());
    }
    let mut zip = ZipArchive::new(file)?;
    let mut members = BTreeMap::new();
    let mut left = LIMIT;
    for i in 0..zip.len() {
        let entry = zip.by_index(i)?;
        if entry.compression() != CompressionMethod::Stored || entry.enclosed_name().is_none() {
            return Err("unsafe entry".into());
        }
        let name = entry.name();
        if name.len() > 256
            || !name
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'/' | b'-' | b'_' | b'.'))
            || name
                .trim_end_matches('/')
                .split('/')
                .any(|s| matches!(s, "" | "." | ".."))
            || entry.size() != entry.compressed_size()
            || (entry.is_dir() && entry.size() != 0)
        {
            return Err("invalid stored member".into());
        }
        if entry.is_dir() {
            continue;
        }
        let name = entry.name().to_owned();
        let mut data = Vec::new();
        entry.take(left + 1).read_to_end(&mut data)?;
        left = left.checked_sub(data.len() as u64).ok_or("too much data")?;
        if members.insert(name, data).is_some() {
            return Err("duplicate member".into());
        }
    }
    let manifest: Value =
        serde_json::from_slice(&members.remove("manifest.json").ok_or("missing manifest")?)?;
    let files = manifest["files"].as_object().ok_or("missing files")?;
    if manifest["version"] != "2.0" || files.len() != members.len() {
        return Err("unexpected format or file count".into());
    }
    let engagement = manifest["engagement"]
        .as_str()
        .ok_or("missing engagement")?
        .to_owned();
    let mut hashes = String::from("SHA256\tFile\n");
    for (name, data) in &members {
        let digest = format!("{:x}", Sha256::digest(data));
        if files.get(name).and_then(Value::as_str) != Some(digest.as_str()) {
            return Err("fingerprint mismatch".into());
        }
        if name != "integrity/inventory.txt" {
            hashes.push_str(&format!("{}\t{}\n", digest, name));
        }
    }
    let mut inventory = String::from("OpenAudit 2.0\nSequence\tEvent\tKind\tTarget\n");
    let mut events = Vec::new();
    let trail = members.get("audit-trail.jsonl").ok_or("missing history")?;
    for (i, line) in std::str::from_utf8(trail)?.lines().enumerate() {
        let e: Value = serde_json::from_str(line)?;
        if e["eng"].as_str() != Some(engagement.as_str()) {
            return Err("foreign engagement".into());
        }
        inventory.push_str(&format!(
            "{}\t{}\t{}\t{}\n",
            i + 1,
            e["id"].as_str().ok_or("missing ID")?,
            e["payload"]["kind"].as_str().ok_or("missing kind")?,
            e["target"].as_str().ok_or("missing target")?
        ));
        events.push(e);
    }
    inventory.push_str(&hashes);
    if events.is_empty()
        || members.get("integrity/inventory.txt").map(Vec::as_slice) != Some(inventory.as_bytes())
    {
        return Err("invalid inventory".into());
    }
    history::check(&engagement, &events, &members, files)?;
    Ok(Snapshot {
        engagement,
        events,
        members,
    })
}

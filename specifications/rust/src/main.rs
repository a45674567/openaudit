fn main() -> Result<(), Box<dyn std::error::Error>> {
    let path = std::env::args_os().nth(1).ok_or("expected 2.0 snapshot path")?;
    let log = openaudit_reader::read(std::path::Path::new(&path))?;
    println!("{} events, {} members", log.events.len(), log.members.len());
    Ok(())
}

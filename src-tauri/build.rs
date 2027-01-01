#[cfg(target_os = "macos")]
fn swift_shell() {
    use std::{env, path::PathBuf, process::Command};

    fn xcode_path(args: &[&str]) -> PathBuf {
        let result = Command::new("xcrun")
            .args(["--sdk", "macosx"])
            .args(args)
            .output()
            .expect("Select an Xcode toolchain with xcode-select");
        assert!(result.status.success(), "Xcode macOS toolchain unavailable");
        PathBuf::from(String::from_utf8(result.stdout).unwrap().trim())
    }

    let output = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    let sdk = xcode_path(&["--show-sdk-path"]);
    let compiler = xcode_path(&["--find", "swiftc"]);
    let libraries = compiler.parent().unwrap().join("../lib/swift/macosx");
    let arch = match env::var("CARGO_CFG_TARGET_ARCH").unwrap().as_str() {
        "aarch64" => "arm64",
        "x86_64" => "x86_64",
        _ => panic!("Unsupported macOS architecture"),
    };
    let status = Command::new("xcrun")
        .args(["--sdk", "macosx", "swiftc", "-sdk"])
        .arg(&sdk)
        .args(["-swift-version", "5", "-parse-as-library", "-O", "-target"])
        .arg(format!("{arch}-apple-macosx12.0"))
        .args(["-emit-library", "-static", "-module-name", "AuditShell"])
        .args(["macos/AuditShell.swift", "-o"])
        .arg(output.join("libAuditShell.a"))
        .status()
        .expect("Unable to run swiftc");
    assert!(status.success(), "Failed to build SwiftUI shell");
    println!("cargo:rerun-if-changed=macos/AuditShell.swift");
    println!("cargo:rerun-if-env-changed=DEVELOPER_DIR");
    println!("cargo:rustc-link-search=native={}", output.display());
    println!("cargo:rustc-link-search=native={}", libraries.display());
    println!("cargo:rustc-link-search=native={}/usr/lib/swift", sdk.display());
    println!("cargo:rustc-link-lib=static=AuditShell");
    println!("cargo:rustc-link-arg=-Wl,-rpath,/usr/lib/swift");
    for framework in ["SwiftUI", "AppKit", "WebKit", "PDFKit", "Vision", "ImageIO"] {
        println!("cargo:rustc-link-lib=framework={framework}");
    }
}

fn main() {
    #[cfg(target_os = "macos")]
    swift_shell();
    tauri_build::build()
}

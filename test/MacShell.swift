import AppKit
import SwiftUI
import WebKit

// Run on the macOS runner with an isolated WebKit page and the production shell.
@main
struct MacShellCheck {
    @MainActor static func wait(for condition: () -> Bool) {
        let deadline = Date().addingTimeInterval(15)
        while !condition() && Date() < deadline {
            RunLoop.current.run(until: Date().addingTimeInterval(0.05))
        }
        precondition(condition(), "Timed out waiting for WebKit")
    }

    @MainActor static func main() {
        _ = NSApplication.shared
        let label = NSTextField(labelWithString: "Synthetic AUD 120")
        label.frame = NSRect(x: 0, y: 0, width: 180, height: 60)
        let pdf = label.dataWithPDF(inside: label.bounds)
        guard let preview = evidencePreview(pdf, page: 1), let png = Data(base64Encoded: preview) else {
            fatalError("Expected PDFKit preview")
        }
        precondition(NSImage(data: png) != nil)
        precondition(evidencePreview(pdf, page: 2) == nil)
        precondition(evidencePreview(Data([0]), page: 0) == nil)
        let frame = NSRect(x: 0, y: 0, width: 1200, height: 820)
        let window = NSWindow(contentRect: frame, styleMask: [.titled, .resizable],
                              backing: .buffered, defer: false)
        let parent = window.contentView!
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        let web = WKWebView(frame: frame, configuration: config)
        parent.addSubview(web)
        window.makeKeyAndOrderFront(nil)
        web.loadHTMLString("""
        <title>starting</title><script>
        window.addEventListener("openaudit-shell", e => document.title += "/" + e.detail)
        </script>
        """, baseURL: nil)
        wait { web.title == "starting" && !web.isLoading }
        func update(side: Bool, blocked: Bool, appearance: String = "dark") {
            let json = """
            {"sections":[{"title":"Evidence","items":[["Workbench","folder"],["Reviews","tray"]]}],
            "title":"Evidence Workbench","view":"Workbench","engagement":"Sample","period":"2026",
            "sync":"Local workspace","appearance":"\(appearance)","exceptions":2,"side":\(side),"vault":false,
            "canImport":false,"canExport":true,"blocked":\(blocked)}
            """
            json.withCString { openauditUpdate(Unmanaged.passUnretained(web).toOpaque(), $0) }
            parent.layoutSubtreeIfNeeded()
        }
        update(side: true, blocked: false)
        wait { web.title == "starting/ready" }
        let pane = parent.subviews.compactMap { $0 as? NSHostingView<AuditSidebar> }.first!
        let bar = parent.subviews.compactMap { $0 as? NSHostingView<AuditToolbar> }.first!
        precondition(pane.frame.width == 232 && bar.frame.height == 52 && bar.frame.minX == 232)
        precondition(pane.appearance?.name == .darkAqua && bar.appearance?.name == .darkAqua)
        update(side: true, blocked: false, appearance: "light")
        precondition(pane.appearance?.name == .aqua && bar.appearance?.name == .aqua)
        update(side: true, blocked: false, appearance: "system")
        precondition(pane.appearance == nil && bar.appearance == nil)
        let model = pane.rootView.model
        model.search = "revi"
        precondition(model.matches("Reviews") && !model.matches("Workbench"))
        model.send("Import")
        model.choose("Reviews")
        wait { web.title == "starting/ready/Reviews" }
        update(side: false, blocked: false)
        precondition(pane.isHidden && bar.frame.minX == 0)
        update(side: true, blocked: true)
        precondition(bar.isHidden && pane.isHidden)
        model.send("Settings")
        update(side: true, blocked: false)
        model.send("Workspace")
        wait { web.title == "starting/ready/Reviews/Workspace" }
        model.send("Export")
        wait { web.title == "starting/ready/Reviews/Workspace/Export" }
        web.loadHTMLString("<title>locked</title>", baseURL: nil)
        wait { pane.superview == nil && bar.superview == nil }
        print("SwiftUI navigation, WebKit messaging, permissions and vault reload passed")
    }
}

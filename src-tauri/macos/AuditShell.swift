import AppKit
import SwiftUI
import WebKit

struct ShellState: Decodable {
    struct Group: Decodable {
        let title: String
        let items: [[String]]
    }
    let sections: [Group]
    let title, view, engagement, period, sync: String
    let appearance: String?
    let exceptions: Int
    let side, canImport, canExport, blocked, vault: Bool
}

// Pass actions as structured WebKit arguments. No engagement text is evaluated.
@MainActor
func notify(_ web: WKWebView, _ action: String) {
    web.callAsyncJavaScript(
        "window.dispatchEvent(new CustomEvent('openaudit-shell', {detail: action}));",
        arguments: ["action": action], in: nil, in: .page, completionHandler: nil)
}

@MainActor
final class ShellModel: ObservableObject {
    @Published var state: ShellState
    @Published var search = ""
    weak var web: WKWebView?

    init(_ state: ShellState, web: WKWebView) {
        self.state = state
        self.web = web
    }

    func send(_ action: String) {
        guard let web = web, !state.blocked else { return }
        if action == "Import" && !state.canImport { return }
        if action == "Export" && !state.canExport { return }
        if action == "Lock" && !state.vault { return }
        notify(web, action)
    }

    func matches(_ name: String) -> Bool {
        let text = search.trimmingCharacters(in: .whitespacesAndNewlines)
        return text.isEmpty || name.localizedCaseInsensitiveContains(text)
    }

    func choose(_ name: String) {
        search = ""
        send(name)
    }
}

struct AuditSidebar: View {
    @ObservedObject var model: ShellModel

    var body: some View {
        let s = model.state
        VStack(spacing: 0) {
            HStack(spacing: 9) {
                if let icon = NSApp.applicationIconImage {
                    Image(nsImage: icon).resizable().frame(width: 28, height: 28)
                        .accessibilityHidden(true)
                }
                Text("OpenAudit").font(.headline)
                Spacer()
                Button { model.send("Toggle") } label: {
                    Image(systemName: "sidebar.left")
                }.help("Hide sidebar").accessibilityLabel("Hide sidebar")
            }
            .buttonStyle(.borderless)
            .padding(.horizontal, 16).frame(height: 52)
            Button { model.send("Engagements") } label: {
                HStack {
                    Image(systemName: "folder").foregroundColor(.primary)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(s.engagement).fontWeight(.medium)
                        if !s.period.isEmpty { Text(s.period).font(.caption).foregroundColor(.secondary) }
                    }
                    Spacer()
                    Image(systemName: "chevron.up.chevron.down").font(.caption)
                }
                .lineLimit(1).padding(10)
                .background(Color.primary.opacity(0.055), in: RoundedRectangle(cornerRadius: 8))
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain).padding(.horizontal, 12)
            .help("Switch engagement")
            HStack(spacing: 5) {
                Image(systemName: "magnifyingglass").foregroundColor(.secondary)
                TextField("Find a tool", text: $model.search)
                    .textFieldStyle(.plain)
                    .onSubmit {
                        if let name = s.sections.flatMap({ $0.items }).compactMap({ $0.first })
                            .first(where: model.matches) {
                            model.choose(name)
                        }
                    }
                if !model.search.isEmpty {
                    Button { model.search = "" } label: {
                        Image(systemName: "xmark.circle.fill")
                    }.buttonStyle(.plain).accessibilityLabel("Clear search")
                }
            }
            .padding(6)
            .background(Color.primary.opacity(0.06), in: RoundedRectangle(cornerRadius: 6))
            .padding(12)
            List(selection: Binding<String?>(
                get: { model.state.view },
                set: { name in
                    if let name = name, name != model.state.view { model.choose(name) }
                }
            )) {
                ForEach(s.sections, id: \.title) { group in
                    let items = group.items.filter { $0.count == 2 && model.matches($0[0]) }
                    if !items.isEmpty {
                        Section(header: Text(group.title)) {
                            ForEach(items, id: \.self) { tool in
                                HStack {
                                    Label(tool[0], systemImage: tool[1])
                                    Spacer()
                                    if tool[0] == "Exceptions" && s.exceptions > 0 {
                                        Text(String(s.exceptions)).font(.caption).monospacedDigit()
                                            .padding(.horizontal, 6).padding(.vertical, 2)
                                            .background(Color.secondary.opacity(0.18), in: Capsule())
                                    }
                                }.tag(tool[0])
                            }
                        }
                    }
                }
            }
            .listStyle(.sidebar)
            .accessibilityLabel("Audit tools")
            Divider()
            HStack {
                Button { model.send("Sync") } label: {
                    Label(s.sync, systemImage: s.sync == "Local workspace" ? "internaldrive" : "icloud")
                        .lineLimit(1).font(.callout)
                }.help("Workspace and sync")
                Spacer()
                if s.vault {
                    Button { model.send("Lock") } label: {
                        Image(systemName: "lock")
                    }.help("Lock workspace").accessibilityLabel("Lock workspace")
                }
                Button { model.send("Settings") } label: {
                    Image(systemName: "gearshape")
                }.help("Settings").accessibilityLabel("Settings")
            }
            .buttonStyle(.borderless).padding(14)
        }
        .tint(.gray)
        .background(Color(nsColor: .windowBackgroundColor))
        .overlay(Color(nsColor: .separatorColor).frame(width: 1), alignment: .trailing)
    }
}

struct AuditToolbar: View {
    @ObservedObject var model: ShellModel

    var body: some View {
        let s = model.state
        HStack(spacing: 12) {
            if !s.side {
                Button { model.send("Toggle") } label: {
                    Image(systemName: "sidebar.left")
                }.help("Show sidebar").accessibilityLabel("Show sidebar")
            }
            Text(s.title).font(.headline).lineLimit(1)
            Spacer()
            Button { model.send("Workspace") } label: {
                Image(systemName: "rectangle.on.rectangle")
            }.help("Workspaces and shortcuts").accessibilityLabel("Workspaces and shortcuts")
            Button { model.send("Import") } label: {
                Label("Import", systemImage: "square.and.arrow.down")
            }.disabled(!s.canImport).help("Import")
            Button { model.send("Export") } label: {
                Label("Export", systemImage: "square.and.arrow.up")
            }.disabled(!s.canExport).help("Export")
        }
        .buttonStyle(.borderless)
        .padding(.horizontal, 16)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .tint(.gray)
        .background(Color(nsColor: .windowBackgroundColor))
        .overlay(Divider(), alignment: .bottom)
    }
}

// Keep Tauri in charge of the WKWebView frame and responder chain. Its CSS
// reserves the same 232 x 52 point insets for these two native siblings.
@MainActor
final class AuditShell {
    let model: ShellModel
    let sidebar: NSHostingView<AuditSidebar>
    let toolbar: NSHostingView<AuditToolbar>
    private let leading: NSLayoutConstraint
    private var navigation: NSKeyValueObservation?

    init(web: WKWebView, parent: NSView, state: ShellState) {
        model = ShellModel(state, web: web)
        sidebar = NSHostingView(rootView: AuditSidebar(model: model))
        toolbar = NSHostingView(rootView: AuditToolbar(model: model))
        leading = toolbar.leadingAnchor.constraint(equalTo: parent.leadingAnchor)
        if #available(macOS 13, *) {
            sidebar.sizingOptions = []
            toolbar.sizingOptions = []
        }
        sidebar.translatesAutoresizingMaskIntoConstraints = false
        toolbar.translatesAutoresizingMaskIntoConstraints = false
        parent.addSubview(toolbar)
        parent.addSubview(sidebar)
        NSLayoutConstraint.activate([
            sidebar.topAnchor.constraint(equalTo: parent.topAnchor),
            sidebar.bottomAnchor.constraint(equalTo: parent.bottomAnchor),
            sidebar.leadingAnchor.constraint(equalTo: parent.leadingAnchor),
            sidebar.widthAnchor.constraint(equalToConstant: 232),
            toolbar.topAnchor.constraint(equalTo: parent.topAnchor),
            toolbar.trailingAnchor.constraint(equalTo: parent.trailingAnchor),
            toolbar.heightAnchor.constraint(equalToConstant: 52),
            leading
        ])
        update(state)
        // A vault lock reloads the document. Discard native metadata as soon as
        // navigation begins, even when the next page has no React workspace.
        navigation = web.observe(\.isLoading, options: [.new]) { [weak self] _, change in
            if change.newValue == true {
                DispatchQueue.main.async {
                    if let self = self, activeShell === self { detachShell() }
                }
            }
        }
    }

    func update(_ state: ShellState) {
        if state.view != model.state.view { model.search = "" }
        model.state = state
        let appearance: NSAppearance?
        switch state.appearance {
        case "dark": appearance = NSAppearance(named: .darkAqua)
        case "light": appearance = NSAppearance(named: .aqua)
        default: appearance = nil
        }
        sidebar.appearance = appearance
        toolbar.appearance = appearance
        sidebar.isHidden = !state.side || state.blocked
        toolbar.isHidden = state.blocked
        leading.constant = state.side ? 232 : 0
    }
}

@MainActor private var activeShell: AuditShell?

@MainActor private func detachShell() {
    activeShell?.sidebar.removeFromSuperview()
    activeShell?.toolbar.removeFromSuperview()
    activeShell = nil
}

@MainActor
@_cdecl("openaudit_update")
public func openauditUpdate(_ pointer: UnsafeMutableRawPointer, _ json: UnsafePointer<CChar>) {
    let web = Unmanaged<WKWebView>.fromOpaque(pointer).takeUnretainedValue()
    guard let parent = web.superview,
          let state = try? JSONDecoder().decode(ShellState.self, from: Data(String(cString: json).utf8)) else {
        detachShell()
        notify(web, "fallback")
        return
    }
    if let shell = activeShell, shell.model.web === web {
        shell.update(state)
    } else {
        detachShell()
        activeShell = AuditShell(web: web, parent: parent, state: state)
        notify(web, "ready")
    }
}

# Run OpenAudit

Use synthetic data only. Run the commands from the root of this repository.

Download packages and matching Sigstore bundles from [GitHub Releases](https://github.com/a45674567/openaudit/releases). [Verify them](../deployment/SIGNING.md) before opening. Follow your organisation’s policy for prereleases without OS publisher trust. Development builds from Actions do not include these distribution signatures.

For a web workspace install Node.js 24 and use a recent Chromium-based browser.

```sh
npm ci
npm run build
npm start
```

Open http://127.0.0.1:4173. The first launch generates an example ledger and PDFs. Open Local workspace and wait for “App ready for offline use” before disconnecting. The browser keeps the engagement in IndexedDB on this origin. Clearing site data or losing the device can destroy it. Export backups before upgrades. Use the production build for offline use and local OCR. The Vite development server lacks bundled models.

For desktop builds install the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for Windows, macOS or Linux and run `npm run tauri -- build`. Local builds have no distribution signature. Desktop builds use the local WebView's IndexedDB. The browser is the tested reference environment.

## Desktop interfaces

- **macOS desktop** uses native SwiftUI views for the sidebar, search, engagement selector, sync and settings controls, vault lock and file toolbar. The SwiftUI views share a window with the existing Tauri WKWebView. The audit forms, dialogs, PDF viewer, calculations and storage stay in the shared app. The bridge passes display metadata and actions only. It clears the native views on navigation, including a vault lock. If the native shell cannot start, the web controls remain available. Build on a Mac with Xcode selected and a current Swift toolchain. The deployment target is macOS 12. Use an up-to-date WebKit for the web workspace.
- **Windows desktop and Windows browsers** use Microsoft Fluent UI React v9, Fluent System Icons, system light and dark themes, and Windows high-contrast styles. The Windows package uses WebView2. The offline cache includes the Fluent bundle.
- **Linux and other browsers** retain GNOME-inspired navigation. A browser on macOS also uses this layout.

In either desktop interface, type in **Find a tool** and press Return to open the first result. Collapse the sidebar for more space. The same audit actions, firm roles and file format apply on each platform. Switching devices requires sync or an exported backup.

Run `python test/desktop.py` against the built local server with Playwright and Chromium. It checks the Windows UI and the web side of the Mac bridge with simulated platform identities. The macOS workflow also compiles and exercises the SwiftUI views with a real WKWebView using `test/MacShell.swift`.

## Application icon

[app-icon.png](../app-icon.png) is the original OpenAudit artwork. From the repository root, run `npm run tauri -- icon app-icon.png` to regenerate the platform sizes. Commit the desktop icons together. The browser uses the 64-pixel asset from the same set, and SwiftUI reads the application icon from the Mac bundle.

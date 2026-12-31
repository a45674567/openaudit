# Astryx evaluation · 0.33

**Decision — defer adoption.** OpenAudit and Astryx both use React 19. The published beta 0.7.36 Theme and Button work without a new production build plugin. The synthetic risk register filters open risks and reveals responses. It has no connection to the workspace, vault, imports or network. The neutral theme uses system fonts here. The table and layout are shared semantic HTML. This tests a modest substitution and leaves complex grids, date entry, document review and native controls unevaluated.

## Reproduce

In this directory, with Node 24, Python Playwright and Chromium installed, run

```sh
npm ci --ignore-scripts
npm audit --audit-level=high
npm run build
python offline.py
```

Open either local dist directory's index.html in a browser that allows local scripts or serve the directory on loopback. The test fulfils requests directly from local build assets in an offline Chromium context, rejects unexpected URLs and checks keyboard filtering, details and reset in both builds. Pass a screenshot directory to offline.py if desired.

## Cost

Measured with esbuild 0.28.2, minification and gzip level 9 per file. Bytes exclude the identical HTML shell, developer dependencies and optional web fonts.

| Screen | JS | CSS | JS gzip | CSS gzip | Total gzip |
| --- | ---: | ---: | ---: | ---: | ---: |
| Plain React | 225116 | 555 | 69726 | 357 | 70083 |
| Astryx | 542950 | 377711 | 175922 | 57102 | 233024 |

The increase was 162941 bytes compressed. Actual incremental cost in the production bundle would depend on shared dependencies, chunking and theme selection. The beta API and generated tokens may change. Its reset and global theme rules need containment to preserve the SwiftUI bridge, Fluent styles and workpaper layout. An initial browser-only adapter and regression review would take an estimated 3–5 developer days. Migrating every form would require a separate inventory, offline cache measurements, accessibility review and platform testing.

There is no root dependency, service worker entry, Docker build input or desktop import. The package and lockfile are independent. Keep generated assets out of releases. Revisit after a stable API and an agreed bundle budget, with a firm usability trial on synthetic data. Consult the [project and licence review](../../docs/MILESTONES.md) before reuse.

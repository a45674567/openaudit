# Optional local Excel adapter

The normal export stays macro-free. Extract the full ZIP before using Testing → Evidence links. The Evidence worksheet links the PDF, highlighted image and original SHA-256. Refresh by exporting a new workbook after changing an engagement. Packaged workpapers are offline snapshots.

For firms that already permit reviewed VBA add-ins, import OpenAudit.bas into a blank add-in project on a development machine. Review, compile, sign under the firm's own policy and distribute as an Excel add-in (.xlam). Never relax macro policy or trust an unsigned download. No Office.js CDN or running server is needed.

With a synthetic workbook open, select a transaction on Testing and run OpenAuditFindEvidence. The command navigates to the first corresponding Evidence row. In a disposable copy on Testing, enter `=OpenAuditSource(A2,1)` to display a filename and digest. Use 2 for a second link. Missing references yield #N/A. The function reads the caller workbook only. A recalculation reflects local worksheet changes. It neither validates file bytes nor retrieves live client records.

Before distribution on each supported Excel platform, test no match, multiple documents, reordered rows, a deleted Evidence sheet, recalculation and disabled macros. There is no compiled or signed VBA artefact in this repository.

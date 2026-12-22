import JSZip from "jszip";
import { requestIssue, type Representations } from "./representations.ts";

const xml = (s: string) =>
  s
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
// Only the requested text and addressee fields belong in the editable letter.
export async function managementLetter(
  p: Representations,
  entity: string,
  revision: string,
) {
  const problem = requestIssue(p);
  if (problem) throw Error(problem);
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    "_rels/.rels",
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  function para(s: string, size = 22, bold = false, color = "243448") {
    const body = xml(s)
      .split(/\r?\n/)
      .map((v) => '<w:t xml:space="preserve">' + v + "</w:t>")
      .join("<w:br/>");
    return (
      "<w:p><w:pPr>" +
      (bold ? "<w:keepNext/>" : "") +
      '<w:spacing w:after="180" w:line="284" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>' +
      (bold ? "<w:b/>" : "") +
      '<w:color w:val="' +
      color +
      '"/><w:sz w:val="' +
      size +
      '"/></w:rPr>' +
      body +
      "</w:r></w:p>"
    );
  }
  const body = [
    para(
      "OPENAUDIT    /    SYNTHETIC DRAFT    /    DO NOT ISSUE",
      18,
      true,
      "905020",
    ),
    para("Management representation letter", 38, true, "183A63"),
    para(entity, 28, true),
    para("Date of letter   ____________________"),
    para("To " + p.auditor),
    para("Financial report and periods covered", 22, true),
    para(
      p.periods +
        "\nPeriod ended " +
        p.periodEnd +
        "\nReporting framework   " +
        p.framework,
    ),
    para(
      "In connection with your audit, we make the following representations to the best of our knowledge and belief, having made the enquiries we consider necessary.",
    ),
    ...p.clauses.map((c, i) => para(i + 1 + ".   " + c.wording)),
    para("For and on behalf of " + entity, 22, true),
    ...p.management
      .split("\n")
      .filter((s) => s.trim())
      .flatMap((s) => [
        para(s, 22, true),
        para(
          "Signature   ____________________________________      Date   ______________",
        ),
      ]),
    para(
      "Requested return date   " + p.due + "    /    Reference " + revision,
      16,
      false,
      "536A82",
    ),
  ].join("");
  zip.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      body +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:right="1300" w:bottom="1200" w:left="1300" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>',
  );
  return zip.generateAsync({ type: "uint8array" });
}

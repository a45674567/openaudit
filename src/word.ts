import JSZip from "jszip";
const xml = (s: string) =>
  s
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function wordDraft(
  render: (
    para: (s: string, size?: number, bold?: boolean, color?: string) => string,
  ) => string[],
  linked: {
    caption: string;
    current: string;
    prior: string;
    source: string;
  }[] = [],
) {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      (linked.length
        ? '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>'
        : "") +
      "</Types>",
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
  let body = render(para).join("");
  if (linked.length) {
    // Field instructions and variable names are generated locally. Captions
    // and source text must never become Word instructions or external links.
    const vars: string[] = [];
    function amount(index: number, period: "Current" | "Prior", value: string) {
      if (!/^-?\d+\.\d{2}$/.test(value)) throw Error("Expected signed AUD.");
      const key = "OA_" + (index + 1) + "_" + period;
      vars.push('<w:docVar w:name="' + key + '" w:val="' + value + '"/>');
      return (
        '<w:fldSimple w:instr=" DOCVARIABLE ' +
        key +
        ' "><w:r><w:t>' +
        value +
        "</w:t></w:r></w:fldSimple>"
      );
    }
    linked.forEach((line, i) => {
      if (!i || line.source !== linked[i - 1].source)
        body += para(line.source, 20, true);
      body +=
        '<w:p><w:r><w:t xml:space="preserve">' +
        xml(line.caption) +
        " · </w:t></w:r>" +
        amount(i, "Current", line.current) +
        '<w:r><w:t xml:space="preserve"> · prior </w:t></w:r>' +
        amount(i, "Prior", line.prior) +
        "</w:p>";
    });
    zip.file(
      "word/settings.xml",
      '<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docVars>' +
        vars.join("") +
        "</w:docVars></w:settings>",
    );
    zip.file(
      "word/_rels/document.xml.rels",
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>',
    );
  }
  zip.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      body +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:right="1300" w:bottom="1200" w:left="1300" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>',
  );
  return zip.generateAsync({ type: "uint8array" });
}

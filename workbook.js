/* Classeur local sans dépendance. Les libellés sont des chaînes OOXML, jamais des formules. */
"use strict";
window.LolaWorkbook = (() => {
  const encode = text => new TextEncoder().encode(text);
  const xml = s => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;");

  // Petites archives ZIP non compressées, CRC-32 standard. Aucun envoi des données.
  function archive(files) {
    const parts = [], directory = [];
    let offset = 0;
    const bytes = (...values) => Uint8Array.from(values.flatMap(([n, size]) =>
      Array.from({ length: size }, (_, i) => (n >>> (8 * i)) & 255)));
    const word = n => [n, 2], long = n => [n, 4];
    for (const [path, content] of Object.entries(files)) {
      const data = content instanceof Uint8Array ? content : encode(content), name = encode(path);
      let crc = -1;
      for (const value of data) {
        crc ^= value;
        for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
      }
      const fields = [word(20), word(0), word(0), word(0), word(33), long(~crc),
        long(data.length), long(data.length), word(name.length), word(0)];
      const local = bytes(long(0x04034b50), ...fields);
      parts.push(local, name, data);
      directory.push(bytes(long(0x02014b50), word(20), ...fields, word(0), word(0),
        word(0), long(0), long(offset)), name);
      offset += local.length + name.length + data.length;
    }
    const count = directory.length / 2;
    return new Blob([...parts, ...directory, bytes(long(0x06054b50), word(0), word(0),
      word(count), word(count), long(directory.reduce((s, x) => s + x.length, 0)), long(offset), word(0))],
      { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }

  const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pkg = "http://schemas.openxmlformats.org/package/2006";
  const styles = `<styleSheet xmlns="${ns}">
    <numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00;[Red]-#,##0.00;0.00"/></numFmts>
    <fonts count="3">${["192E40","FFFFFF","245861"].map((color,i) =>
      `<font>${i ? "<b/>" : ""}<sz val="11"/><color rgb="FF${color}"/><name val="Calibri"/></font>`).join("")}</fonts>
    <fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
    ${["192E40","E4EBED","F4F5F5"].map(color => `<fill><patternFill patternType="solid"><fgColor rgb="FF${color}"/><bgColor indexed="64"/></patternFill></fill>`).join("")}</fills>
    <borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
    <cellXfs count="8">${[[0,0],[1,2],[2,3],[0,0,164],[0,4,164],[2,3,164],[0,4],[0,0]].map(([font,fill,fmt=0],i) =>
      `<xf numFmtId="${fmt}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyNumberFormat="1" applyFill="1" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="${i===7?1:0}"/></xf>`).join("")}</cellXfs>
    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  // Schéma volontairement borné à 26 colonnes. Les montants gardent leur précision de calcul.
  function worksheet({ title, note, headings, rows, totals, widths, levels = [] }) {
    const col = i => String.fromCharCode(65 + i);
    const last = col(headings.length - 1);
    const line = (values, n, style, height = 19) =>
      `<row r="${n}" ht="${height}" customHeight="1">${values.map((v,i) => {
        const numeric = typeof v === "number" && Number.isFinite(v);
        const s = style === 2 && numeric ? 5 : style ?? (numeric ? 3 + n % 2 : n % 2 ? 6 : 0);
        return `<c r="${col(i)}${n}" s="${s}" ${numeric ? `t="n"><v>${v}</v>` : `t="inlineStr"><is><t>${xml(v ?? "—")}</t></is>`}</c>`;
      }).join("")}</row>`;
    return `<worksheet xmlns="${ns}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
      <sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane xSplit="1" ySplit="3" topLeftCell="B4" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>
      <cols>${widths.map((w,i) => `<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join("")}</cols>
      <sheetData>${line([title],1,1,32)}${line([note],2,7,44)}${line(headings,3,2,25)}
      ${rows.map((r,i)=>line(r,i+4,levels[i] ? 2 : undefined,levels[i]?24:20)).join("")}${totals ? line(totals,rows.length+4,2,26) : ""}</sheetData>
      <mergeCells count="2"><mergeCell ref="A1:${last}1"/><mergeCell ref="A2:${last}2"/></mergeCells>
      <pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
      <pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
      <headerFooter><oddFooter>&amp;LVilla Candia · LOLA&amp;R&amp;P / &amp;N</oddFooter></headerFooter></worksheet>`;
  }

  function create(sheets) {
    const type = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
    const link = (id, kind, path) => `<Relationship Id="rId${id}" Type="${rel}/${kind}" Target="${path}"/>`;
    const files = {
      "[Content_Types].xml": `<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="${type}worksheet+xml"/>`).join("")}</Types>`,
      "_rels/.rels": `<Relationships xmlns="${pkg}/relationships">${link(1,"officeDocument","xl/workbook.xml")}</Relationships>`,
      "xl/workbook.xml": `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${sheets.map((s,i)=>`<sheet name="${xml(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join("")}</sheets><definedNames>${sheets.map((s,i)=>`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${xml(s.name)}'!$1:$3</definedName>`).join("")}</definedNames></workbook>`,
      "xl/_rels/workbook.xml.rels": `<Relationships xmlns="${pkg}/relationships">${sheets.map((_,i)=>link(i+1,"worksheet","worksheets/sheet"+(i+1)+".xml")).join("")}${link(sheets.length+1,"styles","styles.xml")}</Relationships>`,
      "xl/styles.xml": styles,
    };
    sheets.forEach((s,i)=>{ files["xl/worksheets/sheet"+(i+1)+".xml"] = worksheet(s); });
    return archive(files);
  }

  function download(sheets, file) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(create(sheets));
    a.download = file + ".xlsx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  return Object.freeze({ create, download, archive });
})();

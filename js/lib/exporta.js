// Exportação de pagamentos para planilha, sem biblioteca.
// Um arquivo .xlsx é um ZIP de pequenos XML; aqui o ZIP é gravado sem compressão.
import { dataBR } from "./formato.js";

const enc = new TextEncoder();
const crcTab = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = crcTab[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const u16 = (v) => [v & 255, (v >> 8) & 255];
const u32 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];

function zip(arquivos) {
  const locais = [], centrais = [];
  let pos = 0;
  for (const a of arquivos) {
    const nome = enc.encode(a.nome), dados = enc.encode(a.texto), crc = crc32(dados);
    const comum = [...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(dados.length), ...u32(dados.length), ...u16(nome.length), ...u16(0)];
    locais.push(Uint8Array.from([0x50, 0x4b, 3, 4, ...comum]), nome, dados);
    centrais.push(Uint8Array.from([0x50, 0x4b, 1, 2, ...u16(20), ...comum, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(pos)]), nome);
    pos += 30 + nome.length + dados.length;
  }
  const tamCentral = centrais.reduce((s, p) => s + p.length, 0);
  const fim = Uint8Array.from([0x50, 0x4b, 5, 6, ...u16(0), ...u16(0), ...u16(arquivos.length), ...u16(arquivos.length), ...u32(tamCentral), ...u32(pos), ...u16(0)]);
  return new Blob([...locais, ...centrais, fim], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const serial = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000 + 25569; // dias desde 30/12/1899

// linhas: [{ data: "AAAA-MM-DD", cliente, valor }]
function xlsxPagamentos(linhas) {
  const n = linhas.length;
  const cel = (ref, estilo, v) => `<c r="${ref}" s="${estilo}">${v}</c>`;
  const texto = (t) => `<is><t>${esc(t)}</t></is>`;
  let rows = `<row r="1">${["Data", "Cliente", "Valor (R$)"].map((t, i) => `<c r="${"ABC"[i]}1" s="1" t="inlineStr">${texto(t)}</c>`).join("")}</row>`;
  linhas.forEach((l, i) => {
    const r = i + 2;
    rows += `<row r="${r}"><c r="A${r}" s="2"><v>${serial(l.data)}</v></c><c r="B${r}" t="inlineStr">${texto(l.cliente)}</c><c r="C${r}" s="3"><v>${l.valor}</v></c></row>`;
  });
  const t = n + 3, soma = linhas.reduce((s, l) => s + l.valor, 0);
  rows += `<row r="${t}"><c r="B${t}" s="5" t="inlineStr">${texto("Total")}</c><c r="C${t}" s="4"><f>SUM(C2:C${n + 1})</f><v>${soma}</v></c></row>`;
  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
  const cab = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  return zip([
    { nome: "[Content_Types].xml", texto: `${cab}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { nome: "_rels/.rels", texto: `${cab}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { nome: "xl/workbook.xml", texto: `${cab}<workbook ${ns} xmlns:r="${rel}"><sheets><sheet name="Pagamentos" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { nome: "xl/_rels/workbook.xml.rels", texto: `${cab}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>` },
    { nome: "xl/styles.xml", texto: `${cab}<styleSheet ${ns}><numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;R$&quot;\\ #,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFC73F12"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="2" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` },
    { nome: "xl/worksheets/sheet1.xml", texto: `${cab}<worksheet ${ns}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="14" customWidth="1"/><col min="2" max="2" width="32" customWidth="1"/><col min="3" max="3" width="16" customWidth="1"/></cols><sheetData>${rows}</sheetData>${n ? `<autoFilter ref="A1:C${n + 1}"/>` : ""}</worksheet>` },
  ]);
}

// CSV para Excel em português: separador ";", vírgula decimal e BOM para os acentos.
function csvPagamentos(linhas) {
  const campo = (t) => (/[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t);
  const corpo = linhas.map((l) => [dataBR(l.data), campo(l.cliente), l.valor.toFixed(2).replace(".", ",")].join(";"));
  return new Blob(["﻿", ["Data;Cliente;Valor (R$)", ...corpo].join("\r\n"), "\r\n"], { type: "text/csv;charset=utf-8" });
}

function baixa(blob, nome) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: nome });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export const baixaPlanilha = (linhas, nome) => baixa(xlsxPagamentos(linhas), nome + ".xlsx");
export const baixaCsv = (linhas, nome) => baixa(csvPagamentos(linhas), nome + ".csv");

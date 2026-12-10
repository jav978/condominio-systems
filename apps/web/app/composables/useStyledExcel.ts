// Generador nativo de libros Excel (.xlsx OpenXML) con estilos corporativos, bordes, formato moneda y fórmulas vivas (=SUM, multiplicación por alícuota y tasa BCV) sin dependencias pesadas.

export type ExcelCellStyle =
  | 'title'
  | 'subtitle'
  | 'metaLabel'
  | 'metaValue'
  | 'metaNumber'
  | 'metaRate'
  | 'header'
  | 'headerRight'
  | 'headerCenter'
  | 'cell'
  | 'cellZebra'
  | 'center'
  | 'centerZebra'
  | 'moneyUsd'
  | 'moneyUsdZebra'
  | 'moneyVes'
  | 'moneyVesZebra'
  | 'subtotalLabel'
  | 'subtotalUsd'
  | 'totalNavyLabel'
  | 'totalNavyUsd'
  | 'totalNavyVes'
  | 'statusGood'
  | 'statusBad';

export interface ExcelCell {
  v?: string | number | null;
  f?: string; // Fórmula de Excel sin '=' inicial, ej. 'SUM(C10:C16)' o 'D18*$F$5'
  s?: ExcelCellStyle;
  colSpan?: number;
}

const STYLE_MAP: Record<ExcelCellStyle, number> = {
  cell: 0,
  title: 1,
  subtitle: 2,
  metaLabel: 3,
  metaValue: 4,
  metaNumber: 5,
  metaRate: 6,
  header: 7,
  headerRight: 8,
  headerCenter: 9,
  cellZebra: 10,
  center: 11,
  centerZebra: 12,
  moneyUsd: 13,
  moneyUsdZebra: 14,
  moneyVes: 15,
  moneyVesZebra: 16,
  subtotalLabel: 17,
  subtotalUsd: 18,
  totalNavyLabel: 19,
  totalNavyUsd: 20,
  totalNavyVes: 21,
  statusGood: 22,
  statusBad: 23,
};

function escXml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(idx0: number): string {
  let n = idx0 + 1;
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

// CRC32 estándar para empaquetado ZIP Store (.xlsx OpenXML)
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipStore(files: Array<{ name: string; data: Uint8Array }>): Blob {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const crc = crc32(f.data);
    const size = f.data.byteLength;

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // Store
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x5821, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    localParts.push(local, f.data);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5821, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.byteLength + size;
  }

  const centralSize = centralParts.reduce((a, b) => a + b.byteLength, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, eocd] as BlobPart[], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="4">
    <numFmt numFmtId="164" formatCode="&quot;US$&quot; #,##0.00;(&quot;US$&quot; #,##0.00);&quot;US$&quot; 0.00"/>
    <numFmt numFmtId="165" formatCode="&quot;Bs.&quot; #,##0.00;(&quot;Bs.&quot; #,##0.00);&quot;Bs.&quot; 0.00"/>
    <numFmt numFmtId="166" formatCode="0.000000"/>
    <numFmt numFmtId="167" formatCode="#,##0.0000"/>
  </numFmts>
  <fonts count="8">
    <font><sz val="10"/><color rgb="FF191C1E"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FF1B3253"/><name val="Calibri"/></font>
    <font><sz val="9.5"/><color rgb="FF4B5563"/><name val="Calibri"/></font>
    <font><b/><sz val="9.5"/><color rgb="FF1B3253"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF191C1E"/><name val="Calibri"/></font>
    <font><b/><sz val="9.5"/><color rgb="FF15803D"/><name val="Calibri"/></font>
    <font><b/><sz val="9.5"/><color rgb="FFB91C1C"/><name val="Calibri"/></font>
  </fonts>
  <fills count="7">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1B3253"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEEF2F7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD1D5DB"/></left>
      <right style="thin"><color rgb="FFD1D5DB"/></right>
      <top style="thin"><color rgb="FFD1D5DB"/></top>
      <bottom style="thin"><color rgb="FFD1D5DB"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FF1B3253"/></left>
      <right style="thin"><color rgb="FF1B3253"/></right>
      <top style="medium"><color rgb="FF1B3253"/></top>
      <bottom style="medium"><color rgb="FF1B3253"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="24">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" applyFont="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" applyFont="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="0" borderId="1" applyFont="1" applyBorder="1"><alignment vertical="center"/></xf>
    <xf numFmtId="166" fontId="5" fillId="0" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="167" fontId="5" fillId="0" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="3" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="3" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="2" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>
    <xf numFmtId="164" fontId="3" fillId="4" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="2" borderId="2" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>
    <xf numFmtId="164" fontId="4" fillId="2" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="4" fillId="2" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="6" fillId="5" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="7" fillId="6" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
}

export function downloadStyledXlsx(opts: {
  filename: string;
  sheetName: string;
  colWidths: number[];
  rows: Array<Array<ExcelCell | null>>;
}) {
  if (!import.meta.client) return;
  const enc = new TextEncoder();
  const merges: string[] = [];

  const colsXml = opts.colWidths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const rowsXml = opts.rows
    .map((row, rIdx) => {
      const rNum = rIdx + 1;
      const height = rIdx === 0 ? ' ht="24" customHeight="1"' : ' ht="19" customHeight="1"';
      let cIdx = 0;
      const cellsXml: string[] = [];

      for (const cell of row) {
        if (!cell) {
          cIdx++;
          continue;
        }
        const startCol = colLetter(cIdx);
        const ref = `${startCol}${rNum}`;
        const styleId = STYLE_MAP[cell.s ?? 'cell'] ?? 0;

        if (cell.colSpan && cell.colSpan > 1) {
          const endCol = colLetter(cIdx + cell.colSpan - 1);
          merges.push(`<mergeCell ref="${startCol}${rNum}:${endCol}${rNum}"/>`);
        }

        if (cell.f) {
          const numVal = typeof cell.v === 'number' ? `<v>${cell.v}</v>` : '';
          cellsXml.push(`<c r="${ref}" s="${styleId}"><f>${escXml(cell.f)}</f>${numVal}</c>`);
        } else if (typeof cell.v === 'number' && !Number.isNaN(cell.v)) {
          cellsXml.push(`<c r="${ref}" s="${styleId}"><v>${cell.v}</v></c>`);
        } else if (cell.v !== undefined && cell.v !== null && cell.v !== '') {
          cellsXml.push(
            `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t>${escXml(String(cell.v))}</t></is></c>`,
          );
        } else {
          cellsXml.push(`<c r="${ref}" s="${styleId}"/>`);
        }

        if (cell.colSpan && cell.colSpan > 1) {
          for (let k = 1; k < cell.colSpan; k++) {
            const mRef = `${colLetter(cIdx + k)}${rNum}`;
            cellsXml.push(`<c r="${mRef}" s="${styleId}"/>`);
          }
          cIdx += cell.colSpan;
        } else {
          cIdx++;
        }
      }
      return `<row r="${rNum}"${height}>${cellsXml.join('')}</row>`;
    })
    .join('');

  const mergeXml = merges.length ? `<mergeCells count="${merges.length}">${merges.join('')}</mergeCells>` : '';

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0" showGridLines="1"/></sheetViews>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
  ${mergeXml}
</worksheet>`;

  const safeSheet = escXml(opts.sheetName.slice(0, 31));

  const files = [
    {
      name: '[Content_Types].xml',
      data: enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`),
    },
    {
      name: '_rels/.rels',
      data: enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`),
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`),
    },
    {
      name: 'xl/workbook.xml',
      data: enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="${safeSheet}" sheetId="1" r:id="rId1"/></sheets>
  <calcPr fullCalcOnLoad="1"/>
</workbook>`),
    },
    { name: 'xl/styles.xml', data: enc.encode(buildStylesXml()) },
    { name: 'xl/worksheets/sheet1.xml', data: enc.encode(sheetXml) },
  ];

  const blob = buildZipStore(files);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = opts.filename.endsWith('.xlsx') ? opts.filename : `${opts.filename}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

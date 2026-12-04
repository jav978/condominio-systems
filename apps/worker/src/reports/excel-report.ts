import ExcelJS from 'exceljs';

export interface ReportTableInput {
  condominiumName: string;
  title: string;
  subtitle: string;
  columns: Array<{ header: string; key: string; width?: number; isMoney?: boolean }>;
  rows: Array<Record<string, unknown>>;
}

/**
 * Genera un libro Excel (.xlsx) institucional con membrete, encabezados estilizados,
 * formato numérico de moneda, autofiltro y fila de totales con fórmulas SUM.
 */
export async function buildExcelReportBuffer(input: ReportTableInput): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'CondominioSystems';
  wb.created = new Date();

  const sheet = wb.addWorksheet('Reporte', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  // Membrete
  sheet.mergeCells(1, 1, 1, input.columns.length);
  sheet.getCell(1, 1).value = input.condominiumName;
  sheet.getCell(1, 1).font = { size: 14, bold: true, color: { argb: 'FF1B3253' } };

  sheet.mergeCells(2, 1, 2, input.columns.length);
  sheet.getCell(2, 1).value = `${input.title} — ${input.subtitle}`;
  sheet.getCell(2, 1).font = { size: 11, color: { argb: 'FF434655' } };

  // Encabezados en fila 4
  const headerRow = sheet.getRow(4);
  input.columns.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = col.header;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B3253' } };
    cell.alignment = { vertical: 'middle', horizontal: col.isMoney ? 'right' : 'left' };
    sheet.getColumn(idx + 1).width = col.width ?? 20;
  });
  headerRow.height = 24;

  // Datos
  const dataStartRow = 5;
  input.rows.forEach((rowData, rIdx) => {
    const row = sheet.getRow(dataStartRow + rIdx);
    input.columns.forEach((col, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      const raw = rowData[col.key];
      if (col.isMoney) {
        cell.value = Number(raw ?? 0);
        cell.numFmt = '#,##0.00';
        cell.alignment = { horizontal: 'right' };
      } else {
        cell.value = raw !== undefined && raw !== null ? String(raw) : '';
      }
    });
  });

  // Fila de totales con fórmulas SUM
  if (input.rows.length > 0) {
    const totalRowNum = dataStartRow + input.rows.length;
    const totalRow = sheet.getRow(totalRowNum);
    totalRow.getCell(1).value = 'TOTAL';
    totalRow.getCell(1).font = { bold: true };

    input.columns.forEach((col, cIdx) => {
      if (col.isMoney) {
        const colLetter = sheet.getColumn(cIdx + 1).letter;
        const cell = totalRow.getCell(cIdx + 1);
        cell.value = { formula: `SUM(${colLetter}${dataStartRow}:${colLetter}${totalRowNum - 1})` };
        cell.numFmt = '#,##0.00';
        cell.font = { bold: true };
        cell.alignment = { horizontal: 'right' };
      }
    });
  }

  sheet.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4, column: input.columns.length },
  };

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}

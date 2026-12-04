import ExcelJS from 'exceljs';
import Papa from 'papaparse';

export interface ParsedDocumentOutput {
  parsedData: Record<string, unknown>;
  confidence: number;
  errors: string[];
}

export async function parseExcelBuffer(
  buffer: Buffer,
  columnMap: Record<string, string>,
  options: { sheetName?: string | null; headerRow?: number } = {},
): Promise<ParsedDocumentOutput> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

  const sheet = options.sheetName
    ? workbook.getWorksheet(options.sheetName)
    : workbook.worksheets[0];

  if (!sheet) {
    return { parsedData: {}, confidence: 0, errors: ['No se encontró una hoja válida en el Excel.'] };
  }

  const startRow = (options.headerRow ?? 1) + 1;
  const rows: Array<Record<string, unknown>> = [];
  const errors: string[] = [];

  for (let r = startRow; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const mapped: Record<string, unknown> = {};
    let hasValue = false;

    for (const [field, colLetter] of Object.entries(columnMap)) {
      const cell = row.getCell(colLetter);
      const val = cell.value;
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        hasValue = true;
        mapped[field] =
          typeof val === 'object' && 'result' in val ? (val as { result: unknown }).result : val;
      }
    }
    if (hasValue) rows.push(mapped);
  }

  if (rows.length === 0) {
    errors.push('No se detectaron filas con datos usando la plantilla configurada.');
  }

  const first = rows[0] ?? {};
  const mappedFields = Object.keys(columnMap).length || 1;
  const filledFields = Object.keys(first).length;
  const confidence = rows.length > 0 ? Math.min(1, Number((filledFields / mappedFields).toFixed(3))) : 0;

  return {
    parsedData: {
      rowCount: rows.length,
      summary: first,
      rows,
    },
    confidence,
    errors,
  };
}

export function parseCsvBuffer(
  buffer: Buffer,
  columnMap: Record<string, string>,
): ParsedDocumentOutput {
  const text = buffer.toString('utf8');
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
  });

  const errors = parsed.errors.map((e) => `Fila ${e.row ?? '?'}: ${e.message}`);
  const rows = parsed.data.map((raw) => {
    const mapped: Record<string, unknown> = {};
    for (const [field, sourceHeader] of Object.entries(columnMap)) {
      if (raw[sourceHeader] !== undefined) {
        mapped[field] = raw[sourceHeader];
      }
    }
    return Object.keys(mapped).length > 0 ? mapped : raw;
  });

  const confidence = rows.length > 0 ? (errors.length === 0 ? 0.95 : 0.7) : 0;
  return {
    parsedData: {
      rowCount: rows.length,
      summary: rows[0] ?? {},
      rows,
    },
    confidence,
    errors,
  };
}

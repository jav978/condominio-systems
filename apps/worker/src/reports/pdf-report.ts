import PdfPrinter from 'pdfmake';
import type { TDocumentDefinitions } from 'pdfmake/interfaces.js';
import type { ReportTableInput } from './excel-report.js';

const fonts = {
  Helvetica: {
    normal: 'Helvetica',
    bold: 'Helvetica-Bold',
    italics: 'Helvetica-Oblique',
    bolditalics: 'Helvetica-BoldOblique',
  },
};

/**
 * Genera un documento PDF vectorial institucional con pdfmake (membrete y tablas).
 */
export async function buildPdfReportBuffer(input: ReportTableInput): Promise<Buffer> {
  const printer = new PdfPrinter(fonts);

  const headerCells = input.columns.map((c) => ({
    text: c.header,
    bold: true,
    color: '#FFFFFF',
    fillColor: '#1B3253',
    alignment: c.isMoney ? 'right' : 'left',
  }));

  const bodyRows = input.rows.map((r) =>
    input.columns.map((c) => {
      const val = r[c.key];
      return {
        text: c.isMoney ? Number(val ?? 0).toFixed(2) : String(val ?? ''),
        alignment: c.isMoney ? 'right' : 'left',
      };
    }),
  );

  const docDefinition: TDocumentDefinitions = {
    pageSize: 'LETTER',
    pageOrientation: 'portrait',
    defaultStyle: { font: 'Helvetica', fontSize: 9, color: '#191C1E' },
    pageMargins: [36, 40, 36, 40],
    watermark: {
      text: input.condominiumName.toUpperCase(),
      color: '#1B3253',
      opacity: 0.07,
      bold: true,
      fontSize: 42,
    },
    content: [
      { text: input.condominiumName, fontSize: 16, bold: true, color: '#1B3253' },
      { text: input.title, fontSize: 12, bold: true, margin: [0, 4, 0, 2] },
      { text: input.subtitle, fontSize: 9, color: '#434655', margin: [0, 0, 0, 12] },
      {
        table: {
          headerRows: 1,
          widths: input.columns.map(() => '*'),
          body: [headerCells as any, ...(bodyRows as any)],
        },
        layout: 'lightHorizontalLines',
      },
    ],
    footer: (currentPage: number, pageCount: number) => ({
      text: `CondominioSystems · Página ${currentPage} de ${pageCount}`,
      alignment: 'right',
      fontSize: 8,
      color: '#737686',
      margin: [0, 10, 32, 0],
    }),
  };

  return new Promise<Buffer>((resolve, reject) => {
    const pdfDoc = printer.createPdfKitDocument(docDefinition);
    const chunks: Buffer[] = [];
    pdfDoc.on('data', (chunk: Buffer) => chunks.push(chunk));
    pdfDoc.on('end', () => resolve(Buffer.concat(chunks)));
    pdfDoc.on('error', reject);
    pdfDoc.end();
  });
}

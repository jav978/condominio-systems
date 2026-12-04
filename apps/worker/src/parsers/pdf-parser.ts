import type { ParsedDocumentOutput } from './excel-parser.js';

const DEFAULT_PDF_RULES: Record<string, string> = {
  reference: '(?:Ref(?:erencia)?|Comprobante|Factura|N[°º])[:\\s#]*([A-Z0-9-]{4,30})',
  amount: '(?:Total|Monto|Importe|US\\$|USD|\\$)[:\\s]*([0-9]+(?:[.,][0-9]{1,2})?)',
  paidAt: '(\\d{4}-\\d{2}-\\d{2}|\\d{2}/\\d{2}/\\d{4})',
  unitCode: '\\b([A-Z]{1,3}-\\d{2}-\\d{2})\\b',
};

/**
 * Aplica reglas regex sobre el texto extraído de un PDF para obtener campos estructurados.
 */
export function extractFieldsFromPdfText(
  text: string,
  rules: Record<string, string> = DEFAULT_PDF_RULES,
): ParsedDocumentOutput {
  const activeRules = Object.keys(rules).length > 0 ? rules : DEFAULT_PDF_RULES;
  const parsedData: Record<string, unknown> = {};
  const errors: string[] = [];

  for (const [field, pattern] of Object.entries(activeRules)) {
    try {
      const re = new RegExp(pattern, 'i');
      const match = text.match(re);
      if (match?.[1]) {
        parsedData[field] = match[1].trim();
      }
    } catch {
      errors.push(`Expresión regular inválida para campo '${field}'.`);
    }
  }

  const totalFields = Object.keys(activeRules).length || 1;
  const foundFields = Object.keys(parsedData).length;
  const confidence = Number((foundFields / totalFields).toFixed(3));

  if (foundFields === 0) {
    errors.push('No se pudieron extraer campos del texto del PDF (posible documento escaneado).');
  }

  return {
    parsedData: {
      ...parsedData,
      textPreview: text.slice(0, 1000),
    },
    confidence,
    errors,
  };
}

export async function parsePdfBuffer(
  buffer: Buffer,
  rules?: Record<string, string>,
): Promise<ParsedDocumentOutput> {
  // Importación dinámica para evitar lectura de archivos de prueba al cargar pdf-parse
  const pdfParseMod = (await import('pdf-parse')) as unknown as {
    default: (buf: Buffer) => Promise<{ text: string }>;
  };
  const data = await pdfParseMod.default(buffer);
  return extractFieldsFromPdfText(data.text ?? '', rules);
}

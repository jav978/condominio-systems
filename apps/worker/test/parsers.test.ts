import { describe, expect, it } from 'vitest';
import {
  extractCondominiumSlugFromAddress,
  validateAttachment,
} from '../src/lib/attachment-security.js';
import { extractFieldsFromPdfText } from '../src/parsers/pdf-parser.js';

describe('Fase 3 — Seguridad de adjuntos y enrutamiento de correo', () => {
  it('permite xlsx/pdf dentro de tamaño y rechaza xlsm/exe', () => {
    expect(validateAttachment('factura-nov.xlsx', 1024 * 50).allowed).toBe(true);
    expect(validateAttachment('comprobante.pdf', 1024 * 200).allowed).toBe(true);
    expect(validateAttachment('macro-maliciosa.xlsm', 1024 * 10).allowed).toBe(false);
    expect(validateAttachment('virus.exe', 1024).allowed).toBe(false);
  });

  it('extrae el slug del condominio desde alias +slug', () => {
    expect(extractCondominiumSlugFromAddress('facturas+torre-negrin@condo.test')).toBe(
      'torre-negrin',
    );
    expect(extractCondominiumSlugFromAddress('general@condo.test')).toBeNull();
  });
});

describe('Fase 3 — Extractor de campos PDF', () => {
  it('extrae referencia, monto, fecha y unidad de un comprobante de pago', () => {
    const sample = `
      COMPROBANTE DE TRANSFERENCIA
      Referencia: TRF-99887766
      Fecha: 2026-11-28
      Unidad: TA-04-02
      Monto: US$ 145.50
    `;
    const result = extractFieldsFromPdfText(sample);
    expect(result.parsedData.reference).toBe('TRF-99887766');
    expect(result.parsedData.amount).toBe('145.50');
    expect(result.parsedData.paidAt).toBe('2026-11-28');
    expect(result.parsedData.unitCode).toBe('TA-04-02');
    expect(result.confidence).toBe(1);
    expect(result.errors).toHaveLength(0);
  });
});

import { describe, expect, it } from 'vitest';
import { evaluateAliquots } from '../src/domain/structure/aliquot.js';
import { validateUnitPayload } from '../src/services/units/units.service.js';
import { normalizePersonEmail } from '../src/services/person-emails/person-emails.service.js';

describe('Fase 2 — Validación exacta de alícuotas', () => {
  it('detecta suma exacta de 100.000000 % con 40 unidades de 2.5 %', () => {
    const aliquots = Array.from({ length: 40 }, () => '2.500000');
    const summary = evaluateAliquots(aliquots);
    expect(summary.totalUnits).toBe(40);
    expect(summary.sum).toBe('100.000000');
    expect(summary.isExact100).toBe(true);
    expect(summary.diffFrom100).toBe('0.000000');
  });

  it('detecta faltante o excedente sin errores de punto flotante', () => {
    const under = evaluateAliquots(['33.333333', '33.333333', '33.333333']);
    expect(under.isExact100).toBe(false);
    expect(under.diffFrom100).toBe('0.000001');
  });
});

describe('Fase 2 — Validaciones de unidades y correos CRM', () => {
  it('normaliza código de unidad a mayúsculas y rechaza alícuotas fuera de 0..100', () => {
    const okCtx: any = { data: { code: ' ta-01-01 ', aliquot: 2.5 } };
    validateUnitPayload(okCtx);
    expect(okCtx.data.code).toBe('TA-01-01');
    expect(okCtx.data.aliquot).toBe('2.500000');

    const badCtx: any = { data: { code: 'TA-01-02', aliquot: 105 } };
    expect(() => validateUnitPayload(badCtx)).toThrow(/entre 0 y 100/i);
  });

  it('normaliza correos de personas a minúsculas y rechaza formatos inválidos', () => {
    const okCtx: any = { data: { email: '  Propietario01@Example.Test ' } };
    normalizePersonEmail(okCtx);
    expect(okCtx.data.email).toBe('propietario01@example.test');

    const badCtx: any = { data: { email: 'correo-invalido' } };
    expect(() => normalizePersonEmail(badCtx)).toThrow(/inválido/i);
  });
});

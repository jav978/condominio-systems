import { describe, expect, it } from 'vitest';
import { evaluateClockIntegrity } from '../src/domain/security/clock-guard.js';
import { sanitizeQueryObject, securityQueryGuard } from '../src/hooks/security-guard.js';

describe('Seguridad — Anti-SQLi, URL inválida y reloj anti-fraude', () => {
  it('bloquea operadores peligrosos y nombres de columna con inyección SQL', () => {
    expect(() => sanitizeQueryObject({ name: { $regex: '.*' } })).toThrow(/no permitido/i);
    expect(() => sanitizeQueryObject({ "id; DROP TABLE users;--": '1' })).toThrow(/inválido/i);
    expect(() => sanitizeQueryObject({ status: 'APPROVED', '$sort': { created_at: -1 } })).not.toThrow();
  });

  it('rechaza identificadores inválidos en la URL', async () => {
    const guard = securityQueryGuard();
    await expect(
      guard({ id: "1' OR '1'='1", params: {} } as any),
    ).rejects.toThrow(/Identificador de recurso inválido/i);
  });

  it('detecta manipulación hacia atrás del reloj del sistema operativo / BIOS', () => {
    const hwm = Date.parse('2026-11-30T20:00:00Z');
    const normal = Date.parse('2026-11-30T20:01:00Z');
    const tampered = Date.parse('2026-11-29T10:00:00Z');

    expect(evaluateClockIntegrity(normal, hwm).ok).toBe(true);
    expect(evaluateClockIntegrity(tampered, hwm).ok).toBe(false);
  });
});

import crypto from 'node:crypto';

export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode: 'EX', duration: number): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
}

export interface RefreshTokenRecord {
  userId: string;
  familyId: string;
  tokenHash: string;
  used: boolean;
  createdAt: string;
}

export interface IssuedRefreshToken {
  rawToken: string;
  familyId: string;
  expiresAt: Date;
}

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

/**
 * Gestor de refresh tokens opacos y rotativos en Redis con detección de reutilización.
 * Si un token ya rotado vuelve a presentarse, se revoca toda la familia de sesión.
 */
export class RefreshTokenManager {
  private readonly ttlSeconds: number;

  constructor(
    private readonly redis: RedisLike,
    ttlDays = Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 7),
  ) {
    this.ttlSeconds = Math.max(1, ttlDays) * 24 * 60 * 60;
  }

  private tokenKey(tokenHash: string): string {
    return `rt:tok:${tokenHash}`;
  }

  private familyKey(familyId: string): string {
    return `rt:fam:${familyId}`;
  }

  async issue(userId: string, existingFamilyId?: string): Promise<IssuedRefreshToken> {
    const familyId = existingFamilyId ?? crypto.randomUUID();
    const rawToken = crypto.randomBytes(48).toString('base64url');
    const tokenHash = hashToken(rawToken);

    const record: RefreshTokenRecord = {
      userId,
      familyId,
      tokenHash,
      used: false,
      createdAt: new Date().toISOString(),
    };

    await this.redis.set(this.tokenKey(tokenHash), JSON.stringify(record), 'EX', this.ttlSeconds);
    await this.redis.set(this.familyKey(familyId), JSON.stringify({ userId, active: true, currentHash: tokenHash }), 'EX', this.ttlSeconds);

    return {
      rawToken,
      familyId,
      expiresAt: new Date(Date.now() + this.ttlSeconds * 1000),
    };
  }

  async rotate(rawToken: string): Promise<{ userId: string; next: IssuedRefreshToken } | { error: 'INVALID' | 'REUSED' }> {
    const tokenHash = hashToken(rawToken);
    const rawRecord = await this.redis.get(this.tokenKey(tokenHash));
    if (!rawRecord) {
      return { error: 'INVALID' };
    }

    const record = JSON.parse(rawRecord) as RefreshTokenRecord;
    const rawFamily = await this.redis.get(this.familyKey(record.familyId));
    if (!rawFamily) {
      return { error: 'INVALID' };
    }

    const family = JSON.parse(rawFamily) as { userId: string; active: boolean; currentHash: string };
    if (!family.active) {
      return { error: 'INVALID' };
    }

    // Detección de reuso: el token ya fue rotado o no es el vigente de la familia
    if (record.used || family.currentHash !== tokenHash) {
      await this.revokeFamily(record.familyId);
      return { error: 'REUSED' };
    }

    // Marcar el token actual como usado (manteniéndolo brevemente para detectar reuso)
    const usedRecord: RefreshTokenRecord = { ...record, used: true };
    await this.redis.set(this.tokenKey(tokenHash), JSON.stringify(usedRecord), 'EX', this.ttlSeconds);

    // Emitir el siguiente token en la misma familia
    const next = await this.issue(record.userId, record.familyId);
    return { userId: record.userId, next };
  }

  async revokeByToken(rawToken: string): Promise<void> {
    const tokenHash = hashToken(rawToken);
    const rawRecord = await this.redis.get(this.tokenKey(tokenHash));
    if (!rawRecord) return;
    const record = JSON.parse(rawRecord) as RefreshTokenRecord;
    await this.revokeFamily(record.familyId);
    await this.redis.del(this.tokenKey(tokenHash));
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.redis.del(this.familyKey(familyId));
  }
}

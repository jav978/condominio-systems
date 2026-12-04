import path from 'node:path';

const BLOCKED_EXTENSIONS = new Set(['xlsm', 'exe', 'bat', 'cmd', 'sh', 'js', 'vbs', 'ps1', 'zip']);

export interface AttachmentValidationResult {
  allowed: boolean;
  ext: string;
  reason?: string;
}

export function validateAttachment(
  filename: string,
  sizeBytes: number,
  allowedExtensions = (process.env.INGEST_ALLOWED_EXT ?? 'xlsx,xls,csv,pdf')
    .split(',')
    .map((s) => s.trim().toLowerCase()),
  maxMb = Number(process.env.INGEST_MAX_ATTACHMENT_MB ?? 15),
): AttachmentValidationResult {
  const ext = path.extname(filename).replace(/^\./, '').toLowerCase();
  if (!ext) {
    return { allowed: false, ext: '', reason: 'Adjunto sin extensión.' };
  }
  if (BLOCKED_EXTENSIONS.has(ext)) {
    return { allowed: false, ext, reason: `Extensión bloqueada por seguridad (.${ext}).` };
  }
  if (!allowedExtensions.includes(ext)) {
    return { allowed: false, ext, reason: `Extensión no permitida (.${ext}).` };
  }
  const maxBytes = maxMb * 1024 * 1024;
  if (sizeBytes <= 0 || sizeBytes > maxBytes) {
    return {
      allowed: false,
      ext,
      reason: `Tamaño inválido (${sizeBytes} bytes; máximo ${maxMb} MB).`,
    };
  }
  return { allowed: true, ext };
}

/**
 * Extrae el slug del condominio de un destinatario con subdirección:
 * ej. `facturas+torre-negrin@dominio.com` -> `torre-negrin`
 */
export function extractCondominiumSlugFromAddress(toAddress: string): string | null {
  const match = toAddress.trim().toLowerCase().match(/\+([a-z0-9-]+)@/);
  return match?.[1] ?? null;
}

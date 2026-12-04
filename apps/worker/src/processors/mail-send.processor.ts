import nodemailer from 'nodemailer';
import type { Knex } from 'knex';
import type { Logger } from 'pino';

export interface MailSendJobData {
  dispatchId: string;
  condominiumId: string;
}

function escapeHtml(input: unknown): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderEmailHtml(templateType: string, payload: Record<string, any>): string {
  const receipt = payload.receipt ?? {};
  const condo = receipt.condominium ?? {};
  const unit = receipt.unit ?? {};
  const customMessage = payload.customMessage ? `<p style="background:#f8fafc;border-left:4px solid #BA8F55;padding:12px;margin:16px 0;color:#1e293b;">${escapeHtml(payload.customMessage)}</p>` : '';

  let bodySection = '';

  if (templateType === 'DELINQUENCY_NOTICE' && payload.delinquency) {
    const del = payload.delinquency;
    const rows = (del.charges ?? [])
      .map(
        (c: any) => `
        <tr>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-family:monospace;">${escapeHtml(c.number)}</td>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(c.description)}</td>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:center;">${escapeHtml(c.dueDate)}</td>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">US$ ${escapeHtml(c.remainingUsd)}</td>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">Bs. ${escapeHtml(c.remainingVes)}</td>
        </tr>`,
      )
      .join('');

    bodySection = `
      <h2 style="color:#991b1b;font-size:18px;margin:0 0 8px;">Aviso de Saldo Pendiente / Morosidad</h2>
      <p style="margin:0 0 12px;color:#334155;">Estimado(a) <strong>${escapeHtml(unit.ownerName)}</strong> (${escapeHtml(condo.unitLabel || 'UNIDAD')} <strong>${escapeHtml(unit.code)}</strong>):</p>
      <p style="margin:0 0 16px;color:#334155;">Le informamos que a la fecha presenta un saldo pendiente por concepto de condominio:</p>
      ${customMessage}
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
        <thead>
          <tr style="background:#1B3253;color:#ffffff;">
            <th style="padding:8px;text-align:left;">Recibo</th>
            <th style="padding:8px;text-align:left;">Concepto</th>
            <th style="padding:8px;text-align:center;">Vencimiento</th>
            <th style="padding:8px;text-align:right;">Pendiente (US$)</th>
            <th style="padding:8px;text-align:right;">Equiv. Bs. (BCV)</th>
          </tr>
        </thead>
        <tbody>${rows || '<tr><td colspan="5" style="padding:10px;text-align:center;">Sin detalle de cuotas</td></tr>'}</tbody>
      </table>
      <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:6px;padding:14px;margin-bottom:16px;">
        <div style="font-size:14px;color:#7f1d1d;"><strong>TOTAL PENDIENTE: US$ ${escapeHtml(del.totalDueUsd)}</strong></div>
        <div style="font-size:13px;color:#991b1b;margin-top:4px;">Equivalente en Bolívares (Tasa BCV ${escapeHtml(del.bcvRate)} Bs./US$): <strong>Bs. ${escapeHtml(del.totalDueVes)}</strong></div>
      </div>
    `;
  } else {
    const expenseRows = (receipt.commonExpenses ?? [])
      .map(
        (e: any) => `
        <tr>
          <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:center;">${escapeHtml(e.number)}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(e.description)}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${escapeHtml(e.amount)}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${escapeHtml(e.aliquotAmount)}</td>
        </tr>`,
      )
      .join('');

    bodySection = `
      <h2 style="color:#1B3253;font-size:18px;margin:0 0 8px;">Relación de Gastos de Condominio — ${escapeHtml(receipt.periodLabel)}</h2>
      <p style="margin:0 0 12px;color:#334155;">
        <strong>${escapeHtml(condo.unitLabel || 'APARTAMENTO')}:</strong> ${escapeHtml(unit.code)} &nbsp;|&nbsp;
        <strong>Propietario:</strong> ${escapeHtml(unit.ownerName)} &nbsp;|&nbsp;
        <strong>Alícuota:</strong> ${escapeHtml(unit.aliquot)}% (${escapeHtml(unit.aliquotDecimal)})
      </p>
      ${customMessage}
      <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:16px;">
        <thead>
          <tr style="background:#1B3253;color:#ffffff;">
            <th style="padding:8px;text-align:center;width:40px;">N°</th>
            <th style="padding:8px;text-align:left;">Descripción de Gastos Comunes</th>
            <th style="padding:8px;text-align:right;">Monto (US$)</th>
            <th style="padding:8px;text-align:right;">Monto Alícuota (US$)</th>
          </tr>
        </thead>
        <tbody>
          ${expenseRows}
          <tr style="background:#f8fafc;font-weight:bold;">
            <td colspan="2" style="padding:8px;border-top:2px solid #1B3253;">TOTAL GASTOS COMUNES</td>
            <td style="padding:8px;border-top:2px solid #1B3253;text-align:right;font-family:monospace;">${escapeHtml(receipt.subtotalCommonExpenses)}</td>
            <td style="padding:8px;border-top:2px solid #1B3253;text-align:right;font-family:monospace;">${escapeHtml(receipt.subtotalCommonQuota)}</td>
          </tr>
          <tr>
            <td colspan="2" style="padding:8px;border-bottom:1px solid #cbd5e1;">FONDO DE RESERVA (${escapeHtml(condo.reservePct)}%)</td>
            <td style="padding:8px;border-bottom:1px solid #cbd5e1;text-align:right;font-family:monospace;">${escapeHtml(receipt.reserveAmount)}</td>
            <td style="padding:8px;border-bottom:1px solid #cbd5e1;text-align:right;font-family:monospace;">${escapeHtml(receipt.reserveQuota)}</td>
          </tr>
          <tr style="background:#eff6ff;font-weight:bold;">
            <td colspan="2" style="padding:10px 8px;border-top:2px solid #1B3253;">TOTAL FONDO Y GASTOS COMUNES</td>
            <td style="padding:10px 8px;border-top:2px solid #1B3253;text-align:right;font-family:monospace;">US$ ${escapeHtml(receipt.totalCommonExpenses)}</td>
            <td style="padding:10px 8px;border-top:2px solid #1B3253;text-align:right;font-family:monospace;">US$ ${escapeHtml(receipt.commonQuota)}</td>
          </tr>
        </tbody>
      </table>
      <div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:6px;padding:14px;margin-bottom:16px;">
        <div style="font-size:15px;color:#0c4a6e;"><strong>TOTAL A PAGAR: US$ ${escapeHtml(receipt.totalToPayUsd)}</strong></div>
        <div style="font-size:13px;color:#0369a1;margin-top:4px;">Equivalente en Bolívares (Tasa Oficial BCV ${escapeHtml(receipt.bcvRate)} Bs./US$): <strong>Bs. ${escapeHtml(receipt.totalToPayVes)}</strong></div>
      </div>
    `;
  }

  return `<!doctype html>
<html lang="es">
<body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <div style="max-width:680px;margin:0 auto;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e2e8f0;">
    <div style="background:#1B3253;color:#ffffff;padding:20px 24px;border-bottom:4px solid #BA8F55;">
      <div style="font-size:18px;font-weight:bold;letter-spacing:0.3px;">${escapeHtml(condo.name || 'CondominioSystems')}</div>
      <div style="font-size:12px;color:#cbd5e1;margin-top:4px;">RIF: ${escapeHtml(condo.taxId)} · ${escapeHtml(condo.address)} ${escapeHtml(condo.city)}</div>
    </div>
    <div style="padding:24px;">
      ${bodySection}
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:14px;font-size:12px;color:#334155;">
        <div style="font-weight:bold;color:#1B3253;margin-bottom:6px;">CONDICIONES Y DATOS PARA EL PAGO</div>
        <ul style="margin:0;padding-left:18px;line-height:1.6;">
          <li>${escapeHtml(condo.bcvNote)}</li>
          <li>Depósito o transferencia en <strong>${escapeHtml(condo.bank)}</strong> N°: <span style="font-family:monospace;">${escapeHtml(condo.accountNumber)}</span></li>
          <li>A nombre de: <strong>${escapeHtml(condo.beneficiary)}</strong> / RIF: ${escapeHtml(condo.taxId)}</li>
          <li>Enviar comprobante de pago al correo: <strong>${escapeHtml(condo.paymentEmail)}</strong></li>
        </ul>
      </div>
    </div>
    <div style="background:#f8fafc;padding:12px 24px;font-size:11px;color:#64748b;text-align:center;border-top:1px solid #e2e8f0;">
      Enviado automáticamente por CondominioSystems · Este correo incluye montos de referencia en US$ y Bs. según tasa oficial BCV.
    </div>
  </div>
</body>
</html>`;
}

export async function processMailSend(db: Knex, logger: Logger, data: MailSendJobData) {
  const dispatch = await db('email_dispatches').where({ id: data.dispatchId }).first();
  if (!dispatch) {
    logger.warn({ dispatchId: data.dispatchId }, 'Dispatch de correo no encontrado');
    return;
  }

  const host = process.env.SMTP_HOST || 'localhost';
  const port = Number(process.env.SMTP_PORT || 1025);
  const secure = process.env.SMTP_SECURE === 'true';
  const user = process.env.SMTP_USER || undefined;
  const pass = process.env.SMTP_PASS || undefined;
  const from =
    process.env.SMTP_FROM ||
    dispatch.payload?.receipt?.condominium?.paymentEmail ||
    'no-reply@condominiosystems.local';

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    ...(user && pass ? { auth: { user, pass } } : {}),
  });

  const payload =
    typeof dispatch.payload === 'string' ? JSON.parse(dispatch.payload) : (dispatch.payload ?? {});
  const html = renderEmailHtml(dispatch.template_type, payload);

  try {
    const info = await transporter.sendMail({
      from,
      to: dispatch.recipient_email,
      subject: dispatch.subject,
      html,
    });

    await db('email_dispatches')
      .where({ id: dispatch.id })
      .update({
        status: 'SENT',
        attempts: (dispatch.attempts ?? 0) + 1,
        provider_message_id: info.messageId ?? null,
        error_message: null,
        sent_at: new Date(),
        updated_at: new Date(),
      });

    logger.info(
      { dispatchId: dispatch.id, to: dispatch.recipient_email, messageId: info.messageId },
      'Correo enviado exitosamente al propietario',
    );
  } catch (err: any) {
    await db('email_dispatches')
      .where({ id: dispatch.id })
      .update({
        status: 'FAILED',
        attempts: (dispatch.attempts ?? 0) + 1,
        error_message: String(err?.message ?? err).slice(0, 1000),
        updated_at: new Date(),
      });
    throw err;
  }
}

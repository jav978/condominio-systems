import QRCode from 'qrcode';

function formatReceiptDate(raw: string | undefined | null): string {
  if (!raw) return '—';
  const s = String(raw).trim();
  // Si ya viene YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return s;
}

function formatAmount(val: string | number, isCredit = false): string {
  const n = Number(val || 0);
  if (isCredit || n < 0) return `(${Math.abs(n).toFixed(2)})`;
  return n.toFixed(2);
}

async function loadImageAsDataUrl(
  url: string,
  options?: { opacity?: number; grayscale?: boolean; maxDim?: number },
): Promise<string | null> {
  if (!import.meta.client || !url) return null;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });

    const maxDim = options?.maxDim ?? 400;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round((img.naturalWidth || 200) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 200) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    if (options?.opacity !== undefined) {
      ctx.globalAlpha = options.opacity;
    }
    if (options?.grayscale) {
      ctx.filter = 'grayscale(100%)';
    }
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function buildQrPayload(receipt: any): string {
  const c = receipt.condominium;
  if (c.pagoMovilEnabled) {
    const lines = [
      `PAGO MOVIL - ${c.beneficiary || 'CONDOMINIO'}`,
      `Banco: ${c.pagoMovilBank || c.bank}`,
      `Telefono: ${c.pagoMovilPhone || ''}`,
      `RIF/CI: ${c.pagoMovilDocId || c.taxId}`,
    ];
    if (receipt.invoiceNumber) lines.push(`Factura: ${receipt.invoiceNumber}`);
    if (receipt.totalToPayVes) lines.push(`Monto Ref: Bs. ${receipt.totalToPayVes}`);
    if (c.paymentEmail) lines.push(`Comprobante: ${c.paymentEmail}`);
    return lines.join('\n');
  }
  const lines = [
    `TRANSFERENCIA - ${c.beneficiary || 'CONDOMINIO'}`,
    `Banco: ${c.bank}`,
    `Cuenta: ${c.accountNumber}`,
    `RIF: ${c.taxId}`,
  ];
  if (receipt.invoiceNumber) lines.push(`Factura: ${receipt.invoiceNumber}`);
  if (receipt.totalToPayUsd) lines.push(`Monto Ref: US$ ${receipt.totalToPayUsd}`);
  if (c.paymentEmail) lines.push(`Comprobante: ${c.paymentEmail}`);
  return lines.join('\n');
}

export function useReceiptPdf() {
  async function downloadReceiptPdf(receipt: any) {
    if (!import.meta.client || !receipt) return;

    const [{ default: pdfMake }, pdfFontsMod] = await Promise.all([
      import('pdfmake/build/pdfmake'),
      import('pdfmake/build/vfs_fonts'),
    ]);

    const vfs =
      (pdfFontsMod as any)?.pdfMake?.vfs ??
      (pdfFontsMod as any)?.default?.pdfMake?.vfs ??
      (pdfFontsMod as any)?.default ??
      (pdfFontsMod as any)?.vfs;
    if (vfs) {
      (pdfMake as any).vfs = vfs;
    }

    const c = receipt.condominium;
    const u = receipt.unit;
    const cleanDate = formatReceiptDate(receipt.issueDate);

    // Cargar logo para encabezado y marca de agua sutil (18% opacidad, escala de grises)
    const [logoHeaderUrl, logoWatermarkUrl, qrDataUrl] = await Promise.all([
      c.logoUrl ? loadImageAsDataUrl(c.logoUrl, { maxDim: 220 }) : Promise.resolve(null),
      c.logoUrl
        ? loadImageAsDataUrl(c.logoUrl, { opacity: 0.16, grayscale: true, maxDim: 480 })
        : Promise.resolve(null),
      QRCode.toDataURL(buildQrPayload(receipt), {
        width: 160,
        margin: 1,
        color: { dark: '#1B3253', light: '#FFFFFF' },
      }).catch(() => null),
    ]);

    const expenseRows = (receipt.commonExpenses ?? []).map((item: any) => [
      { text: String(item.number), alignment: 'center', fontSize: 8.5, color: item.isCredit ? '#B91C1C' : '#191C1E' },
      { text: String(item.description ?? ''), fontSize: 8.5, color: item.isCredit ? '#B91C1C' : '#191C1E' },
      {
        text: formatAmount(item.amount, item.isCredit),
        alignment: 'right',
        fontSize: 8.5,
        color: item.isCredit ? '#B91C1C' : '#191C1E',
      },
      {
        text: formatAmount(item.aliquotAmount, item.isCredit),
        alignment: 'right',
        fontSize: 8.5,
        color: item.isCredit ? '#B91C1C' : '#191C1E',
      },
    ]);

    const tableBody: any[] = [
      [
        { text: 'N°', bold: true, color: '#FFFFFF', fillColor: '#1B3253', alignment: 'center', fontSize: 8.5 },
        { text: 'DESCRIPCIÓN', bold: true, color: '#FFFFFF', fillColor: '#1B3253', alignment: 'left', fontSize: 8.5 },
        { text: 'MONTO (US$)', bold: true, color: '#FFFFFF', fillColor: '#1B3253', alignment: 'right', fontSize: 8.5 },
        {
          text: 'MONTO ALÍCUOTA (US$)',
          bold: true,
          color: '#FFFFFF',
          fillColor: '#1B3253',
          alignment: 'right',
          fontSize: 8.5,
        },
      ],
      ...expenseRows,
      [
        { text: 'TOTAL GASTOS COMUNES', colSpan: 2, bold: true, fillColor: '#F8FAFC', fontSize: 8.5 },
        {},
        { text: String(receipt.subtotalCommonExpenses), alignment: 'right', bold: true, fillColor: '#F8FAFC', fontSize: 8.5 },
        { text: String(receipt.subtotalCommonQuota), alignment: 'right', bold: true, fillColor: '#F8FAFC', fontSize: 8.5 },
      ],
      [
        { text: `FONDO DE RESERVA (${c.reservePct}%)`, colSpan: 2, bold: true, fontSize: 8.5 },
        {},
        { text: String(receipt.reserveAmount), alignment: 'right', fontSize: 8.5 },
        { text: String(receipt.reserveQuota), alignment: 'right', fontSize: 8.5 },
      ],
      [
        {
          text: 'TOTAL FONDO Y GASTOS COMUNES',
          colSpan: 2,
          bold: true,
          fillColor: '#EEF2F7',
          color: '#1B3253',
          fontSize: 9,
        },
        {},
        {
          text: String(receipt.totalCommonExpenses),
          alignment: 'right',
          bold: true,
          fillColor: '#EEF2F7',
          color: '#1B3253',
          fontSize: 9,
        },
        {
          text: String(receipt.commonQuota),
          alignment: 'right',
          bold: true,
          fillColor: '#EEF2F7',
          color: '#1B3253',
          fontSize: 9,
        },
      ],
    ];

    const headerLeftColumns: any[] = [];
    if (logoHeaderUrl) {
      headerLeftColumns.push({
        image: logoHeaderUrl,
        width: 48,
        margin: [0, 0, 10, 0],
      });
    }
    headerLeftColumns.push({
      stack: [
        { text: String(c.legalName || c.name || '').toUpperCase(), fontSize: 12, bold: true, color: '#1B3253' },
        {
          text: `R.I.F.: ${c.taxId || '—'}${c.legalEntityType ? ' · ' + c.legalEntityType : ''}`,
          fontSize: 8.5,
          bold: true,
          margin: [0, 2, 0, 0],
        },
        { text: `${c.address || ''}${c.city ? ' · ' + c.city : ''}`, fontSize: 8, color: '#4B5563', margin: [0, 1, 0, 0] },
        ...(c.registryInfo
          ? [{ text: `Protocolización: ${c.registryInfo}`, fontSize: 7.2, color: '#6B7280', margin: [0, 1, 0, 0] }]
          : []),
        {
          text: 'RELACIÓN DE GASTOS DE CONDOMINIO',
          fontSize: 9,
          bold: true,
          color: '#1B3253',
          margin: [0, 5, 0, 0],
        },
      ],
      width: '*',
    });

    const paymentColumns: any[] = [];
    if (qrDataUrl) {
      paymentColumns.push({
        image: qrDataUrl,
        width: 68,
        margin: [0, 2, 10, 0],
      });
    }
    paymentColumns.push({
      stack: [
        { text: 'ESCANEA PARA PAGAR', bold: true, fontSize: 8, color: '#1B3253', margin: [0, 2, 0, 2] },
        {
          text: c.pagoMovilEnabled
            ? `Pago Móvil: ${c.pagoMovilBank || c.bank} · ${c.pagoMovilPhone} · ${c.pagoMovilDocId || c.taxId}`
            : `Transferencia: ${c.bank} · ${c.accountNumber}`,
          fontSize: 8,
          color: '#374151',
        },
        { text: `Beneficiario: ${c.beneficiary} · RIF: ${c.taxId}`, fontSize: 7.5, color: '#4B5563', margin: [0, 2, 0, 0] },
        c.paymentEmail
          ? { text: `Enviar comprobante: ${c.paymentEmail}`, fontSize: 7.5, color: '#4B5563', margin: [0, 2, 0, 0] }
          : { text: '' },
      ],
      width: '*',
    });

    const docDefinition: any = {
      pageSize: 'LETTER', // 612 x 792 pt (8.5 x 11 in)
      pageOrientation: 'portrait',
      pageMargins: [36, 34, 36, 38],
      defaultStyle: {
        fontSize: 9,
        color: '#191C1E',
      },
      // Marca de agua sutil: logotipo del condominio o nombre en diagonal si no tiene logo
      watermark: !logoWatermarkUrl
        ? {
            text: String(c.name || 'CONDOMINIO').toUpperCase(),
            color: '#1B3253',
            opacity: 0.12,
            bold: true,
            italics: false,
            fontSize: 42,
          }
        : undefined,
      background: logoWatermarkUrl
        ? () => ({
            image: logoWatermarkUrl,
            width: 315,
            alignment: 'center',
            margin: [0, 195, 0, 0],
          })
        : undefined,
      content: [
        // Encabezado institucional
        {
          columns: [
            { columns: headerLeftColumns, width: '*' },
            {
              width: 192,
              table: {
                widths: [68, '*'],
                body: [
                  [
                    { text: 'N° FACTURA', bold: true, fillColor: '#1B3253', color: '#FFFFFF', fontSize: 8 },
                    { text: String(receipt.invoiceNumber || '—'), alignment: 'right', bold: true, color: '#1B3253', fontSize: 8 },
                  ],
                  ...(receipt.auditControlCode
                    ? [
                        [
                          { text: 'CONTROL', bold: true, fillColor: '#F3F4F6', fontSize: 7.2 },
                          { text: String(receipt.auditControlCode), alignment: 'right', fontSize: 7.2, color: '#374151' },
                        ],
                      ]
                    : []),
                  [
                    { text: 'PERÍODO', bold: true, fillColor: '#F3F4F6', fontSize: 8 },
                    { text: cleanDate, alignment: 'right', fontSize: 8 },
                  ],
                  [
                    { text: 'ALÍCUOTA', bold: true, fillColor: '#F3F4F6', fontSize: 8 },
                    { text: String(u.aliquotDecimal), alignment: 'right', bold: true, fontSize: 8 },
                  ],
                ],
              },
              layout: {
                hLineColor: () => '#374151',
                vLineColor: () => '#374151',
                paddingTop: () => 3,
                paddingBottom: () => 3,
                paddingLeft: () => 5,
                paddingRight: () => 5,
              },
            },
          ],
          columnGap: 12,
        },
        {
          canvas: [{ type: 'line', x1: 0, y1: 8, x2: 540, y2: 8, lineWidth: 1.5, lineColor: '#1B3253' }],
          margin: [0, 2, 0, 10],
        },

        // Propietario / Unidad / C.I.
        {
          table: {
            widths: ['50%', '25%', '25%'],
            body: [
              [
                { text: 'PROPIETARIO', bold: true, alignment: 'center', fillColor: '#F3F4F6', fontSize: 8 },
                {
                  text: String(c.unitLabel || 'UNIDAD').toUpperCase(),
                  bold: true,
                  alignment: 'center',
                  fillColor: '#F3F4F6',
                  fontSize: 8,
                },
                { text: 'C.I. / R.I.F.', bold: true, alignment: 'center', fillColor: '#F3F4F6', fontSize: 8 },
              ],
              [
                { text: String(u.ownerName || '—'), bold: true, alignment: 'center', fontSize: 9 },
                { text: String(u.code || '—'), bold: true, alignment: 'center', fontSize: 9 },
                { text: String(u.ownerDoc || '—'), alignment: 'center', fontSize: 9 },
              ],
            ],
          },
          layout: {
            hLineColor: () => '#374151',
            vLineColor: () => '#374151',
            paddingTop: () => 3,
            paddingBottom: () => 3,
          },
          margin: [0, 0, 0, 12],
        },

        // Título tabla de gastos comunes
        {
          text: `DESCRIPCIÓN DE GASTOS COMUNES — ${String(receipt.periodLabel || '').toUpperCase()}`,
          bold: true,
          fontSize: 9,
          color: '#1B3253',
          margin: [0, 0, 0, 4],
        },

        // Tabla de gastos comunes
        {
          table: {
            headerRows: 1,
            widths: [24, '*', 78, 96],
            body: tableBody,
          },
          layout: {
            hLineWidth: (i: number, node: any) =>
              i === 0 || i === 1 || i === node.table.body.length || i === node.table.body.length - 1 ? 1 : 0.4,
            vLineWidth: () => 0,
            hLineColor: (i: number, node: any) =>
              i === 0 || i === 1 || i === node.table.body.length || i === node.table.body.length - 1
                ? '#1B3253'
                : '#D1D5DB',
            paddingTop: () => 4,
            paddingBottom: () => 4,
            paddingLeft: () => 5,
            paddingRight: () => 5,
          },
          margin: [0, 0, 0, 12],
        },

        // Resumen dual US$ / Bs.
        {
          table: {
            widths: ['*', 180],
            body: [
              [
                {
                  stack: [
                    { text: 'A USTED LE CORRESPONDE PAGAR', bold: true, fontSize: 9, color: '#1B3253' },
                    {
                      text:
                        `Cuota Parte por Alícuota (${u.aliquot}%)` +
                        (Number(receipt.nonCommon?.total || 0) > 0
                          ? ` + Cargos Individuales (US$ ${receipt.nonCommon.total})`
                          : ''),
                      fontSize: 8,
                      color: '#4B5563',
                      margin: [0, 2, 0, 0],
                    },
                  ],
                  fillColor: '#F8FAFC',
                },
                {
                  stack: [
                    {
                      text: `US$ ${receipt.totalToPayUsd}`,
                      bold: true,
                      fontSize: 13,
                      color: '#1B3253',
                      alignment: 'right',
                    },
                    {
                      text: `Equiv. Bs. ${receipt.totalToPayVes} (Tasa BCV: ${receipt.bcvRate})`,
                      bold: true,
                      fontSize: 8,
                      color: '#BA8F55',
                      alignment: 'right',
                      margin: [0, 2, 0, 0],
                    },
                  ],
                  fillColor: '#F8FAFC',
                },
              ],
            ],
          },
          layout: {
            hLineWidth: () => 1.5,
            vLineWidth: () => 1.5,
            hLineColor: () => '#1B3253',
            vLineColor: () => '#1B3253',
            paddingTop: () => 8,
            paddingBottom: () => 8,
            paddingLeft: () => 10,
            paddingRight: () => 10,
          },
          margin: [0, 0, 0, 12],
        },

        // Condiciones y datos para el pago + QR
        {
          table: {
            widths: ['*'],
            body: [
              [
                {
                  stack: [
                    { text: 'CONDICIONES Y DATOS PARA EL PAGO', bold: true, fontSize: 8.5, color: '#1B3253', margin: [0, 0, 0, 4] },
                    { text: `• ${c.bcvNote}`, fontSize: 8, color: '#374151', margin: [0, 0, 0, 2] },
                    {
                      text: `• Depósito o transferencia en ${c.bank} N°: ${c.accountNumber}`,
                      fontSize: 8,
                      color: '#374151',
                      margin: [0, 0, 0, 2],
                    },
                    {
                      text: `• A nombre de: ${c.beneficiary} / RIF: ${c.taxId}`,
                      fontSize: 8,
                      color: '#374151',
                      margin: [0, 0, 0, 2],
                    },
                    c.paymentEmail
                      ? {
                          text: `• Enviar comprobante de pago al correo: ${c.paymentEmail}`,
                          fontSize: 8,
                          color: '#374151',
                          margin: [0, 0, 0, 6],
                        }
                      : { text: '', margin: [0, 0, 0, 4] },
                    { columns: paymentColumns },
                  ],
                  fillColor: '#F9FAFB',
                },
              ],
            ],
          },
          layout: {
            hLineWidth: () => 0.75,
            vLineWidth: () => 0.75,
            hLineColor: () => '#D1D5DB',
            vLineColor: () => '#D1D5DB',
            paddingTop: () => 7,
            paddingBottom: () => 7,
            paddingLeft: () => 9,
            paddingRight: () => 9,
          },
        },
      ],
      footer: (currentPage: number, pageCount: number) => ({
        text: `${c.name} · Recibo Unidad ${u.code} · Página ${currentPage} de ${pageCount}`,
        alignment: 'right',
        fontSize: 7.5,
        color: '#6B7280',
        margin: [36, 8, 36, 0],
      }),
    };

    const filename = `recibo-${String(u.code || 'unidad').replace(/[^a-zA-Z0-9-_]/g, '_')}-${cleanDate}.pdf`;
    pdfMake.createPdf(docDefinition).download(filename);
  }

  return { downloadReceiptPdf, formatReceiptDate };
}

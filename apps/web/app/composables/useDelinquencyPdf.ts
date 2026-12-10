async function loadLogoAsDataUrl(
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
    if (options?.opacity !== undefined) ctx.globalAlpha = options.opacity;
    if (options?.grayscale) ctx.filter = 'grayscale(100%)';
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export interface DelinquencyPdfInput {
  condominiumName: string;
  logoUrl?: string | null;
  bcvRate: number;
  kpis: {
    totalUnits: number;
    delinquentUnitsCount: number;
    delinquencyRatePct: number;
    totalReceivableUsd: string;
    totalReceivableVes: string;
    totalOverdueUsd: string;
    totalOverdueVes: string;
  };
  rows: Array<{
    unitCode: string;
    ownerName: string;
    ownerDoc: string;
    ownerEmail?: string | null;
    agingBucket: string;
    daysOverdue: number;
    overdueChargesCount: number;
    totalDueUsd: string | number;
    totalDueVes: string | number;
  }>;
  bucketLabel: (bucket: string) => string;
}

export function useDelinquencyPdf() {
  async function downloadDelinquencyPdf(input: DelinquencyPdfInput) {
    if (!import.meta.client) return;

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

    const today = new Date().toISOString().slice(0, 10);
    const [logoHeaderUrl, logoWatermarkUrl] = await Promise.all([
      input.logoUrl ? loadLogoAsDataUrl(input.logoUrl, { maxDim: 200 }) : Promise.resolve(null),
      input.logoUrl
        ? loadLogoAsDataUrl(input.logoUrl, { opacity: 0.16, grayscale: true, maxDim: 480 })
        : Promise.resolve(null),
    ]);

    const headerColumns: any[] = [];
    if (logoHeaderUrl) {
      headerColumns.push({ image: logoHeaderUrl, width: 42, margin: [0, 0, 10, 0] });
    }
    headerColumns.push({
      stack: [
        { text: input.condominiumName.toUpperCase(), fontSize: 13, bold: true, color: '#1B3253' },
        { text: 'REPORTE DE MOROSIDAD Y CUENTAS POR COBRAR', fontSize: 10, bold: true, color: '#1B3253', margin: [0, 2, 0, 0] },
        {
          text: `Fecha de emisión: ${today} · Tasa Oficial BCV: ${input.bcvRate.toFixed(4)} Bs./US$ · Unidades listadas: ${input.rows.length}`,
          fontSize: 8,
          color: '#4B5563',
          margin: [0, 2, 0, 0],
        },
      ],
      width: '*',
    });

    const totalUsd = input.rows.reduce((acc, r) => acc + Number(r.totalDueUsd || 0), 0);
    const totalVes = input.rows.reduce((acc, r) => acc + Number(r.totalDueVes || 0), 0);

    const bodyRows = input.rows.map((r) => [
      { text: String(r.unitCode || '—'), bold: true, fontSize: 8 },
      {
        stack: [
          { text: String(r.ownerName || '—'), bold: true, fontSize: 8 },
          { text: `${r.ownerDoc || '—'}${r.ownerEmail ? ' · ' + r.ownerEmail : ''}`, fontSize: 7, color: '#6B7280' },
        ],
      },
      {
        text: input.bucketLabel(r.agingBucket),
        alignment: 'center',
        fontSize: 7.5,
        bold: r.agingBucket !== 'CURRENT',
        color: r.agingBucket === 'CURRENT' ? '#15803D' : '#B91C1C',
      },
      {
        text: `${r.daysOverdue} d (${r.overdueChargesCount})`,
        alignment: 'center',
        fontSize: 8,
        color: Number(r.daysOverdue) > 0 ? '#B91C1C' : '#374151',
      },
      { text: `US$ ${Number(r.totalDueUsd || 0).toFixed(2)}`, alignment: 'right', bold: true, fontSize: 8 },
      { text: `Bs. ${Number(r.totalDueVes || 0).toFixed(2)}`, alignment: 'right', fontSize: 8, color: '#374151' },
    ]);

    const docDefinition: any = {
      pageSize: 'LETTER',
      pageOrientation: 'portrait',
      pageMargins: [34, 34, 34, 38],
      defaultStyle: { fontSize: 8.5, color: '#191C1E' },
      watermark: !logoWatermarkUrl
        ? {
            text: input.condominiumName.toUpperCase(),
            color: '#1B3253',
            opacity: 0.12,
            bold: true,
            italics: false,
            fontSize: 44,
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
        {
          columns: [
            { columns: headerColumns, width: '*' },
            {
              width: 165,
              table: {
                widths: [62, '*'],
                body: [
                  [
                    { text: 'REPORTE N°', bold: true, fillColor: '#1B3253', color: '#FFFFFF', fontSize: 7.5 },
                    {
                      text: `MOR-${today.slice(0, 4)}-${today.slice(5, 7)}${today.slice(8, 10)}`,
                      alignment: 'right',
                      bold: true,
                      color: '#1B3253',
                      fontSize: 7.5,
                    },
                  ],
                  [
                    { text: 'EMISIÓN', bold: true, fillColor: '#F3F4F6', fontSize: 7.5 },
                    { text: today, alignment: 'right', fontSize: 7.5 },
                  ],
                ],
              },
              layout: {
                hLineColor: () => '#374151',
                vLineColor: () => '#374151',
                paddingTop: () => 3,
                paddingBottom: () => 3,
                paddingLeft: () => 4,
                paddingRight: () => 4,
              },
            },
          ],
          columnGap: 10,
        },
        {
          canvas: [{ type: 'line', x1: 0, y1: 6, x2: 544, y2: 6, lineWidth: 1.5, lineColor: '#1B3253' }],
          margin: [0, 4, 0, 10],
        },
        // KPIs ejecutivos
        {
          table: {
            widths: ['25%', '25%', '25%', '25%'],
            body: [
              [
                {
                  stack: [
                    { text: 'TOTAL POR COBRAR', fontSize: 7, bold: true, color: '#6B7280' },
                    { text: `US$ ${input.kpis.totalReceivableUsd}`, fontSize: 11, bold: true, color: '#1B3253', margin: [0, 2, 0, 0] },
                    { text: `Bs. ${input.kpis.totalReceivableVes}`, fontSize: 7.5, color: '#4B5563' },
                  ],
                  fillColor: '#F8FAFC',
                },
                {
                  stack: [
                    { text: 'CARTERA VENCIDA (MORA)', fontSize: 7, bold: true, color: '#B91C1C' },
                    { text: `US$ ${input.kpis.totalOverdueUsd}`, fontSize: 11, bold: true, color: '#B91C1C', margin: [0, 2, 0, 0] },
                    { text: `Bs. ${input.kpis.totalOverdueVes}`, fontSize: 7.5, color: '#4B5563' },
                  ],
                  fillColor: '#FEF2F2',
                },
                {
                  stack: [
                    { text: 'UNIDADES EN MORA', fontSize: 7, bold: true, color: '#6B7280' },
                    {
                      text: `${input.kpis.delinquentUnitsCount} / ${input.kpis.totalUnits}`,
                      fontSize: 11,
                      bold: true,
                      color: '#191C1E',
                      margin: [0, 2, 0, 0],
                    },
                    { text: `Índice: ${input.kpis.delinquencyRatePct}%`, fontSize: 7.5, color: '#4B5563' },
                  ],
                  fillColor: '#F8FAFC',
                },
                {
                  stack: [
                    { text: 'TASA BCV APLICADA', fontSize: 7, bold: true, color: '#6B7280' },
                    { text: input.bcvRate.toFixed(4), fontSize: 11, bold: true, color: '#15803D', margin: [0, 2, 0, 0] },
                    { text: 'Bs. por cada US$ 1,00', fontSize: 7.5, color: '#4B5563' },
                  ],
                  fillColor: '#F8FAFC',
                },
              ],
            ],
          },
          layout: {
            hLineColor: () => '#D1D5DB',
            vLineColor: () => '#D1D5DB',
            paddingTop: () => 5,
            paddingBottom: () => 5,
            paddingLeft: () => 6,
            paddingRight: () => 6,
          },
          margin: [0, 0, 0, 12],
        },
        // Tabla de unidades
        {
          table: {
            headerRows: 1,
            dontBreakRows: true,
            widths: [52, '*', 56, 54, 68, 78],
            body: [
              [
                { text: 'UNIDAD', bold: true, color: '#FFFFFF', fillColor: '#1B3253', fontSize: 8 },
                { text: 'PROPIETARIO', bold: true, color: '#FFFFFF', fillColor: '#1B3253', fontSize: 8 },
                { text: 'ESTADO', bold: true, color: '#FFFFFF', fillColor: '#1B3253', alignment: 'center', fontSize: 8 },
                { text: 'MORA', bold: true, color: '#FFFFFF', fillColor: '#1B3253', alignment: 'center', fontSize: 8 },
                { text: 'SALDO US$', bold: true, color: '#FFFFFF', fillColor: '#1B3253', alignment: 'right', fontSize: 8 },
                { text: 'EQUIV. BS.', bold: true, color: '#FFFFFF', fillColor: '#1B3253', alignment: 'right', fontSize: 8 },
              ],
              ...bodyRows,
              [
                { text: `TOTAL (${input.rows.length} UNIDADES)`, colSpan: 4, bold: true, fillColor: '#EEF2F7', color: '#1B3253', fontSize: 8.5 },
                {},
                {},
                {},
                { text: `US$ ${totalUsd.toFixed(2)}`, alignment: 'right', bold: true, fillColor: '#EEF2F7', color: '#1B3253', fontSize: 8.5 },
                { text: `Bs. ${totalVes.toFixed(2)}`, alignment: 'right', bold: true, fillColor: '#EEF2F7', color: '#1B3253', fontSize: 8.5 },
              ],
            ],
          },
          layout: {
            hLineWidth: (i: number, node: any) =>
              i === 0 || i === 1 || i === node.table.body.length || i === node.table.body.length - 1 ? 1 : 0.4,
            vLineWidth: () => 0,
            hLineColor: (i: number, node: any) =>
              i === 0 || i === 1 || i === node.table.body.length || i === node.table.body.length - 1
                ? '#1B3253'
                : '#E5E7EB',
            paddingTop: () => 4,
            paddingBottom: () => 4,
            paddingLeft: () => 5,
            paddingRight: () => 5,
          },
        },
      ],
      footer: (currentPage: number, pageCount: number) => ({
        text: `${input.condominiumName} · Reporte de Morosidad · Página ${currentPage} de ${pageCount}`,
        alignment: 'right',
        fontSize: 7.5,
        color: '#6B7280',
        margin: [34, 8, 34, 0],
      }),
    };

    pdfMake.createPdf(docDefinition).download(`morosidad-${today}.pdf`);
  }

  return { downloadDelinquencyPdf };
}

export interface VenezuelanBank {
  code: string;
  name: string;
  label: string;
}

/**
 * Catálogo oficial SUDEBAN de bancos en Venezuela habilitados con Pago Móvil Interbancario.
 */
export const VENEZUELA_BANKS: VenezuelanBank[] = [
  { code: '0102', name: 'Banco de Venezuela', label: '0102 - Banco de Venezuela' },
  { code: '0104', name: 'Venezolano de Crédito', label: '0104 - Venezolano de Crédito' },
  { code: '0105', name: 'Banco Mercantil', label: '0105 - Banco Mercantil' },
  { code: '0108', name: 'BBVA Provincial', label: '0108 - BBVA Provincial' },
  { code: '0114', name: 'Bancaribe', label: '0114 - Bancaribe' },
  { code: '0115', name: 'Banco Exterior', label: '0115 - Banco Exterior' },
  { code: '0128', name: 'Banco Caroní', label: '0128 - Banco Caroní' },
  { code: '0134', name: 'Banesco', label: '0134 - Banesco' },
  { code: '0137', name: 'Banco Sofitasa', label: '0137 - Banco Sofitasa' },
  { code: '0138', name: 'Banco Plaza', label: '0138 - Banco Plaza' },
  { code: '0146', name: 'Bangente', label: '0146 - Bangente' },
  { code: '0151', name: 'BFC Banco Fondo Común', label: '0151 - BFC Banco Fondo Común' },
  { code: '0156', name: '100% Banco', label: '0156 - 100% Banco' },
  { code: '0157', name: 'DelSur Banco Universal', label: '0157 - DelSur Banco Universal' },
  { code: '0163', name: 'Banco del Tesoro', label: '0163 - Banco del Tesoro' },
  { code: '0166', name: 'Banco Agrícola de Venezuela', label: '0166 - Banco Agrícola de Venezuela' },
  { code: '0168', name: 'Bancrecer', label: '0168 - Bancrecer' },
  { code: '0169', name: 'Mi Banco', label: '0169 - Mi Banco' },
  { code: '0171', name: 'Banco Activo', label: '0171 - Banco Activo' },
  { code: '0172', name: 'Bancamiga', label: '0172 - Bancamiga' },
  { code: '0174', name: 'Banplus', label: '0174 - Banplus' },
  { code: '0175', name: 'Banco Digital de los Trabajadores (Bicentenario)', label: '0175 - Banco Digital de los Trabajadores' },
  { code: '0177', name: 'Banfanb', label: '0177 - Banfanb' },
  { code: '0178', name: 'N58 Banco Digital', label: '0178 - N58 Banco Digital' },
  { code: '0191', name: 'Banco Nacional de Crédito (BNC)', label: '0191 - Banco Nacional de Crédito (BNC)' },
];

export function findBankByLabelOrName(value?: string): VenezuelanBank | undefined {
  if (!value) return undefined;
  const v = value.toLowerCase();
  return VENEZUELA_BANKS.find(
    (b) =>
      b.label.toLowerCase() === v ||
      b.code === value.trim() ||
      v.includes(b.code) ||
      v.includes(b.name.toLowerCase()),
  );
}

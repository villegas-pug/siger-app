// Normalización de países y gentilicios (réplica de apps/vuelos/countries.py).

const ISO3_TO_ISO2: Record<string, string> = {
  PER: 'PE', USA: 'US', MEX: 'MX', COL: 'CO', VEN: 'VE', ECU: 'EC', BOL: 'BO', CHL: 'CL', ARG: 'AR', BRA: 'BR', URY: 'UY',
  PRY: 'PY', HTI: 'HT', CUB: 'CU', NIC: 'NI', HND: 'HN', SLV: 'SV', GTM: 'GT', CAN: 'CA', ESP: 'ES', FRA: 'FR', DEU: 'DE',
  ITA: 'IT', GBR: 'GB', CHN: 'CN', JPN: 'JP', KOR: 'KR', AUS: 'AU', NZL: 'NZ', RUS: 'RU', IND: 'IN', ZAF: 'ZA', EGY: 'EG',
  MAR: 'MA', TUR: 'TR', SAU: 'SA', ARE: 'AE', ISR: 'IL', NLD: 'NL', BEL: 'BE', PRT: 'PT', CHE: 'CH', AUT: 'AT', PAN: 'PA',
  CRI: 'CR', DOM: 'DO', PRI: 'PR', SWE: 'SE', NOR: 'NO', DNK: 'DK', FIN: 'FI', IRL: 'IE', POL: 'PL', UKR: 'UA', THA: 'TH',
};

const NAME_TO_ISO2: Record<string, string> = {
  PERU: 'PE', 'PERÚ': 'PE', 'ESTADOS UNIDOS': 'US', 'UNITED STATES': 'US', USA: 'US', MEXICO: 'MX', 'MÉXICO': 'MX',
  COLOMBIA: 'CO', VENEZUELA: 'VE', ECUADOR: 'EC', BOLIVIA: 'BO', CHILE: 'CL', ARGENTINA: 'AR', BRASIL: 'BR', BRAZIL: 'BR',
  URUGUAY: 'UY', PARAGUAY: 'PY', HAITI: 'HT', 'HAITÍ': 'HT', CUBA: 'CU', NICARAGUA: 'NI', HONDURAS: 'HN', 'EL SALVADOR': 'SV',
  GUATEMALA: 'GT', CANADA: 'CA', 'CANADÁ': 'CA', ESPANA: 'ES', 'ESPAÑA': 'ES', SPAIN: 'ES', FRANCIA: 'FR', FRANCE: 'FR',
  ALEMANIA: 'DE', GERMANY: 'DE', ITALIA: 'IT', ITALY: 'IT', 'REINO UNIDO': 'GB', 'UNITED KINGDOM': 'GB', CHINA: 'CN',
  JAPON: 'JP', 'JAPÓN': 'JP', 'COREA DEL SUR': 'KR', RUSIA: 'RU', INDIA: 'IN', PANAMA: 'PA', 'PANAMÁ': 'PA', 'COSTA RICA': 'CR',
  'REPUBLICA DOMINICANA': 'DO', 'REPÚBLICA DOMINICANA': 'DO', 'PAISES BAJOS': 'NL', 'PAÍSES BAJOS': 'NL', PORTUGAL: 'PT',
};

export const ISO2_TO_NAME: Record<string, string> = {
  PE: 'Perú', US: 'Estados Unidos', MX: 'México', CO: 'Colombia', VE: 'Venezuela', EC: 'Ecuador', BO: 'Bolivia', CL: 'Chile',
  AR: 'Argentina', BR: 'Brasil', UY: 'Uruguay', PY: 'Paraguay', HT: 'Haití', CU: 'Cuba', NI: 'Nicaragua', HN: 'Honduras',
  SV: 'El Salvador', GT: 'Guatemala', CA: 'Canadá', ES: 'España', FR: 'Francia', DE: 'Alemania', IT: 'Italia', GB: 'Reino Unido',
  CN: 'China', JP: 'Japón', KR: 'Corea del Sur', AU: 'Australia', NZ: 'Nueva Zelanda', RU: 'Rusia', IN: 'India', ZA: 'Sudáfrica',
  EG: 'Egipto', MA: 'Marruecos', TR: 'Turquía', SA: 'Arabia Saudita', AE: 'Emiratos Árabes Unidos', IL: 'Israel', PA: 'Panamá',
  CR: 'Costa Rica', DO: 'República Dominicana', PR: 'Puerto Rico', NL: 'Países Bajos', BE: 'Bélgica', PT: 'Portugal', CH: 'Suiza',
  AT: 'Austria', SE: 'Suecia', NO: 'Noruega', DK: 'Dinamarca', FI: 'Finlandia', IE: 'Irlanda', PL: 'Polonia', TH: 'Tailandia',
  UA: 'Ucrania',
};

const NATIONALITY_LABEL: Record<string, string> = {
  PE: 'Peruana', US: 'Estadounidense', MX: 'Mexicana', CO: 'Colombiana', VE: 'Venezolana', EC: 'Ecuatoriana', BO: 'Boliviana',
  CL: 'Chilena', AR: 'Argentina', BR: 'Brasileña', UY: 'Uruguaya', PY: 'Paraguaya', HT: 'Haitiana', CU: 'Cubana',
  NI: 'Nicaragüense', HN: 'Hondureña', SV: 'Salvadoreña', GT: 'Guatemalteca', CA: 'Canadiense', ES: 'Española', FR: 'Francesa',
  DE: 'Alemana', IT: 'Italiana', GB: 'Británica', CN: 'China', JP: 'Japonesa', KR: 'Surcoreana', AU: 'Australiana',
  RU: 'Rusa', IN: 'India', DO: 'Dominicana', PA: 'Panameña', CR: 'Costarricense', NL: 'Neerlandesa', PT: 'Portuguesa',
  CH: 'Suiza', TR: 'Turca', IL: 'Israelí', UA: 'Ucraniana',
};

export function countryIso2(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw || ['—', '-', 'N/A', 'NA'].includes(raw)) return '';
  const upper = raw.toUpperCase().replace(/[._]/g, ' ').replace(/\s+/g, ' ');
  if (NAME_TO_ISO2[upper]) return NAME_TO_ISO2[upper];
  const toks = upper.split(/[\s/|;,]+/).filter(Boolean);
  for (const t of toks) {
    if (t.length === 2 && /^[A-Z]+$/.test(t)) return t;
    if (t.length === 3 && ISO3_TO_ISO2[t]) return ISO3_TO_ISO2[t];
  }
  return '';
}

export function countryName(value: unknown): string {
  const iso = countryIso2(value);
  if (iso && ISO2_TO_NAME[iso]) return ISO2_TO_NAME[iso];
  const raw = String(value ?? '').trim();
  return raw && raw !== '-' ? raw : '—';
}

/** Gentilicio femenino para «de nacionalidad …» (countries.py:nationality_label). */
export function nationalityLabel(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw || ['—', '-', 'N/A', 'NA'].includes(raw)) return raw;
  const iso = countryIso2(raw);
  return iso && NATIONALITY_LABEL[iso] ? NATIONALITY_LABEL[iso] : raw;
}

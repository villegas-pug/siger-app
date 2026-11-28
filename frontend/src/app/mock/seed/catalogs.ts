// Catálogos ficticios para el seed. Ningún nombre corresponde a personas reales.

export interface NatDef {
  code: string; // ISO2
  iso3: string;
  name: string; // nombre de país en mayúsculas (como ATSG)
  weight: number;
  first: string[];
  last: string[];
}

const HISP_FIRST_M = ['JUAN', 'CARLOS', 'LUIS', 'JOSE', 'MIGUEL', 'ANDRES', 'JORGE', 'DIEGO', 'MATEO', 'SEBASTIAN', 'FELIPE', 'RICARDO', 'ALEJANDRO', 'DANIEL', 'SANTIAGO', 'EDUARDO', 'MARIO', 'HECTOR', 'RAUL', 'OSCAR'];
const HISP_FIRST_F = ['MARIA', 'ANA', 'LUCIA', 'CAMILA', 'VALENTINA', 'SOFIA', 'DANIELA', 'PAOLA', 'CAROLINA', 'GABRIELA', 'ISABEL', 'ROSA', 'PATRICIA', 'ANDREA', 'NATALIA', 'LAURA', 'VERONICA', 'JIMENA', 'ELENA', 'FERNANDA'];
const HISP_LAST = ['GARCIA', 'RODRIGUEZ', 'MARTINEZ', 'LOPEZ', 'GONZALEZ', 'PEREZ', 'SANCHEZ', 'RAMIREZ', 'TORRES', 'FLORES', 'RIVERA', 'GOMEZ', 'DIAZ', 'CRUZ', 'MORALES', 'REYES', 'GUTIERREZ', 'ORTIZ', 'CASTILLO', 'VARGAS', 'ROJAS', 'MENDOZA', 'HERRERA', 'MEDINA', 'AGUILAR', 'SALAZAR', 'CHAVEZ', 'RAMOS', 'VEGA', 'CASTRO', 'QUISPE', 'HUAMAN', 'MAMANI', 'CONDORI', 'PAREDES', 'ACOSTA', 'BRAVO', 'NAVARRO', 'CAMPOS', 'SOTO'];

export const NATIONALITIES: NatDef[] = [
  { code: 'PE', iso3: 'PER', name: 'PERU', weight: 22, first: [...HISP_FIRST_M, ...HISP_FIRST_F], last: HISP_LAST },
  { code: 'CO', iso3: 'COL', name: 'COLOMBIA', weight: 14, first: [...HISP_FIRST_M, ...HISP_FIRST_F], last: HISP_LAST },
  { code: 'VE', iso3: 'VEN', name: 'VENEZUELA', weight: 10, first: [...HISP_FIRST_M, ...HISP_FIRST_F], last: HISP_LAST },
  { code: 'EC', iso3: 'ECU', name: 'ECUADOR', weight: 7, first: [...HISP_FIRST_M, ...HISP_FIRST_F], last: HISP_LAST },
  { code: 'MX', iso3: 'MEX', name: 'MEXICO', weight: 6, first: [...HISP_FIRST_M, ...HISP_FIRST_F], last: HISP_LAST },
  { code: 'CL', iso3: 'CHL', name: 'CHILE', weight: 7, first: [...HISP_FIRST_M, ...HISP_FIRST_F], last: HISP_LAST },
  { code: 'AR', iso3: 'ARG', name: 'ARGENTINA', weight: 6, first: [...HISP_FIRST_M, ...HISP_FIRST_F], last: HISP_LAST },
  { code: 'BO', iso3: 'BOL', name: 'BOLIVIA', weight: 4, first: [...HISP_FIRST_M, ...HISP_FIRST_F], last: HISP_LAST },
  { code: 'DO', iso3: 'DOM', name: 'REPUBLICA DOMINICANA', weight: 3, first: [...HISP_FIRST_M, ...HISP_FIRST_F], last: HISP_LAST },
  { code: 'ES', iso3: 'ESP', name: 'ESPAÑA', weight: 5, first: [...HISP_FIRST_M, ...HISP_FIRST_F], last: HISP_LAST },
  { code: 'BR', iso3: 'BRA', name: 'BRASIL', weight: 4, first: ['JOAO', 'PEDRO', 'LUCAS', 'GABRIEL', 'RAFAEL', 'BEATRIZ', 'JULIANA', 'LARISSA', 'MARIANA', 'THIAGO'], last: ['SILVA', 'SANTOS', 'OLIVEIRA', 'SOUZA', 'COSTA', 'PEREIRA', 'ALMEIDA', 'FERREIRA', 'CARVALHO', 'ARAUJO'] },
  { code: 'US', iso3: 'USA', name: 'ESTADOS UNIDOS', weight: 5, first: ['JOHN', 'MICHAEL', 'DAVID', 'JAMES', 'ROBERT', 'EMILY', 'SARAH', 'JESSICA', 'ASHLEY', 'MEGAN'], last: ['SMITH', 'JOHNSON', 'WILLIAMS', 'BROWN', 'JONES', 'MILLER', 'DAVIS', 'WILSON', 'TAYLOR', 'ANDERSON'] },
  { code: 'IT', iso3: 'ITA', name: 'ITALIA', weight: 2, first: ['MARCO', 'LUCA', 'GIULIA', 'FRANCESCA', 'ALESSANDRO', 'CHIARA'], last: ['ROSSI', 'RUSSO', 'FERRARI', 'ESPOSITO', 'BIANCHI', 'ROMANO'] },
  { code: 'CN', iso3: 'CHN', name: 'CHINA', weight: 2, first: ['WEI', 'LI', 'JING', 'MIN', 'HUI', 'YAN'], last: ['WANG', 'ZHANG', 'LIU', 'CHEN', 'YANG', 'HUANG'] },
  { code: 'FR', iso3: 'FRA', name: 'FRANCIA', weight: 2, first: ['PIERRE', 'LOUIS', 'CAMILLE', 'CHLOE', 'HUGO', 'MANON'], last: ['MARTIN', 'BERNARD', 'DUBOIS', 'THOMAS', 'ROBERT', 'PETIT'] },
];

export interface AirlineDef {
  code: string;
  name: string;
}

export const AIRLINES: Record<string, AirlineDef> = {
  LA: { code: 'LA', name: 'LATAM Airlines' },
  AV: { code: 'AV', name: 'Avianca' },
  CM: { code: 'CM', name: 'Copa Airlines' },
  H2: { code: 'H2', name: 'Sky Airline' },
  JA: { code: 'JA', name: 'JetSMART' },
  IB: { code: 'IB', name: 'Iberia' },
  UX: { code: 'UX', name: 'Air Europa' },
  KL: { code: 'KL', name: 'KLM' },
  AF: { code: 'AF', name: 'Air France' },
  AA: { code: 'AA', name: 'American Airlines' },
  DM: { code: 'DM', name: 'Arajet' },
  AM: { code: 'AM', name: 'Aeroméxico' },
  '2I': { code: '2I', name: 'Star Perú' },
};

/** Rutas con aerolínea y número base de vuelo. Los internacionales llegan o salen de LIM. */
export const ROUTES: { carrier: string; num: number; from: string; to: string }[] = [
  { carrier: 'AV', num: 51, from: 'BOG', to: 'LIM' }, { carrier: 'LA', num: 2565, from: 'BOG', to: 'LIM' },
  { carrier: 'AV', num: 79, from: 'MDE', to: 'LIM' }, { carrier: 'LA', num: 1443, from: 'UIO', to: 'LIM' },
  { carrier: 'LA', num: 1421, from: 'GYE', to: 'LIM' }, { carrier: 'H2', num: 541, from: 'SCL', to: 'LIM' },
  { carrier: 'JA', num: 840, from: 'SCL', to: 'LIM' }, { carrier: 'LA', num: 2427, from: 'EZE', to: 'LIM' },
  { carrier: 'LA', num: 8070, from: 'GRU', to: 'LIM' }, { carrier: 'CM', num: 311, from: 'PTY', to: 'LIM' },
  { carrier: 'CM', num: 225, from: 'PTY', to: 'LIM' }, { carrier: 'AM', num: 696, from: 'MEX', to: 'LIM' },
  { carrier: 'AA', num: 917, from: 'MIA', to: 'LIM' }, { carrier: 'LA', num: 2475, from: 'MIA', to: 'LIM' },
  { carrier: 'IB', num: 6659, from: 'MAD', to: 'LIM' }, { carrier: 'UX', num: 75, from: 'MAD', to: 'LIM' },
  { carrier: 'KL', num: 743, from: 'AMS', to: 'LIM' }, { carrier: 'AF', num: 480, from: 'CDG', to: 'LIM' },
  { carrier: 'DM', num: 371, from: 'SDQ', to: 'LIM' }, { carrier: 'LA', num: 2401, from: 'LPB', to: 'LIM' },
  { carrier: 'LA', num: 2045, from: 'CUZ', to: 'LIM' }, { carrier: 'LA', num: 2112, from: 'AQP', to: 'LIM' },
  { carrier: 'JA', num: 7031, from: 'PIU', to: 'LIM' }, { carrier: 'H2', num: 5203, from: 'IQT', to: 'LIM' },
  { carrier: '2I', num: 1104, from: 'TRU', to: 'LIM' }, { carrier: 'LA', num: 2271, from: 'CIX', to: 'LIM' },
  { carrier: 'LA', num: 2564, from: 'LIM', to: 'BOG' }, { carrier: 'AV', num: 52, from: 'LIM', to: 'BOG' },
  { carrier: 'IB', num: 6650, from: 'LIM', to: 'MAD' }, { carrier: 'CM', num: 312, from: 'LIM', to: 'PTY' },
  { carrier: 'H2', num: 542, from: 'LIM', to: 'SCL' }, { carrier: 'LA', num: 2044, from: 'LIM', to: 'CUZ' },
];

export const CITY_NAMES: Record<string, string> = {
  LIM: 'LIMA', CUZ: 'CUSCO', AQP: 'AREQUIPA', PIU: 'PIURA', TRU: 'TRUJILLO', IQT: 'IQUITOS', CIX: 'CHICLAYO',
  BOG: 'BOGOTA', MDE: 'MEDELLIN', UIO: 'QUITO', GYE: 'GUAYAQUIL', SCL: 'SANTIAGO', EZE: 'BUENOS AIRES', GRU: 'SAO PAULO',
  PTY: 'PANAMA', MEX: 'CIUDAD DE MEXICO', MIA: 'MIAMI', MAD: 'MADRID', AMS: 'AMSTERDAM', CDG: 'PARIS', SDQ: 'SANTO DOMINGO',
  LPB: 'LA PAZ',
};

/** Personal ficticio de actas (la v1 trae nombres reales; aquí se reemplazan por ficticios). */
export const STAFF_PCM = [
  'NO SE PRESENTÓ', 'ALBERTO CÉSAR RIVAS PONCE', 'BEATRIZ ELENA SOLÍS MARQUINA', 'CÉSAR AUGUSTO LINARES PRADO',
  'DIANA ROCÍO MEJÍA CARRANZA', 'ERNESTO JAVIER PALOMINO RÍOS', 'FLOR DE MARÍA TELLO ARÉVALO', 'GUSTAVO ADOLFO NÚÑEZ VILLA',
  'HILDA MARGARITA OCAMPO REYNA', 'IVÁN RODRIGO ZEGARRA LUNA', 'JULIA ESTHER CABRERA SAAVEDRA', 'KEVIN ARTURO MALDONADO PAZ',
  'LORENA PATRICIA ESPINOZA VALDEZ', 'MANUEL ALEJANDRO TAPIA ROMERO',
];
export const STAFF_API = [
  'ANDREA LUCÍA BENAVIDES CORNEJO', 'BRUNO MARTÍN OLIVERA SÁNCHEZ', 'CARMEN ROSA DELGADO PEÑA', 'DAVID ENRIQUE MONTOYA LIZA',
  'ELIANA SOFÍA RAMÍREZ ÁVILA', 'FERNANDO JOSÉ CÁCERES MORI', 'GLADYS NOEMÍ HUERTA SALAS', 'HUGO RENATO VILLANUEVA TRUJILLO',
  'INÉS VICTORIA ALARCÓN CHUMPITAZ', 'JOEL MAURICIO PINEDA ROJAS',
];

export const DEMO_PASSWORD = 'Siger2026demo';

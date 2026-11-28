// Cuentas de demostración del prototipo (solo datos ficticios). Se muestran únicamente en la pantalla de acceso.
export interface DemoAccount {
  username: string;
  role: string;
  note: string;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { username: 'admin', role: 'Administrador', note: 'Acceso total, usuarios y bitácora' },
  { username: 'inspector.api', role: 'Inspector API', note: 'Sala de riesgos y operaciones' },
  { username: 'coord.sala', role: 'Coordinador SALA API', note: 'Puede corregir actas emitidas' },
  { username: 'inspector.aijch', role: 'Inspector AIJCH', note: 'Sin estadísticas' },
  { username: 'atenas', role: 'Grupo Atenas', note: 'Solo Atenas y reportes' },
  { username: 'campo', role: 'Equipo de Campo', note: 'Solo Campo y reportes' },
  { username: 'analista.scm', role: 'Analista SCM', note: 'Análisis de riesgo' },
  { username: 'directivo', role: 'Directivo', note: 'Análisis de riesgo' },
  { username: 'nuevo', role: 'Inspector AIJCH', note: 'Obliga a cambiar contraseña' },
  { username: 'inactivo', role: 'Inspector API', note: 'Cuenta desactivada: acceso rechazado' },
];

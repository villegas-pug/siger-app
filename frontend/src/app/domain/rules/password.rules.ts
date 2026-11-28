// Política de contraseñas (core/forms.py, usuarios/views.py:_password_errors y validadores de Django).

const COMMON = new Set([
  'password123', 'contraseña1', 'contrasena1', '1234567890', 'qwerty1234', 'abc1234567', 'password1234', 'admin12345',
  'migraciones1', 'peru123456', 'siger12345', '123456789a', 'a123456789', 'qwertyuiop1', 'iloveyou12',
]);

export interface PasswordContext {
  username?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
}

/** Validadores de Django (settings.py:168-182) con mensajes en español. */
export function djangoValidators(pwd: string, ctx: PasswordContext = {}): string[] {
  const out: string[] = [];
  const low = pwd.toLowerCase();
  const attrs: [string | undefined, string][] = [
    [ctx.username, 'nombre de usuario'], [ctx.firstName, 'nombre'], [ctx.lastName, 'apellidos'],
    [ctx.email?.split('@')[0], 'dirección de correo electrónico'],
  ];
  for (const [value, verbose] of attrs) {
    const v = (value || '').toLowerCase().trim();
    if (v.length >= 3 && (low.includes(v) || v.includes(low))) {
      out.push(`La contraseña es demasiado similar a ${verbose}.`);
      break;
    }
  }
  if (pwd.length < 10) out.push('Esta contraseña es demasiado corta. Debe contener al menos 10 caracteres.');
  if (COMMON.has(low)) out.push('Esta contraseña es demasiado común.');
  if (/^\d+$/.test(pwd)) out.push('Esta contraseña es completamente numérica.');
  return out;
}

const hasLetter = (s: string) => /\p{L}/u.test(s);
const hasDigit = (s: string) => /\d/.test(s);

/** Cambio de contraseña propio (SigerPasswordChangeForm.clean_new_password1). */
export function newPasswordErrors(pwd: string, ctx: PasswordContext = {}): string[] {
  if (pwd.length < 10) return ['La nueva contraseña debe tener al menos 10 caracteres.'];
  if (/^\p{L}+$/u.test(pwd) || /^\d+$/.test(pwd)) return ['Combine letras y números. No use solo letras o solo dígitos.'];
  if (!hasLetter(pwd) || !hasDigit(pwd)) return ['La contraseña debe incluir al menos una letra y un número.'];
  return djangoValidators(pwd, ctx);
}

/** Contraseña fijada por el administrador (usuarios/views.py:72-85). */
export function adminPasswordErrors(pwd: string, ctx: PasswordContext = {}): string[] {
  const errors: string[] = [];
  if (!pwd || pwd.length < 10) errors.push('La contraseña debe tener al menos 10 caracteres.');
  if (pwd && (/^\p{L}+$/u.test(pwd) || /^\d+$/.test(pwd))) errors.push('Combine letras y números.');
  if (pwd && (!hasLetter(pwd) || !hasDigit(pwd))) errors.push('Debe incluir al menos una letra y un número.');
  if (pwd) errors.push(...djangoValidators(pwd, ctx));
  return [...new Set(errors)];
}

export interface StrengthLevel {
  score: number;
  pct: number;
  color: string;
  label: string;
}

/** Medidor de fortaleza (cambiar_password.html:115-145). */
export function passwordStrength(pwd: string): StrengthLevel {
  if (!pwd) return { score: 0, pct: 0, color: '#cbd5e1', label: 'Fortaleza: sin evaluar' };
  let score = 0;
  if (pwd.length >= 10) score++;
  if (pwd.length >= 14) score++;
  if (/[a-z]/.test(pwd) && /[A-Z]/.test(pwd)) score++;
  if (/\d/.test(pwd)) score++;
  if (/[^A-Za-z0-9]/.test(pwd)) score++;
  const levels: StrengthLevel[] = [
    { score: 1, pct: 25, color: '#dc2626', label: 'Fortaleza: débil' },
    { score: 2, pct: 45, color: '#f97316', label: 'Fortaleza: básica' },
    { score: 3, pct: 65, color: '#eab308', label: 'Fortaleza: aceptable' },
    { score: 4, pct: 85, color: '#16a34a', label: 'Fortaleza: sólida' },
    { score: 5, pct: 100, color: '#0f766e', label: 'Fortaleza: robusta' },
  ];
  return levels[Math.max(0, Math.min(4, score - 1))];
}

/** Regla de usuario (usuarios-admin.js / views.py). */
export const USERNAME_RE = /^[a-zA-Z0-9._-]{3,40}$/;

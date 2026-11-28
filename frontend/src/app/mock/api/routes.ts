// Tabla de rutas del backend simulado. Cada dominio aporta sus handlers. El orden importa: rutas literales antes que con parámetros.
import { RouteDef } from './mock-http';
import { ACTA_ROUTES } from './actas.api';
import { ADMIN_ROUTES } from './admin.api';
import { AUTH_ROUTES } from './auth.api';
import { ESCRITORIO_ROUTES } from './escritorio.api';
import { ESTANDAR_ROUTES } from './estandar.api';
import { FLIGHT_ROUTES } from './flights.api';
import { REGISTRO_ROUTES } from './registros.api';
import { REPORTES_ROUTES } from './reportes.api';

export const ROUTES: RouteDef[] = [...AUTH_ROUTES, ...FLIGHT_ROUTES, ...REGISTRO_ROUTES, ...ACTA_ROUTES, ...ESCRITORIO_ROUTES, ...ESTANDAR_ROUTES, ...REPORTES_ROUTES, ...ADMIN_ROUTES];

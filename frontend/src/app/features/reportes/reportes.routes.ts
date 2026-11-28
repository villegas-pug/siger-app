// Rutas de Reportes y Estadísticas: proveen ECharts solo aquí (chunk diferido).
import { Routes } from '@angular/router';
import { moduleGuard } from '../../core/auth/guards';
import { provideSigerCharts } from '../../core/charts/echarts.provider';

const load = () => import('./reportes.component').then((m) => m.ReportesComponent);

export const REPORTES_ROUTES: Routes = [
  { path: '', providers: [provideSigerCharts()], children: [
    { path: '', pathMatch: 'full', canActivate: [moduleGuard('reportes')], data: { initialTab: 'escritorio' }, loadComponent: load },
    { path: 'estadisticas', canActivate: [moduleGuard('estadisticas')], data: { initialTab: 'graficos' }, loadComponent: load },
  ] },
];

// Ruta del dashboard: provee ECharts solo aquí (chunk diferido).
import { Routes } from '@angular/router';
import { provideSigerCharts } from '../../core/charts/echarts.provider';

export const DASHBOARD_ROUTES: Routes = [
  { path: '', providers: [provideSigerCharts()], loadComponent: () => import('./dashboard.component').then((m) => m.DashboardComponent) },
];

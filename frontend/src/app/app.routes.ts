// Mapa de rutas. Las pantallas se cargan de forma perezosa; cada una declara su módulo en el guard.
// Las rutas literales (p. ej. /nuevo) van antes que las que tienen parámetro.
import { Routes } from '@angular/router';
import { authGuard, moduleGuard } from './core/auth/guards';
import { ShellComponent } from './layout/shell.component';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent) },
  {
    path: 'actas/imprimir/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./features/actas/acta-print.component').then((m) => m.ActaPrintComponent),
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', loadChildren: () => import('./features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES) },
      { path: 'cuenta/cambiar-password', loadComponent: () => import('./features/auth/change-password.component').then((m) => m.ChangePasswordComponent) },
      { path: 'sin-acceso', loadComponent: () => import('./features/auth/sin-acceso.component').then((m) => m.SinAccesoComponent) },
      { path: 'vuelos', canActivate: [moduleGuard('vuelos')], loadComponent: () => import('./features/vuelos/vuelos.component').then((m) => m.VuelosComponent) },
      { path: 'vuelos/pasajeros', canActivate: [moduleGuard('pasajeros')], loadComponent: () => import('./features/pasajeros/pasajeros.component').then((m) => m.PasajerosComponent) },
      { path: 'vuelos/pasajeros/:id', canActivate: [moduleGuard('pasajeros')], loadComponent: () => import('./features/pasajeros/resumen.component').then((m) => m.ResumenPasajeroComponent) },
      { path: 'riesgo', canActivate: [moduleGuard('casos_riesgo')], loadComponent: () => import('./features/riesgo/casos-riesgo.component').then((m) => m.CasosRiesgoComponent) },
      { path: 'atenas', canActivate: [moduleGuard('atenas')], loadComponent: () => import('./features/atenas/atenas-list.component').then((m) => m.AtenasListComponent) },
      { path: 'atenas/nuevo', canActivate: [moduleGuard('atenas')], loadComponent: () => import('./features/atenas/atenas-form.component').then((m) => m.AtenasFormComponent) },
      { path: 'atenas/:id/editar', canActivate: [moduleGuard('atenas')], loadComponent: () => import('./features/atenas/atenas-form.component').then((m) => m.AtenasFormComponent) },
      { path: 'atenas/:id', canActivate: [moduleGuard('atenas')], loadComponent: () => import('./features/atenas/atenas-detail.component').then((m) => m.AtenasDetailComponent) },
      { path: 'campo', canActivate: [moduleGuard('campo')], loadComponent: () => import('./features/campo/campo-list.component').then((m) => m.CampoListComponent) },
      { path: 'campo/nuevo', canActivate: [moduleGuard('campo')], loadComponent: () => import('./features/campo/campo-list.component').then((m) => m.CampoFormComponent) },
      { path: 'campo/:id/editar', canActivate: [moduleGuard('campo')], loadComponent: () => import('./features/campo/campo-list.component').then((m) => m.CampoFormComponent) },
      { path: 'campo/:id', canActivate: [moduleGuard('campo')], loadComponent: () => import('./features/campo/campo-list.component').then((m) => m.CampoDetailComponent) },
      { path: 'reportes', loadChildren: () => import('./features/reportes/reportes.routes').then((m) => m.REPORTES_ROUTES) },
      { path: 'usuarios', canActivate: [moduleGuard('usuarios')], loadComponent: () => import('./features/usuarios/usuarios.component').then((m) => m.UsuariosComponent) },
      { path: 'auditoria', canActivate: [moduleGuard('auditoria')], loadComponent: () => import('./features/auditoria/auditoria.component').then((m) => m.AuditoriaComponent) },
      { path: 'escritorio', canActivate: [moduleGuard('escritorio')], loadComponent: () => import('./features/escritorio/escritorio.component').then((m) => m.EscritorioComponent) },
      { path: 'estandar', canActivate: [moduleGuard('estandar')], loadComponent: () => import('./features/estandar/estandar.component').then((m) => m.EstandarComponent) },
      { path: 'actas', canActivate: [moduleGuard('actas')], loadComponent: () => import('./features/actas/actas-list.component').then((m) => m.ActasListComponent) },
      { path: 'actas/final/:id', canActivate: [moduleGuard('actas')], loadComponent: () => import('./features/actas/acta-final.component').then((m) => m.ActaFinalComponent) },
      { path: 'actas/nueva', canActivate: [moduleGuard('secundario')], loadComponent: () => import('./features/actas/acta-wizard.component').then((m) => m.ActaWizardComponent) },
    ],
  },
  { path: '**', redirectTo: '' },
];

// Configuración de arranque: HTTP con el interceptor del backend simulado, base mock persistida.
import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter, withComponentInputBinding, withRouterConfig } from '@angular/router';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { FullscreenOverlayContainer, OverlayContainer } from '@angular/cdk/overlay';
import { routes } from './app.routes';
import { mockBackendInterceptor } from './mock/api/mock-backend.interceptor';
import { authHeaderInterceptor } from './core/api/auth-header.interceptor';
import { MockDb } from './mock/db/mock-db';
import { resumeSyncJobs } from './mock/api/flights.api';
import { buildSeed } from './mock/seed';
import { SessionService } from './core/auth/session.service';
import { ResponsiveUiService } from './core/layout/responsive-ui.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding(), withRouterConfig({ paramsInheritanceStrategy: 'always' })),
    provideHttpClient(withInterceptors([authHeaderInterceptor, mockBackendInterceptor])),
    provideAnimationsAsync(),
    { provide: MAT_DATE_LOCALE, useValue: 'es-PE' },
    // Tooltips y menús visibles también dentro de la pantalla completa nativa (Radar LIM).
    { provide: OverlayContainer, useClass: FullscreenOverlayContainer },
    provideAppInitializer(() => {
      // Las dependencias se obtienen antes de cualquier await (inject solo funciona en contexto de inyección).
      const db = inject(MockDb);
      const session = inject(SessionService);
      inject(ResponsiveUiService).start();
      return (async () => {
        await db.init(() => buildSeed());
        db.installUnloadFlush();
        resumeSyncJobs(db);
        await session.restore();
      })();
    }),
  ],
};

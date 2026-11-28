// Estado de viewport compartido: móvil < 600, tablet 600–1023, escritorio ≥ 1024 (puntos de corte del plan).
import { Injectable, inject } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ViewportService {
  private readonly bp = inject(BreakpointObserver);
  readonly isDesktop = toSignal(this.bp.observe('(min-width: 1024px)').pipe(map((r) => r.matches)), { initialValue: true });
  readonly isMobile = toSignal(this.bp.observe('(max-width: 599.98px)').pipe(map((r) => r.matches)), { initialValue: false });
}

// Avisos breves (equivalente a showToast de la v1: 3,5 s).
import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly bar = inject(MatSnackBar);

  ok(message: string): void {
    this.open(message, 'toast-ok');
  }
  info(message: string): void {
    this.open(message, '');
  }
  warn(message: string): void {
    this.open(message, 'toast-warn');
  }
  error(message: string): void {
    this.open(message, 'toast-error');
  }

  private open(message: string, cls: string): void {
    this.bar.open(message, 'Cerrar', {
      duration: 3500,
      panelClass: cls ? [cls] : [],
      horizontalPosition: 'end',
      verticalPosition: 'bottom',
    });
  }
}

// Cliente HTTP tipado. Las rutas /api/** las resuelve el interceptor mock; con Spring Boot apuntan al servidor real.
import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { Observable } from 'rxjs';

export type QueryValue = string | number | boolean | null | undefined;

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  get<T>(url: string, query?: Record<string, QueryValue>): Observable<T> {
    return this.http.get<T>(url, { params: toParams(query) });
  }

  post<T>(url: string, body?: unknown): Observable<T> {
    return this.http.post<T>(url, body ?? {});
  }

  put<T>(url: string, body?: unknown): Observable<T> {
    return this.http.put<T>(url, body ?? {});
  }

  patch<T>(url: string, body?: unknown): Observable<T> {
    return this.http.patch<T>(url, body ?? {});
  }

  delete<T>(url: string): Observable<T> {
    return this.http.delete<T>(url);
  }

  /** Envío multipart (anexos). */
  upload<T>(url: string, form: FormData): Observable<T> {
    return this.http.post<T>(url, form);
  }

  /** Descarga binaria (anexos). */
  blob(url: string): Observable<Blob> {
    return this.http.get(url, { responseType: 'blob' });
  }
}

function toParams(query?: Record<string, QueryValue>): HttpParams | undefined {
  if (!query) return undefined;
  let p = new HttpParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === null || v === undefined || v === '') continue;
    p = p.set(k, String(v));
  }
  return p;
}

/** Mensaje de error del contrato { ok:false, error } o texto genérico. */
export function apiMessage(err: unknown, fallback = 'No se pudo completar la operación.'): string {
  const body = (err as { error?: { error?: string; message?: string } })?.error;
  return body?.error || body?.message || fallback;
}

/** Errores por campo (fieldErrors) devueltos por el servidor. */
export function apiFieldErrors(err: unknown): Record<string, string[]> {
  return (err as { error?: { fieldErrors?: Record<string, string[]> } })?.error?.fieldErrors ?? {};
}

/** Aplica errores por campo a un formulario reactivo para que mat-error los muestre (requiere control inválido y tocado). */
export function applyFieldErrors(form: FormGroup, fieldErrors: Record<string, string[]>): void {
  for (const [key, messages] of Object.entries(fieldErrors)) {
    const control = form.get(key);
    if (control && messages.length) {
      control.setErrors({ server: messages[0] });
      control.markAsTouched();
    }
  }
}

/** Quita los errores del servidor recalculando los validadores (los `required` siguen vigentes). */
export function clearFieldErrors(form: FormGroup): void {
  for (const control of Object.values(form.controls)) control.updateValueAndValidity({ emitEvent: false });
}

/** Texto del error del servidor de un campo. */
export function serverError(form: FormGroup, key: string): string {
  return (form.get(key)?.getError('server') as string | undefined) ?? '';
}

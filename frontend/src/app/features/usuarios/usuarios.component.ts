import { MetricIconComponent } from '../../shared/ui/metric-icon.component';
import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
import { MatMenuModule } from '@angular/material/menu';
import { RowActionsComponent } from '../../shared/ui/row-actions.component';
// Administración de usuarios (usuarios/views.py, templates/usuarios/usuarios.html). Solo administrador.
// Alta, edición, restablecer contraseña, activar/desactivar, matriz de accesos por perfil y bitácora administrativa.
import { SortColumn, SortHeaderDirective, TableSort } from '../../shared/ui/table-sort';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiFieldErrors, apiMessage } from '../../core/api/api.service';
import { SessionService } from '../../core/auth/session.service';
import { ToastService } from '../../core/ui/toast.service';
import { AccessMatrix, ModuleKey, RoleCode, User, UserAdminEvent, UserListResponse, UserStats } from '../../domain/models/access.model';
import { ROLE_DEFINITIONS } from '../../domain/rules/access.rules';
import { adminPasswordErrors, passwordStrength, USERNAME_RE } from '../../domain/rules/password.rules';
import { fmtDateTime } from '../../shared/utils/dates';

type Tab = 'usuarios' | 'accesos' | 'bitacora';

interface UserFormValue {
  username: string;
  role: RoleCode;
  firstName: string;
  lastName: string;
  password: string;
  password2: string;
}

const USER_SORT = {
  username: { type: 'text', get: (u: User) => u.username },
  name: { type: 'text', get: (u: User) => u.fullName },
  role: { type: 'text', get: (u: User) => u.roleLabel },
  cip: { type: 'text', get: (u: User) => u.cip },
  office: { type: 'text', get: (u: User) => u.office || u.positionTitle },
  active: { type: 'text', get: (u: User) => (u.isActive ? 'Activo' : 'Inactivo') },
  last: { type: 'date', get: (u: User) => u.lastLogin },
} satisfies Record<string, SortColumn<User>>;

@Component({
  selector: 'app-usuarios',
  imports: [MetricIconComponent, OperationalBadgeComponent, MatMenuModule, RowActionsComponent, SortHeaderDirective, ReactiveFormsModule, MatButtonModule, MatButtonToggleModule, MatCheckboxModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  templateUrl: './usuarios.component.html',
  styleUrl: './usuarios.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsuariosComponent {
  protected readonly sort = new TableSort();
  protected readonly sortedUsers = computed(() => this.sort.apply(this.users(), USER_SORT));
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  protected readonly session = inject(SessionService);
  protected readonly fmtDateTime = fmtDateTime;
  protected readonly roles = ROLE_DEFINITIONS;

  protected readonly tab = signal<Tab>('usuarios');
  protected readonly users = signal<User[]>([]);
  protected readonly stats = signal<UserStats | null>(null);
  protected readonly events = signal<UserAdminEvent[]>([]);
  protected readonly matrix = signal<AccessMatrix | null>(null);
  protected readonly editingMatrix = signal<Record<string, Partial<Record<ModuleKey, boolean>>>>({});
  protected readonly loading = signal(false);
  protected readonly notice = signal<{ tone: 'ok' | 'error'; text: string } | null>(null);

  protected readonly filters = new FormGroup({
    q: new FormControl('', { nonNullable: true }),
    role: new FormControl('', { nonNullable: true }),
    status: new FormControl('', { nonNullable: true }),
  });

  /** Formulario de alta/edición. */
  protected readonly editing = signal<User | null>(null);
  protected readonly showForm = signal(false);
  protected readonly formErrors = signal<Record<string, string[]>>({});
  protected readonly formMessage = signal('');
  protected readonly userForm = new FormGroup({
    username: new FormControl('', { nonNullable: true }),
    role: new FormControl<RoleCode>('INSPECTOR_AIJCH', { nonNullable: true, validators: [Validators.required] }),
    firstName: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    lastName: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    email: new FormControl('', { nonNullable: true }),
    cip: new FormControl('', { nonNullable: true }),
    phone: new FormControl('', { nonNullable: true }),
    office: new FormControl('', { nonNullable: true }),
    positionTitle: new FormControl('', { nonNullable: true }),
    notes: new FormControl('', { nonNullable: true }),
    password: new FormControl('', { nonNullable: true }),
    password2: new FormControl('', { nonNullable: true }),
    mustChangePassword: new FormControl(true, { nonNullable: true }),
    isActive: new FormControl(true, { nonNullable: true }),
  });
  protected readonly newPassword = signal('');

  /** Restablecer contraseña. */
  protected readonly resetFor = signal<User | null>(null);
  protected readonly resetForm = new FormGroup({
    pwd1: new FormControl('', { nonNullable: true }),
    pwd2: new FormControl('', { nonNullable: true }),
    mustChange: new FormControl(true, { nonNullable: true }),
  });
  protected readonly resetError = signal('');

  protected readonly adminCount = computed(() => this.stats()?.admins ?? 0);

  constructor() {
    this.userForm.controls.password.valueChanges.subscribe((v) => this.newPassword.set(v));
    void this.load();
  }

  /** USR-01: "Actualizar" recarga y confirma con un aviso. */
  async refresh(): Promise<void> {
    this.notice.set(null);
    await this.load();
    if (!this.notice()) this.toast.ok('Datos actualizados.');
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const f = this.filters.getRawValue();
      const res = await firstValueFrom(this.api.get<UserListResponse>('/api/usuarios', f));
      this.users.set(res.users);
      this.stats.set(res.stats);
      this.events.set(res.events);
      this.matrix.set(await firstValueFrom(this.api.get<AccessMatrix>('/api/usuarios/matriz')));
      this.resetEditingMatrix();
    } catch (err) {
      this.notice.set({ tone: 'error', text: apiMessage(err, 'No se pudieron cargar los usuarios.') });
    } finally {
      this.loading.set(false);
    }
  }

  setTab(t: Tab): void {
    this.tab.set(t);
  }

  applyFilters(): void {
    void this.load();
  }

  openNew(): void {
    this.editing.set(null);
    this.formErrors.set({});
    this.formMessage.set('');
    this.userForm.reset({ username: '', role: 'INSPECTOR_AIJCH', firstName: '', lastName: '', email: '', cip: '', phone: '', office: '', positionTitle: '', notes: '', password: '', password2: '', mustChangePassword: true, isActive: true });
    this.newPassword.set('');
    this.showForm.set(true);
  }

  openEdit(u: User): void {
    this.editing.set(u);
    this.formErrors.set({});
    this.formMessage.set('');
    this.userForm.reset({
      username: u.username, role: u.role, firstName: u.firstName, lastName: u.lastName, email: u.email, cip: u.cip, phone: u.phone,
      office: u.office, positionTitle: u.positionTitle, notes: u.notes, password: '', password2: '', mustChangePassword: u.mustChangePassword, isActive: u.isActive,
    });
    this.showForm.set(true);
  }

  async saveUser(): Promise<void> {
    const v = this.userForm.getRawValue();
    const local = this.clientErrors(v);
    if (local.length) {
      this.formMessage.set(local[0]);
      return;
    }
    this.formErrors.set({});
    this.formMessage.set('');
    try {
      const u = this.editing();
      if (u) {
        await firstValueFrom(this.api.put(`/api/usuarios/${u.id}`, { ...v, username: undefined, password: undefined, password2: undefined }));
        this.toast.ok('Usuario actualizado.');
      } else {
        await firstValueFrom(this.api.post('/api/usuarios', { ...v, password2: undefined }));
        this.toast.ok('Usuario creado correctamente.');
      }
      this.showForm.set(false);
      await this.load();
    } catch (err) {
      const fe = apiFieldErrors(err);
      this.formErrors.set(fe);
      this.formMessage.set(apiMessage(err));
    }
  }

  private clientErrors(v: UserFormValue): string[] {
    const out: string[] = [];
    if (!this.editing()) {
      if (!USERNAME_RE.test(v.username.trim())) out.push('Usuario inválido. Use letras, números, punto, guion o guion bajo (3 a 40 caracteres).');
      if (!v.firstName.trim()) out.push('Ingrese los nombres.');
      if (!v.lastName.trim()) out.push('Ingrese los apellidos.');
      if (!v.role) out.push('Seleccione un perfil institucional.');
      if (v.password.length < 10) out.push('La contraseña temporal debe tener al menos 10 caracteres.');
      if (v.password !== v.password2) out.push('Las contraseñas no coinciden.');
      if (v.password && (!/[A-Za-z]/.test(v.password) || !/\d/.test(v.password))) out.push('La contraseña debe combinar letras y números.');
    } else {
      if (!v.firstName.trim()) out.push('Ingrese los nombres.');
      if (!v.lastName.trim()) out.push('Ingrese los apellidos.');
    }
    return out;
  }

  cancelForm(): void {
    this.showForm.set(false);
  }

  protected readonly pwdStrength = computed(() => passwordStrength(this.newPassword()));

  async toggleActive(u: User): Promise<void> {
    try {
      await firstValueFrom(this.api.patch(`/api/usuarios/${u.id}`, { action: 'toggle_active', isActive: !u.isActive }));
      this.toast.ok('Estado del usuario actualizado.');
      await this.load();
    } catch (err) {
      this.notice.set({ tone: 'error', text: apiMessage(err) });
    }
  }

  openReset(u: User): void {
    this.resetFor.set(u);
    this.resetForm.reset({ pwd1: '', pwd2: '', mustChange: true });
    this.resetError.set('');
  }

  async submitReset(): Promise<void> {
    const u = this.resetFor();
    if (!u) return;
    const v = this.resetForm.getRawValue();
    if (v.pwd1.length < 10) return this.resetError.set('La contraseña debe tener al menos 10 caracteres.');
    if (v.pwd1 !== v.pwd2) return this.resetError.set('La confirmación no coincide.');
    const local = adminPasswordErrors(v.pwd1, { username: u.username, firstName: u.firstName, lastName: u.lastName, email: u.email });
    if (local.length) return this.resetError.set(local[0]);
    try {
      await firstValueFrom(this.api.post(`/api/usuarios/${u.id}/password`, { password1: v.pwd1, password2: v.pwd2, mustChangePassword: v.mustChange }));
      this.toast.ok('Contraseña restablecida.');
      this.resetFor.set(null);
      await this.load();
    } catch (err) {
      this.resetError.set(apiMessage(err));
    }
  }

  cell(role: RoleCode, key: ModuleKey): boolean {
    const edit = this.editingMatrix()[role];
    if (edit && key in edit) return !!edit[key];
    const r = this.matrix()?.roles.find((x) => x.code === role);
    return !!r?.modules.find((m) => m.key === key)?.allowed;
  }

  isLocked(role: RoleCode, key: ModuleKey): boolean {
    const r = this.matrix()?.roles.find((x) => x.code === role);
    return !!r?.modules.find((m) => m.key === key)?.locked;
  }

  toggleCell(role: RoleCode, key: ModuleKey, value: boolean): void {
    this.editingMatrix.update((m) => ({ ...m, [role]: { ...(m[role] ?? {}), [key]: value } }));
  }

  async saveMatrix(): Promise<void> {
    const payload: Record<string, Record<string, boolean>> = {};
    for (const role of ROLE_DEFINITIONS.map((r) => r.code)) {
      if (role === 'ADMINISTRADOR') continue;
      payload[role] = {};
      for (const m of this.matrix()?.modules ?? []) payload[role][m.key] = this.cell(role, m.key);
    }
    try {
      const res = await firstValueFrom(this.api.put<{ message: string }>('/api/usuarios/matriz', { matrix: payload }));
      this.toast.ok(res.message);
      await this.load();
    } catch (err) {
      this.toast.error(apiMessage(err));
    }
  }

  private resetEditingMatrix(): void {
    this.editingMatrix.set({});
  }


  roleClass(role: RoleCode): string {
    return role === 'ADMINISTRADOR' ? 'ink' : role === 'INSPECTOR_API' || role === 'COORDINADOR_SALA_API' ? 'info' : role === 'INSPECTOR_AIJCH' ? 'high' : role === 'ANALISTA_SCM' ? 'low' : role === 'DIRECTIVO' ? 'purple' : 'gray';
  }
}

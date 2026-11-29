import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { apiErrorMessage } from '../../core/models/api-response';
import { AuthenticationSessionStorage } from '../../core/services/authentication-session-storage';
import { Profile, ProfileService } from '../../core/services/profile';

type PasswordField = 'current' | 'next' | 'confirm';

const MIN_PASSWORD = 8;

@Component({
  imports: [],
  selector: 'app-settings',
  styleUrl: './settings.scss',
  templateUrl: './settings.html',
})
export class Settings implements OnInit {
  private readonly service = inject(ProfileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(AuthenticationSessionStorage).getSession();

  readonly minPassword = MIN_PASSWORD;
  readonly profile = signal<Profile | null>(
    this.session ? { usuario: this.session.usuario, empresa: this.session.empresa } : null,
  );
  readonly profileError = signal('');

  // Empresa
  readonly companyName = signal(this.session?.empresa.nome ?? '');
  readonly savingCompany = signal(false);
  readonly companyError = signal('');
  readonly companySuccess = signal('');
  readonly companyChanged = computed(() => {
    const name = this.companyName().trim();
    return !!name && name !== this.profile()?.empresa.nome;
  });

  // Senha
  readonly currentPassword = signal('');
  readonly newPassword = signal('');
  readonly confirmPassword = signal('');
  readonly visible = signal<Record<PasswordField, boolean>>({ current: false, next: false, confirm: false });
  readonly savingPassword = signal(false);
  readonly passwordError = signal('');
  readonly passwordSuccess = signal('');

  readonly passwordChecks = computed(() => {
    const next = this.newPassword();
    return {
      length: next.length >= MIN_PASSWORD,
      matches: !!next && next === this.confirmPassword(),
      different: !!next && next !== this.currentPassword(),
    };
  });

  readonly canChangePassword = computed(() => {
    const checks = this.passwordChecks();
    return !!this.currentPassword() && checks.length && checks.matches && checks.different && !this.savingPassword();
  });

  readonly initials = computed(() => {
    const name = this.profile()?.usuario.nome.trim() ?? '';
    const parts = name.split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
  });

  ngOnInit(): void {
    this.service
      .load()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (profile) => {
          const untouched = this.companyName() === this.profile()?.empresa.nome;
          this.profile.set(profile);
          if (untouched) this.companyName.set(profile.empresa.nome);
        },
        error: (failure: unknown) =>
          this.profileError.set(apiErrorMessage(failure, 'Não foi possível atualizar os dados da conta.')),
      });
  }

  onCompanyInput(event: Event): void {
    this.companyName.set((event.target as HTMLInputElement).value);
    this.companyError.set('');
    this.companySuccess.set('');
  }

  resetCompany(): void {
    this.companyName.set(this.profile()?.empresa.nome ?? '');
    this.companyError.set('');
  }

  saveCompany(event: Event): void {
    event.preventDefault();
    if (!this.companyChanged() || this.savingCompany()) return;

    this.savingCompany.set(true);
    this.companyError.set('');
    this.companySuccess.set('');

    this.service
      .renameCompany(this.companyName().trim())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.savingCompany.set(false)),
      )
      .subscribe({
        next: (empresa) => {
          this.profile.update((profile) => (profile ? { ...profile, empresa } : profile));
          this.companyName.set(empresa.nome);
          this.companySuccess.set('Nome da empresa atualizado.');
        },
        error: (failure: unknown) =>
          this.companyError.set(apiErrorMessage(failure, 'Não foi possível salvar o nome da empresa.')),
      });
  }

  onPasswordInput(field: PasswordField, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (field === 'current') this.currentPassword.set(value);
    if (field === 'next') this.newPassword.set(value);
    if (field === 'confirm') this.confirmPassword.set(value);
    this.passwordError.set('');
    this.passwordSuccess.set('');
  }

  toggleVisibility(field: PasswordField): void {
    this.visible.update((state) => ({ ...state, [field]: !state[field] }));
  }

  changePassword(event: Event): void {
    event.preventDefault();
    if (!this.canChangePassword()) return;

    this.savingPassword.set(true);
    this.passwordError.set('');
    this.passwordSuccess.set('');

    this.service
      .changePassword(this.currentPassword(), this.newPassword())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.savingPassword.set(false)),
      )
      .subscribe({
        next: () => {
          this.currentPassword.set('');
          this.newPassword.set('');
          this.confirmPassword.set('');
          this.passwordSuccess.set('Senha alterada. As sessões abertas em outros dispositivos foram encerradas.');
        },
        error: (failure: unknown) =>
          this.passwordError.set(
            failure instanceof Error && !('code' in failure)
              ? failure.message
              : apiErrorMessage(failure, 'Não foi possível alterar a senha.'),
          ),
      });
  }

  formatDate(value: string | undefined): string {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? '—'
      : date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
  }
}

import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize, switchMap } from 'rxjs';
import { RegistrationCredentials } from '../../core/models/registration-credentials';
import { AuthenticationService } from '../../core/services/authentication';

@Component({
  imports: [FormsModule, RouterLink],
  selector: 'app-signin',
  styleUrl: './signin.scss',
  templateUrl: './signin.html',
})
export class Signin {
  private readonly authentication = inject(AuthenticationService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly credentials: RegistrationCredentials = {
    nome: '',
    email: '',
    senha: '',
    nomeEmpresa: '',
    usarPlanoPadrao: true,
  };
  confirmPassword = '';
  showPassword = false;
  showConfirmPassword = false;
  readonly isSubmitting = signal(false);
  readonly registrationError = signal('');

  togglePassword(field: 'password' | 'confirmPassword'): void {
    if (field === 'password') {
      this.showPassword = !this.showPassword;
      return;
    }

    this.showConfirmPassword = !this.showConfirmPassword;
  }

  register(form: NgForm): void {
    if (this.isSubmitting()) {
      return;
    }

    this.registrationError.set('');
    const nome = this.credentials.nome.trim();
    const nomeEmpresa = this.credentials.nomeEmpresa.trim();

    if (form.invalid || !nome || !nomeEmpresa) {
      form.control.markAllAsTouched();
      this.registrationError.set('Preencha todos os campos e informe um e-mail válido.');
      return;
    }

    if (this.credentials.senha !== this.confirmPassword) {
      this.registrationError.set('As senhas informadas não coincidem.');
      return;
    }

    this.isSubmitting.set(true);
    this.authentication
      .register({ ...this.credentials, nome, nomeEmpresa })
      .pipe(
        switchMap(() => this.router.navigateByUrl('/app/chart-of-accounts')),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmitting.set(false)),
      )
      .subscribe({ error: (error: Error) => this.registrationError.set(error.message) });
  }
}

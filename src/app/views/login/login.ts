import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize, switchMap } from 'rxjs';
import { AuthenticationService } from '../../core/services/authentication';

@Component({
  imports: [FormsModule, RouterLink],
  selector: 'app-login',
  styleUrl: './login.scss',
  templateUrl: './login.html',
})
export class Login {
  private readonly authenticationService = inject(AuthenticationService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  showPassword = false;
  email = '';
  senha = '';
  readonly isSubmitting = signal(false);
  readonly authenticationError = signal('');

  togglePassword(): void {
    this.showPassword = !this.showPassword;
  }

  authenticate(loginForm: NgForm): void {
    if (this.isSubmitting()) {
      return;
    }

    this.authenticationError.set('');
    if (loginForm.invalid) {
      loginForm.control.markAllAsTouched();
      this.authenticationError.set('Informe um e-mail válido e a sua senha.');
      return;
    }

    this.isSubmitting.set(true);

    this.authenticationService
      .authenticate({ email: this.email, senha: this.senha })
      .pipe(
        switchMap(() => this.router.navigateByUrl('/app/chart-of-accounts')),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmitting.set(false)),
      )
      .subscribe({
        error: (error: Error) => this.authenticationError.set(error.message),
      });
  }
}

import { Component, inject } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthenticationService } from '../../core/services/authentication';
import { AuthenticationSessionStorage } from '../../core/services/authentication-session-storage';

@Component({
  imports: [FormsModule, RouterLink],
  selector: 'app-login',
  styleUrl: './login.scss',
  templateUrl: './login.html',
})
export class Login {
  private readonly authenticationService = inject(AuthenticationService);
  private readonly authenticationSessionStorage = inject(AuthenticationSessionStorage);
  private readonly router = inject(Router);

  showPassword = false;
  email = '';
  senha = '';
  isSubmitting = false;
  authenticationError = '';

  togglePassword(): void {
    this.showPassword = !this.showPassword;
  }

  authenticate(loginForm: NgForm): void {
    if (loginForm.invalid || this.isSubmitting) {
      loginForm.control.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.authenticationError = '';

    this.authenticationService
      .authenticate({ email: this.email, senha: this.senha })
      .pipe(finalize(() => (this.isSubmitting = false)))
      .subscribe({
        next: (response) => {
          if (!response.success || !response.data) {
            this.authenticationError = 'Não foi possível entrar. Confira seu e-mail e senha.';
            return;
          }

          this.authenticationSessionStorage.save(response.data);
          this.router.navigate(['/app/chart-of-accounts']);
        },
        error: () => {
          this.authenticationError = 'Não foi possível entrar. Confira seu e-mail e senha.';
        },
      });
  }
}

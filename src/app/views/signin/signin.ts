import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  imports: [RouterLink],
  selector: 'app-signin',
  styleUrl: './signin.scss',
  templateUrl: './signin.html',
})
export class Signin {
  showPassword = false;
  showConfirmPassword = false;

  togglePassword(field: 'password' | 'confirmPassword'): void {
    if (field === 'password') {
      this.showPassword = !this.showPassword;
      return;
    }

    this.showConfirmPassword = !this.showConfirmPassword;
  }
}

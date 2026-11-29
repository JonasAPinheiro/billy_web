import { Component, inject } from '@angular/core';
import { AuthenticationSessionStorage } from '../../core/services/authentication-session-storage';

@Component({
  imports: [],
  selector: 'app-settings',
  styleUrl: './settings.scss',
  templateUrl: './settings.html',
})
export class Settings {
  private readonly session = inject(AuthenticationSessionStorage).getSession();
  readonly user = this.session?.usuario;
  readonly company = this.session?.empresa;
}

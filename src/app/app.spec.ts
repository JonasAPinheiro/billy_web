import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { App } from './app';
import { routes } from './app.routes';
import { apiConfiguration } from './core/configuration/api-configuration';
import { AuthenticatedSession } from './core/models/authenticated-session';
import { AuthenticationSessionStorage } from './core/services/authentication-session-storage';

const authUrl = `${apiConfiguration.baseUrl}/auth`;
const email = 'maria@example.com';
const senha = 'SenhaDeTeste#2026';
const session: AuthenticatedSession = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
  expiresIn: 900,
  tokenType: 'Bearer',
  usuario: { id: 'user', nome: 'Maria Souza', email, criadoEm: '2026-11-28' },
  empresa: { id: 'company', nome: 'Empresa Teste', criadoEm: '2026-11-28' },
};
const profile = { usuario: session.usuario, empresa: session.empresa };

describe('App', () => {
  let http: HttpTestingController;
  let router: Router;
  let sessions: AuthenticationSessionStorage;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    sessions = TestBed.inject(AuthenticationSessionStorage);
    sessions.clear();
  });

  afterEach(() => {
    http.verify();
    sessions.clear();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('redirects the protected layout and its child routes to login without a session', async () => {
    const harness = await RouterTestingHarness.create('/app');
    expect(router.url).toBe('/login');
    await harness.navigateByUrl('/app/settings');
    expect(router.url).toBe('/login');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Bem-vindo(a)');
  });

  it('shows the login error above the submit button and enters the app on retry', async () => {
    const harness = await RouterTestingHarness.create('/login');
    const form = harness.routeNativeElement!.querySelector('form')!;
    fill(form, { email, senha });
    form.requestSubmit();

    const login = http.expectOne({ method: 'POST', url: `${authUrl}/login` });
    expect(login.request.body).toEqual({ email, senha });
    reject(login, 401, 'CREDENCIAIS_INVALIDAS', 'E-mail ou senha inválidos.');
    harness.detectChanges();
    expect(submitError(form)).toBe('E-mail ou senha inválidos.');

    form.requestSubmit();
    http.expectOne(`${authUrl}/login`).flush({ success: true, data: session });
    const me = await sessionCheck();
    expect(me.request.headers.get('Authorization')).toBe('Bearer access-token');
    me.flush({ success: true, data: profile });
    await vi.waitFor(() => expect(router.url).toBe('/app/dashboard'));
    flushDashboard(harness);
  });

  it('shows the signup error above the button and uses the tokens from registration', async () => {
    const harness = await RouterTestingHarness.create('/signin');
    const form = harness.routeNativeElement!.querySelector('form')!;
    fill(form, {
      nome: 'Maria Souza',
      email,
      senha,
      confirmarSenha: senha,
      nomeEmpresa: 'Empresa Teste',
    });
    form.querySelector<HTMLInputElement>('#plano-padrao-nao')!.click();
    form.requestSubmit();

    const signup = http.expectOne({ method: 'POST', url: `${authUrl}/cadastro` });
    expect(signup.request.body).toEqual({
      nome: 'Maria Souza',
      email,
      senha,
      nomeEmpresa: 'Empresa Teste',
      usarPlanoPadrao: false,
    });
    reject(signup, 409, 'EMAIL_JA_CADASTRADO', 'Já existe um usuário com este e-mail.');
    harness.detectChanges();
    expect(submitError(form)).toBe('Já existe um usuário com este e-mail.');

    form.requestSubmit();
    http
      .expectOne(`${authUrl}/cadastro`)
      .flush({ success: true, data: session }, { status: 201, statusText: 'Created' });
    const me = await sessionCheck();
    expect(me.request.headers.get('Authorization')).toBe('Bearer access-token');
    me.flush({ success: true, data: profile });
    await vi.waitFor(() => expect(router.url).toBe('/app/dashboard'));
    flushDashboard(harness);
    expect(sessions.getSession()).toEqual(session);
    http.expectNone(`${authUrl}/login`);
  });

  it('shows the profile returned by the API and revokes the session even after access expires', async () => {
    const harness = await RouterTestingHarness.create('/login');
    sessions.save(session);
    const navigation = harness.navigateByUrl('/app/settings');
    const currentProfile = {
      ...profile,
      empresa: { ...profile.empresa, nome: 'Empresa Atualizada' },
    };
    (await sessionCheck()).flush({ success: true, data: currentProfile });
    await navigation;

    // A tela de configurações atualiza o perfil ao abrir
    harness.detectChanges();
    (await sessionCheck()).flush({ success: true, data: currentProfile });
    harness.detectChanges();

    const page = harness.routeNativeElement!;
    expect(page.querySelector('.identity-name')?.textContent?.trim()).toBe('Maria Souza');
    expect(page.querySelector('.identity-email')?.textContent?.trim()).toBe(email);
    expect(page.querySelector<HTMLInputElement>('#companyName')?.value).toBe('Empresa Atualizada');

    harness.routeNativeElement!.querySelector<HTMLButtonElement>('.logout-link')!.click();
    const logout = http.expectOne({ method: 'POST', url: `${authUrl}/logout` });
    expect(logout.request.headers.get('Authorization')).toBe('Bearer access-token');
    expect(logout.request.body).toEqual({ refreshToken: 'refresh-token' });
    expect(sessions.getSession()).toBeNull();
    reject(logout, 401, 'TOKEN_EXPIRADO', 'O token de acesso expirou.');

    const refresh = http.expectOne({ method: 'POST', url: `${authUrl}/refresh` });
    expect(refresh.request.body).toEqual({ refreshToken: 'refresh-token' });
    refresh.flush({
      success: true,
      data: {
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        expiresIn: 900,
        tokenType: 'Bearer',
      },
    });
    const revoke = http.expectOne({ method: 'POST', url: `${authUrl}/logout` });
    expect(revoke.request.headers.get('Authorization')).toBe('Bearer new-access');
    expect(revoke.request.body).toEqual({ refreshToken: 'new-refresh' });
    revoke.flush({ success: true, data: null });
    await vi.waitFor(() => expect(router.url).toBe('/login'));
    expect(sessions.getSession()).toBeNull();
  });

  it('redirects to login when the backend rejects the refresh token', async () => {
    const harness = await RouterTestingHarness.create('/login');
    sessions.save(session);
    const navigation = harness.navigateByUrl('/app/settings');
    reject(await sessionCheck(), 401, 'TOKEN_EXPIRADO', 'O token de acesso expirou.');
    reject(http.expectOne(`${authUrl}/refresh`), 401, 'REFRESH_TOKEN_INVALIDO', 'Sessão expirada.');
    await navigation;
    expect(router.url).toBe('/login');
    expect(sessions.getSession()).toBeNull();
  });

  async function sessionCheck(): Promise<TestRequest> {
    return vi.waitFor(() => http.expectOne({ method: 'GET', url: `${authUrl}/me` }));
  }

  /** Responde à primeira requisição do dashboard (lista de exercícios) com uma empresa sem exercícios. */
  function flushDashboard(harness: RouterTestingHarness): void {
    harness.detectChanges();
    http
      .expectOne((request) => request.url === `${apiConfiguration.baseUrl}/exercicios`)
      .flush({ success: true, data: [] });
  }
});

function fill(form: HTMLFormElement, values: Record<string, string>): void {
  for (const [name, value] of Object.entries(values)) {
    const input = form.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function submitError(form: HTMLFormElement): string | undefined {
  return form.querySelector('button[type="submit"]')?.previousElementSibling?.textContent?.trim();
}

function reject(request: TestRequest, status: number, code: string, message: string): void {
  request.flush(
    { success: false, data: null, error: { code, message } },
    { status, statusText: code },
  );
}

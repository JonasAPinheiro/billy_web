import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { apiConfiguration } from '../../core/configuration/api-configuration';
import { Account, AccountDomains } from '../../core/models/account';
import { AuthenticationSessionStorage } from '../../core/services/authentication-session-storage';
import { ChartOfAccounts } from './chart-of-accounts';

const baseUrl = apiConfiguration.baseUrl;
const accountsUrl = `${baseUrl}/contas`;
const importUrl = `${accountsUrl}/importar-padrao`;
const domainsUrl = `${baseUrl}/dominios`;
const caixa: Account = {
  id: 'caixa',
  codigo: '1.0.1',
  nome: 'Caixa',
  tipo: 'ATIVO',
  subtipo: 'CIRCULANTE',
  natureza: 'DEVEDORA',
  grupoDre: null,
  funcaoSistema: null,
  ativa: true,
  possuiMovimento: false,
};
const vendas: Account = {
  id: 'vendas',
  codigo: '4.0.2',
  nome: 'Vendas',
  tipo: 'RECEITA',
  subtipo: null,
  natureza: 'CREDORA',
  grupoDre: 'RECEITA_BRUTA',
  funcaoSistema: null,
  ativa: true,
  possuiMovimento: false,
};
const domains: AccountDomains = {
  tiposConta: [
    { codigo: 'ATIVO', rotulo: 'Ativo' },
    { codigo: 'RECEITA', rotulo: 'Receita' },
  ],
  subtiposConta: [{ codigo: 'CIRCULANTE', rotulo: 'Circulante' }],
  naturezas: [{ codigo: 'DEVEDORA', rotulo: 'Devedora' }],
  gruposDre: [{ codigo: 'RECEITA_BRUTA', rotulo: 'Receita Bruta' }],
  funcoesSistema: [],
};

describe('Plano de contas', () => {
  let fixture: ComponentFixture<ChartOfAccounts>;
  let element: HTMLElement;
  let http: HttpTestingController;
  let sessions: AuthenticationSessionStorage;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ChartOfAccounts],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });

    http = TestBed.inject(HttpTestingController);
    sessions = TestBed.inject(AuthenticationSessionStorage);
    sessions.save({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      tokenType: 'Bearer',
      expiresIn: 900,
      usuario: { id: 'usuario', nome: 'Aluna', email: 'aluna@example.com', criadoEm: '2026-11-28' },
      empresa: { id: 'empresa', nome: 'Empresa', criadoEm: '2026-11-28' },
    });
    fixture = TestBed.createComponent(ChartOfAccounts);
    element = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    sessions.clear();
  });

  it('lists the company accounts and requests the next page with the session token', () => {
    http.expectOne(domainsUrl).flush({ success: true, data: domains });
    const list = expectPage(1);
    expect(list.request.headers.get('Authorization')).toBe('Bearer access-token');
    expect(list.request.params.keys()).toEqual(['formato', 'page', 'pageSize']);
    list.flush(accountPage([caixa], 1, 2));
    fixture.detectChanges();
    expect(element.querySelector('tbody')?.textContent).toMatch(
      /1\.0\.1\s*Caixa\s*Ativo\s*Circulante/,
    );

    element.querySelector<HTMLButtonElement>('nav button:last-child')!.click();
    expectPage(2).flush(accountPage([vendas], 2, 2));
    fixture.detectChanges();
    expect(element.querySelector('nav')?.textContent).toContain('Página 2 de 2');
    expect(element.querySelector('tbody')?.textContent).toContain('Vendas');
  });

  it('opens the modal even when the catalog is unavailable and lets the user retry there', () => {
    expectPage(1).flush(accountPage([], 1, 0));
    const catalog = http.expectOne(domainsUrl);
    element.querySelector<HTMLButtonElement>('.new-account-button')!.click();
    fixture.detectChanges();
    const modal = element.querySelector('[role="dialog"]')!;
    expect(modal.querySelector('[role="status"]')?.textContent).toContain('Carregando opções');
    catalog.flush('Indisponível', { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();

    modal.querySelector<HTMLButtonElement>('.btn-outline-secondary')!.click();
    http.expectOne(domainsUrl).flush({ success: true, data: domains });
    fixture.detectChanges();
    expect(modal.querySelector('form')).toBeTruthy();
  });

  it('requires the subtype for assets, shows duplicate errors, and refreshes after creation', async () => {
    http.expectOne(domainsUrl).flush({ success: true, data: domains });
    expectPage(1).flush(accountPage([], 1, 0));
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.new-account-button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const form = element.querySelector('form')!;
    const number = form.querySelector<HTMLInputElement>('#account-number')!;
    const name = form.querySelector<HTMLInputElement>('#account-name')!;
    const subtype = form.querySelector<HTMLSelectElement>('#account-subtype')!;
    number.value = '1.0.1';
    number.dispatchEvent(new Event('input'));
    name.value = ' Caixa ';
    name.dispatchEvent(new Event('input'));
    form.requestSubmit();
    http.expectNone({ method: 'POST', url: accountsUrl });

    subtype.value = 'CIRCULANTE';
    subtype.dispatchEvent(new Event('change'));
    form.requestSubmit();
    const create = http.expectOne({ method: 'POST', url: accountsUrl });
    expect(create.request.headers.get('Authorization')).toBe('Bearer access-token');
    expect(create.request.serializeBody()).toBe(
      JSON.stringify({
        codigo: '1.0.1',
        nome: 'Caixa',
        tipo: 'ATIVO',
        subtipo: 'CIRCULANTE',
      }),
    );
    create.flush(
      {
        success: false,
        error: { code: 'CODIGO_DUPLICADO', message: 'Já existe uma conta com esse código.' },
      },
      {
        status: 409,
        statusText: 'Conflict',
      },
    );
    fixture.detectChanges();
    expect(form.querySelector('[role="alert"]')?.textContent).toContain('Já existe uma conta');

    form.requestSubmit();
    http.expectOne({ method: 'POST', url: accountsUrl }).flush(
      { success: true, data: caixa },
      {
        status: 201,
        statusText: 'Created',
      },
    );
    expectPage(1).flush(accountPage([caixa], 1, 1));
    fixture.detectChanges();
    expect(element.querySelector('[role="dialog"]')).toBeNull();
    expect(element.querySelector('tbody')?.textContent).toContain('Caixa');
    expect(element.querySelector('[role="status"]')?.textContent).toContain('criada com sucesso');
  });

  it('imports with the session token and refreshes the displayed accounts with the returned counts', () => {
    http.expectOne(domainsUrl).flush({ success: true, data: domains });
    const customAccount = { ...caixa, nome: 'Caixa da loja' };
    expectPage(1).flush(accountPage([customAccount], 1, 1));
    fixture.detectChanges();

    const button = element.querySelector<HTMLButtonElement>('.import-plan-button')!;
    button.click();
    const request = http.expectOne({ method: 'POST', url: importUrl });
    expect(request.request.headers.get('Authorization')).toBe('Bearer access-token');
    expect(request.request.body).toBeNull();
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
    button.click();
    http.expectNone({ method: 'POST', url: importUrl });

    request.flush({ success: true, data: { criadas: 1, jaExistentes: 1 } });
    expectPage(1).flush(accountPage([customAccount, vendas], 1, 1));
    fixture.detectChanges();
    expect(element.querySelector('[role="status"]')?.textContent).toContain(
      '1 conta criada e 1 já cadastrada',
    );
    expect(element.querySelector('tbody')?.textContent).toContain('Caixa da loja');
    expect(element.querySelector('tbody')?.textContent).toContain('Vendas');
    expect(button.disabled).toBe(false);
  });

  it('shows import errors and lets the user retry without replacing the current list', () => {
    http.expectOne(domainsUrl).flush({ success: true, data: domains });
    expectPage(1).flush(accountPage([caixa], 1, 1));
    fixture.detectChanges();

    const button = element.querySelector<HTMLButtonElement>('.import-plan-button')!;
    button.click();
    http.expectOne({ method: 'POST', url: importUrl }).flush(
      { success: false, error: { code: 'IMPORTACAO_FALHOU', message: 'Falha ao importar.' } },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    fixture.detectChanges();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Falha ao importar.');
    expect(element.querySelector('tbody')?.textContent).toContain('Caixa');
    expect(button.disabled).toBe(false);
    http.expectNone((request) => request.method === 'GET' && request.url === accountsUrl);

    button.click();
    http.expectOne({ method: 'POST', url: importUrl }).flush({
      success: true,
      data: { criadas: 0, jaExistentes: 1 },
    });
    expectPage(1).flush(accountPage([caixa], 1, 1));
    fixture.detectChanges();
    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(element.querySelector('[role="status"]')?.textContent).toContain('0 contas criadas');
  });

  it('deactivates an account with entries and edits only its name and active status', async () => {
    http.expectOne(domainsUrl).flush({ success: true, data: domains });
    const usedAccount = { ...caixa, possuiMovimento: true };
    expectPage(1).flush(accountPage([usedAccount], 1, 1));
    fixture.detectChanges();
    expect(element.querySelector('[aria-label="Excluir conta 1.0.1"]')).toBeNull();

    element.querySelector<HTMLButtonElement>('[aria-label="Desativar conta 1.0.1"]')!.click();
    const deactivate = http.expectOne({ method: 'PATCH', url: `${accountsUrl}/caixa` });
    expect(deactivate.request.headers.get('Authorization')).toBe('Bearer access-token');
    expect(deactivate.request.body).toEqual({ ativa: false });
    const inactiveAccount = { ...usedAccount, ativa: false };
    deactivate.flush({ success: true, data: inactiveAccount });
    expectPage(1).flush(accountPage([inactiveAccount], 1, 1));
    fixture.detectChanges();
    expect(element.querySelector('tbody')?.textContent).toContain('Inativa');
    expect(element.querySelector('[aria-label="Desativar conta 1.0.1"]')).toBeNull();

    element.querySelector<HTMLButtonElement>('[aria-label="Editar conta 1.0.1"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const dialog = element.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Editar conta contábil');
    expect(dialog.querySelector<HTMLInputElement>('#account-number')?.readOnly).toBe(true);
    expect(dialog.querySelector('#account-type')).toBeNull();
    const name = dialog.querySelector<HTMLInputElement>('#account-name')!;
    expect(name.value).toBe('Caixa');
    name.value = 'Caixa principal';
    name.dispatchEvent(new Event('input'));
    dialog.querySelector<HTMLInputElement>('#account-active')!.click();
    dialog.querySelector('form')!.requestSubmit();

    const update = http.expectOne({ method: 'PATCH', url: `${accountsUrl}/caixa` });
    expect(update.request.body).toEqual({ nome: 'Caixa principal', ativa: true });
    const updated = { ...usedAccount, nome: 'Caixa principal' };
    update.flush({ success: true, data: updated });
    expectPage(1).flush(accountPage([updated], 1, 1));
    fixture.detectChanges();
    expect(element.querySelector('tbody')?.textContent).toContain('Caixa principal');
    expect(element.querySelector('[aria-label="Desativar conta 1.0.1"]')).toBeTruthy();
  });

  it('edits the structure of an unused account and clears an optional system function', async () => {
    const existing = { ...caixa, funcaoSistema: 'ESTOQUES' };
    http.expectOne(domainsUrl).flush({
      success: true,
      data: { ...domains, funcoesSistema: [{ codigo: 'ESTOQUES', rotulo: 'Estoques' }] },
    });
    expectPage(1).flush(accountPage([existing], 1, 1));
    fixture.detectChanges();
    expect(element.querySelector('[aria-label="Excluir conta 1.0.1"]')).toBeNull();

    element.querySelector<HTMLButtonElement>('[aria-label="Editar conta 1.0.1"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const dialog = element.querySelector('[role="dialog"]')!;
    const number = dialog.querySelector<HTMLInputElement>('#account-number')!;
    const systemFunction = dialog.querySelector<HTMLSelectElement>('#account-system-function')!;
    expect(number.value).toBe('1.0.1');
    expect(systemFunction.value).toBe('ESTOQUES');
    number.value = '1.0.2';
    number.dispatchEvent(new Event('input'));
    systemFunction.value = '';
    systemFunction.dispatchEvent(new Event('change'));
    const form = dialog.querySelector('form')!;
    form.requestSubmit();
    const rejected = http.expectOne({ method: 'PATCH', url: `${accountsUrl}/caixa` });
    expect(rejected.request.body).toEqual({ codigo: '1.0.2', funcaoSistema: null });
    rejected.flush(
      { success: false, error: { code: 'CODIGO_DUPLICADO', message: 'Código já cadastrado.' } },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('Código já cadastrado.');

    number.value = '1.0.3';
    number.dispatchEvent(new Event('input'));
    form.requestSubmit();
    const update = http.expectOne({ method: 'PATCH', url: `${accountsUrl}/caixa` });
    expect(update.request.body).toEqual({ codigo: '1.0.3', funcaoSistema: null });
    const updated = { ...existing, ...update.request.body };
    update.flush({ success: true, data: updated });
    expectPage(1).flush(accountPage([updated], 1, 1));
    fixture.detectChanges();
    expect(element.querySelector('[role="dialog"]')).toBeNull();
    expect(element.querySelector('[role="status"]')?.textContent).toContain('atualizada com sucesso');
  });

  it('retries the list with a renewed token when the access token expires', () => {
    http.expectOne(domainsUrl).flush({ success: true, data: domains });
    expectPage(1).flush(
      { success: false, error: { code: 'TOKEN_EXPIRADO', message: 'Token expirado.' } },
      {
        status: 401,
        statusText: 'Unauthorized',
      },
    );
    const refresh = http.expectOne({ method: 'POST', url: `${baseUrl}/auth/refresh` });
    expect(refresh.request.body).toEqual({ refreshToken: 'refresh-token' });
    refresh.flush({
      success: true,
      data: {
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        tokenType: 'Bearer',
        expiresIn: 900,
      },
    });
    const retry = expectPage(1);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new-access');
    retry.flush(accountPage([], 1, 0));
    fixture.detectChanges();
    expect(element.querySelector('tbody')?.textContent).toContain('Nenhuma conta cadastrada');
  });

  function expectPage(page: number) {
    return http.expectOne(
      (request) =>
        request.method === 'GET' &&
        request.url === accountsUrl &&
        request.params.get('page') === `${page}` &&
        request.params.get('formato') === 'lista',
    );
  }
});

function accountPage(accounts: Account[], page: number, totalPages: number) {
  return { success: true, data: accounts, meta: { pagination: { page, totalPages } } };
}

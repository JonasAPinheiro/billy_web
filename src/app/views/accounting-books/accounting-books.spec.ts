import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { apiConfiguration } from '../../core/configuration/api-configuration';
import { MainLayout } from '../../core/main-layout/main-layout';
import { AccountingTransaction, LedgerReport } from '../../core/models/accounting-transaction';
import { AuthenticationSessionStorage } from '../../core/services/authentication-session-storage';
import { JournalBook } from '../journal-book/journal-book';
import { LedgerBook } from '../ledger-book/ledger-book';

const baseUrl = apiConfiguration.baseUrl;
const url = {
  accounts: `${baseUrl}/contas`,
  transactions: `${baseUrl}/lancamentos`,
  journal: `${baseUrl}/relatorios/livro-diario`,
  ledger: `${baseUrl}/relatorios/livro-razao`,
};
const activeAccounts = [
  { id: 'caixa', codigo: '1.0.1', nome: 'Caixa', ativa: true },
  { id: 'capital', codigo: '2.0.1', nome: 'Capital', ativa: true },
  { id: 'reserva', codigo: '2.0.2', nome: 'Reserva', ativa: true },
];
const transaction: AccountingTransaction = {
  id: 'lancamento',
  numero: '000001',
  data: '2026-11-10',
  historico: 'Integralização',
  documento: 'NF-42',
  origem: 'MANUAL',
  estornado: false,
  partidas: [
    {
      id: 'p1',
      contaId: 'caixa',
      contaCodigo: '1.0.1',
      contaNome: 'Caixa',
      tipo: 'DEBITO',
      valor: '0.30',
    },
    {
      id: 'p2',
      contaId: 'capital',
      contaCodigo: '2.0.1',
      contaNome: 'Capital',
      tipo: 'CREDITO',
      valor: '0.10',
    },
    {
      id: 'p3',
      contaId: 'reserva',
      contaCodigo: '2.0.2',
      contaNome: 'Reserva',
      tipo: 'CREDITO',
      valor: '0.20',
    },
  ],
};
const ledger: LedgerReport = {
  contas: [
    {
      conta: activeAccounts[0],
      saldoAnterior: { valor: '10.00', lado: 'DEVEDOR' },
      saldoFinal: { valor: '10.30', lado: 'DEVEDOR' },
      movimentos: [
        {
          data: transaction.data,
          lancamentoId: transaction.id,
          numero: transaction.numero,
          historico: transaction.historico,
          debito: '0.30',
          credito: '0.00',
          saldo: { valor: '10.30', lado: 'DEVEDOR' },
        },
      ],
    },
  ],
};

describe('Lançamentos e livros contábeis', () => {
  let http: HttpTestingController;
  let sessions: AuthenticationSessionStorage;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MainLayout, JournalBook, LedgerBook],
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
  });

  afterEach(() => {
    http.verify();
    sessions.clear();
  });

  it('starts a transaction from the sidebar and saves multiple balanced entries in decimal format', async () => {
    const fixture = TestBed.createComponent(MainLayout);
    const element: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    const newButton = Array.from(element.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Novo lançamento'),
    );
    newButton!.click();
    fixture.detectChanges();

    const accounts = http.expectOne((request) => request.url === url.accounts);
    expect(accounts.request.params.get('ativa')).toBe('true');
    accounts.flush({ success: true, data: activeAccounts });
    fixture.detectChanges();
    await fixture.whenStable();

    const form = element.querySelector('form')!;
    setField(form, '#transaction-date', '2026-11-10');
    setField(form, '#transaction-description', 'Integralização');
    setField(form, '#transaction-document', 'NF-42');
    setField(form, '#entry-account-0', 'caixa');
    const amount = form.querySelector<HTMLInputElement>('#entry-amount-0')!;
    setField(form, '#entry-amount-0', '123456');
    expect(amount.value).toBe('R$\u00a01.234,56');
    const paste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: { getData: () => 'R$ 1.234,509' } });
    amount.dispatchEvent(paste);
    expect(amount.value).toBe('R$\u00a01.234,50');
    setField(form, '#entry-amount-0', '0,30');
    setField(form, '#entry-account-1', 'capital');
    setField(form, '#entry-amount-1', '0,10');
    Array.from(form.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Adicionar partida'))!
      .click();
    fixture.detectChanges();
    await fixture.whenStable();
    setField(form, '#entry-side-2', 'CREDITO');
    setField(form, '#entry-account-2', 'reserva');
    setField(form, '#entry-amount-2', '0,21');
    form.requestSubmit();
    http.expectNone({ method: 'POST', url: url.transactions });
    fixture.detectChanges();
    expect(form.querySelector('[role="alert"]')?.textContent).toContain('débitos deve ser igual');

    setField(form, '#entry-amount-2', '0,20');
    form.requestSubmit();
    const create = http.expectOne({ method: 'POST', url: url.transactions });
    expect(create.request.headers.get('Authorization')).toBe('Bearer access-token');
    expect(create.request.body).toEqual({
      data: transaction.data,
      historico: transaction.historico,
      documento: 'NF-42',
      partidas: transaction.partidas.map(({ contaId, tipo, valor }) => ({ contaId, tipo, valor })),
    });
    create.flush({ success: true, data: transaction }, { status: 201, statusText: 'Created' });
    fixture.detectChanges();
    expect(element.querySelector('[role="dialog"]')).toBeNull();
    expect(element.querySelector('[role="status"]')?.textContent).toContain('000001 salvo');
  });

  it('filters the formal journal and preserves all entries and the document when editing', async () => {
    const fixture = TestBed.createComponent(JournalBook);
    const element: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    expectBook(url.journal).flush(journalPage());
    fixture.detectChanges();
    await fixture.whenStable();

    const filters = element.querySelector('form')!;
    setField(filters, '#start-date', '2026-11-01');
    setField(filters, '#end-date', '2026-11-30');
    filters.querySelector<HTMLInputElement>('#journal-closing')!.click();
    filters.requestSubmit();
    const report = expectBook(url.journal);
    expect(report.request.params.get('dataInicio')).toBe('2026-11-01');
    expect(report.request.params.get('dataFim')).toBe('2026-11-30');
    expect(report.request.params.get('incluirEncerramento')).toBe('true');
    report.flush(journalPage());
    fixture.detectChanges();
    expect(element.querySelector('tbody')?.textContent).toContain('Reserva');
    element.querySelector<HTMLButtonElement>('button[title="Editar lançamento"]')!.click();
    fixture.detectChanges();
    http
      .expectOne(`${url.transactions}/${transaction.id}`)
      .flush({ success: true, data: transaction });

    const accountPage = http.expectOne((request) => request.url === url.accounts);
    accountPage.flush({
      success: true,
      data: activeAccounts.slice(0, 2),
      meta: { pagination: { page: 1, totalPages: 2 } },
    });
    http
      .expectOne((request) => request.url === url.accounts && request.params.get('page') === '2')
      .flush({
        success: true,
        data: activeAccounts.slice(2),
        meta: { pagination: { page: 2, totalPages: 2 } },
      });

    fixture.detectChanges();
    await fixture.whenStable();
    const edit = element.querySelector<HTMLFormElement>('[role="dialog"] form')!;
    expect(edit.querySelector<HTMLInputElement>('input[name^="entryAmount"]')?.value).toBe('R$\u00a00,30');
    setField(edit, '#transaction-description', 'Capital integralizado');
    edit.requestSubmit();
    const update = http.expectOne({ method: 'PUT', url: `${url.transactions}/${transaction.id}` });
    expect(update.request.body).toEqual({
      data: transaction.data,
      documento: 'NF-42',
      historico: 'Capital integralizado',
      partidas: transaction.partidas.map(({ contaId, tipo, valor }) => ({ contaId, tipo, valor })),
    });
    const edited = { ...transaction, historico: 'Capital integralizado' };
    update.flush({ success: true, data: edited });
    const reload = expectBook(url.journal);
    expect(reload.request.params.get('dataInicio')).toBe('2026-11-01');
    reload.flush(journalPage(edited));
    fixture.detectChanges();
    expect(element.querySelector('tbody')?.textContent).toContain('Capital integralizado');
  });

  it('filters the ledger by account and reverses the selected entry without changing the filter', async () => {
    const fixture = TestBed.createComponent(LedgerBook);
    const element: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    expectBook(url.ledger).flush({ success: true, data: ledger });
    http
      .expectOne((request) => request.url === url.accounts)
      .flush({ success: true, data: activeAccounts });
    fixture.detectChanges();
    await fixture.whenStable();

    const filters = element.querySelector('form')!;
    setField(filters, '#ledger-account', 'caixa');
    filters.requestSubmit();
    const report = expectBook(url.ledger);
    expect(report.request.params.get('contaId')).toBe('caixa');
    report.flush({ success: true, data: ledger });
    fixture.detectChanges();
    expect(element.querySelector('.closing-balance-row')?.textContent).toContain('10,30 D');
    element.querySelector<HTMLButtonElement>('button[title="Estornar lançamento"]')!.click();
    fixture.detectChanges();
    http
      .expectOne(`${url.transactions}/${transaction.id}`)
      .flush({ success: true, data: transaction });
    fixture.detectChanges();
    await fixture.whenStable();

    const reverse = element.querySelector<HTMLFormElement>('[role="dialog"] form')!;
    setField(reverse, '#reversal-date', '2026-11-09');
    reverse.requestSubmit();
    const reverseUrl = `${url.transactions}/${transaction.id}/estornar`;
    http.expectNone({ method: 'POST', url: reverseUrl });
    setField(reverse, '#reversal-date', '2026-11-12');
    setField(reverse, '#reversal-reason', 'Duplicidade');
    reverse.requestSubmit();
    const request = http.expectOne({ method: 'POST', url: reverseUrl });
    expect(request.request.body).toEqual({ data: '2026-11-12', motivo: 'Duplicidade' });
    request.flush({ success: true, data: { ...transaction, id: 'estorno', origem: 'ESTORNO' } });
    const reload = expectBook(url.ledger);
    expect(reload.request.params.get('contaId')).toBe('caixa');
    reload.flush({ success: true, data: ledger });
    fixture.detectChanges();
    expect(element.querySelector('[role="dialog"]')).toBeNull();
    expect(element.querySelector('[role="status"]')?.textContent).toContain('Lançamento estornado');
  });

  function expectBook(endpoint: string) {
    return http.expectOne((request) => request.method === 'GET' && request.url === endpoint);
  }
});

function setField(form: HTMLElement, selector: string, value: string): void {
  const field = form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
    selector,
  )!;
  field.value = value;
  field.dispatchEvent(
    new Event(field instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }),
  );
}

function journalPage(item = transaction) {
  return {
    success: true,
    data: {
      lancamentos: [item],
      totais: { quantidadeLancamentos: 1, debito: '0.30', credito: '0.30' },
    },
  };
}

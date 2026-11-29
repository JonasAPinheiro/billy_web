import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { apiConfiguration } from '../../core/configuration/api-configuration';
import {
  BalanceSheetReport,
  IncomeStatementReport,
  TrialBalanceReport,
} from '../../core/models/financial-report';
import { AuthenticationSessionStorage } from '../../core/services/authentication-session-storage';
import { BalanceSheet } from '../balance-sheet/balance-sheet';
import { IncomeStatement } from '../income-statement/income-statement';
import { TrialBalance } from '../trial-balance/trial-balance';

const reportsUrl = `${apiConfiguration.baseUrl}/relatorios`;
const period = { dataInicio: '2026-10-01', dataFim: '2026-10-31' };
const trial: TrialBalanceReport = {
  periodo: period,
  contas: [
    {
      contaId: 'caixa',
      codigo: '1.0.1',
      nome: 'Caixa',
      saldoAnterior: { valor: '5.00', lado: 'DEVEDOR' },
      debito: '10.00',
      credito: '2.00',
      saldoAtual: { valor: '13.00', lado: 'DEVEDOR' },
    },
  ],
  totais: {
    saldoAnteriorDevedor: '5.00',
    saldoAnteriorCredor: '5.00',
    debito: '12.00',
    credito: '12.00',
    saldoAtualDevedor: '13.00',
    saldoAtualCredor: '13.00',
  },
  conferido: true,
};
const balance: BalanceSheetReport = {
  dataBase: '2026-10-31',
  ativo: {
    total: '99.58',
    grupos: [
      {
        codigo: 'IMOBILIZADO',
        nome: 'Imobilizado',
        total: '99.58',
        contas: [
          {
            contaId: 'equipamento',
            codigo: '1.2.1',
            nome: 'Equipamentos',
            valor: '100.00',
            redutora: false,
          },
          {
            contaId: 'depreciacao',
            codigo: '1.2.2',
            nome: 'Depreciação acumulada',
            valor: '-0.42',
            redutora: true,
          },
        ],
      },
    ],
  },
  passivo: { total: '20.00', grupos: [] },
  patrimonioLiquido: {
    total: '79.58',
    contas: [
      {
        contaId: 'capital',
        codigo: '2.0.1',
        nome: 'Capital social',
        valor: '80.00',
        redutora: false,
      },
      {
        contaId: null,
        codigo: null,
        nome: 'Resultado do Exercício (apurado, ainda não encerrado)',
        valor: '-0.42',
        redutora: false,
      },
    ],
  },
  totalPassivoMaisPatrimonioLiquido: '99.58',
  conferido: true,
};
const income: IncomeStatementReport = {
  periodo: period,
  linhas: [
    {
      codigo: 'RECEITA_BRUTA',
      descricao: 'Receita Bruta',
      tipo: 'GRUPO',
      valor: '100.00',
      percentualReceitaLiquida: '100.00',
      contas: [{ codigo: '3.0.1', nome: 'Receita de serviços', valor: '100.00' }],
    },
    {
      codigo: 'DESPESAS_OPERACIONAIS',
      descricao: 'Despesas operacionais',
      tipo: 'GRUPO',
      valor: '-110.00',
      percentualReceitaLiquida: '-110.00',
      contas: [{ codigo: '4.0.1', nome: 'Despesas administrativas', valor: '-110.00' }],
    },
    {
      codigo: 'RESULTADO_LIQUIDO',
      descricao: 'Resultado líquido',
      tipo: 'SUBTOTAL',
      valor: '-10.00',
      percentualReceitaLiquida: '-10.00',
    },
  ],
  resultadoLiquido: '-10.00',
  tipoResultado: 'PREJUIZO',
};

describe('Relatórios contábeis', () => {
  let http: HttpTestingController;
  let sessions: AuthenticationSessionStorage;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TrialBalance, BalanceSheet, IncomeStatement],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    sessions = TestBed.inject(AuthenticationSessionStorage);
    sessions.save({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      tokenType: 'Bearer',
      expiresIn: 900,
      usuario: { id: 'usuario', nome: 'Aluna', email: 'aluna@example.com', criadoEm: '2026-11-29' },
      empresa: { id: 'empresa', nome: 'Empresa', criadoEm: '2026-11-29' },
    });
  });

  afterEach(() => {
    http.verify();
    sessions.clear();
  });

  it('requests the authenticated trial balance and shows movements, current balance and movement totals', async () => {
    const fixture = TestBed.createComponent(TrialBalance);
    const element: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    const initial = expectReport('balancete');
    expect(initial.request.headers.get('Authorization')).toBe('Bearer access-token');
    initial.flush({ success: true, data: trial });
    fixture.detectChanges();
    await fixture.whenStable();

    setDate(element, '#trial-start', '2026-11-01');
    setDate(element, '#trial-end', period.dataFim);
    element.querySelector('form')!.requestSubmit();
    http.expectNone((request) => request.url === `${reportsUrl}/balancete`);
    fixture.detectChanges();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Informe um período válido',
    );

    setDate(element, '#trial-start', period.dataInicio);
    element.querySelector<HTMLInputElement>('#trial-zero')!.click();
    element.querySelector<HTMLInputElement>('#trial-closing')!.click();
    element.querySelector('form')!.requestSubmit();
    const filtered = expectReport('balancete');
    expect(filtered.request.params.get('dataInicio')).toBe(period.dataInicio);
    expect(filtered.request.params.get('dataFim')).toBe(period.dataFim);
    expect(filtered.request.params.get('incluirZeradas')).toBe('true');
    expect(filtered.request.params.get('incluirEncerramento')).toBe('true');
    filtered.flush({ success: true, data: trial });
    fixture.detectChanges();
    expect(
      Array.from(element.querySelectorAll('thead th'), (cell) => cell.textContent?.trim()),
    ).toEqual(['Conta', 'Débito', 'Crédito', 'Saldo atual']);
    expect(element.querySelector('tbody th')?.textContent).toContain('1.0.1 · Caixa');
    expect(
      Array.from(element.querySelectorAll('tbody td'), (cell) => cell.textContent?.trim()),
    ).toEqual(['R$\u00a010,00', 'R$\u00a02,00', 'R$\u00a013,00 D']);
    expect(
      Array.from(element.querySelectorAll('tfoot td'), (cell) => cell.textContent?.trim()),
    ).toEqual(['R$\u00a012,00', 'R$\u00a012,00', '']);
    expect(element.textContent).toContain('Balancete conferido');
  });

  it('requests the balance sheet by base date and preserves the negative reduction and partial result', async () => {
    const fixture = TestBed.createComponent(BalanceSheet);
    const element: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    expectReport('balanco-patrimonial').flush({ success: true, data: balance });
    fixture.detectChanges();
    await fixture.whenStable();

    setDate(element, '#balance-date', balance.dataBase);
    element.querySelector<HTMLInputElement>('#balance-zero')!.click();
    element.querySelector('form')!.requestSubmit();
    const filtered = expectReport('balanco-patrimonial');
    expect(filtered.request.params.get('dataBase')).toBe(balance.dataBase);
    expect(filtered.request.params.get('incluirZerados')).toBe('true');
    filtered.flush({ success: true, data: balance });
    fixture.detectChanges();

    const assets = element.querySelector('[aria-labelledby="balance-assets-title"]')!;
    expect(assets.textContent).toContain('Imobilizado');
    expect(assets.textContent).toContain('Depreciação acumulada');
    expect(assets.querySelectorAll('tbody td')[1]?.textContent).toMatch(/-R\$\s*0,42/);
    expect(element.textContent).toContain('Resultado do Exercício (apurado, ainda não encerrado)');
    expect(element.textContent).toContain('Balanço conferido');
  });

  it('applies the income statement filters and renders the signed net result and percentages', async () => {
    const fixture = TestBed.createComponent(IncomeStatement);
    const element: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    expectReport('dre').flush({ success: true, data: income });
    fixture.detectChanges();
    await fixture.whenStable();

    setDate(element, '#income-start', period.dataInicio);
    setDate(element, '#income-end', period.dataFim);
    element.querySelector<HTMLInputElement>('#income-closing')!.click();
    element.querySelector('form')!.requestSubmit();
    const filtered = expectReport('dre');
    expect(filtered.request.params.get('dataInicio')).toBe(period.dataInicio);
    expect(filtered.request.params.get('dataFim')).toBe(period.dataFim);
    expect(filtered.request.params.get('incluirEncerramento')).toBe('true');
    filtered.flush({ success: true, data: income });
    fixture.detectChanges();

    expect(element.querySelector('.statement-account')?.textContent).toContain(
      'Receita de serviços',
    );
    const result = element.querySelector('.net-result-row')!;
    expect(result.textContent).toContain('Prejuízo líquido do período');
    expect(result.querySelector('td')?.textContent).toMatch(/-R\$\s*10,00/);
    expect(result.textContent).toContain('-10,00%');
  });

  function expectReport(endpoint: string) {
    return http.expectOne(
      (request) => request.method === 'GET' && request.url === `${reportsUrl}/${endpoint}`,
    );
  }
});

function setDate(element: HTMLElement, selector: string, value: string): void {
  const input = element.querySelector<HTMLInputElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

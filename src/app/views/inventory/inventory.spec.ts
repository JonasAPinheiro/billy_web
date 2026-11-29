import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { apiConfiguration } from '../../core/configuration/api-configuration';
import { AccountingTransaction } from '../../core/models/accounting-transaction';
import {
  KardexReport,
  StockMovement,
  StockPosition,
  StockProduct,
} from '../../core/models/inventory';
import { AuthenticationSessionStorage } from '../../core/services/authentication-session-storage';
import { Inventory } from './inventory';

const base = apiConfiguration.baseUrl;
const productsUrl = `${base}/produtos`;
const movementsUrl = `${base}/estoque/movimentacoes`;
const positionUrl = `${base}/estoque/posicao`;

const product: StockProduct = {
  id: 'prod-1',
  codigo: 'MERC-001',
  nome: 'Camiseta',
  unidade: 'UN',
  precoVenda: '100.00',
  estoqueMinimo: '10.000',
  quantidadeAtual: '8.000',
  custoMedioAtual: '60.0000',
  valorTotalAtual: '480.00',
  ativo: true,
};
const position: StockPosition = {
  dataBase: '2026-11-29',
  totalGeral: '480.00',
  itens: [
    {
      produtoId: product.id,
      codigo: product.codigo,
      nome: product.nome,
      unidade: product.unidade,
      quantidade: '8.000',
      custoMedio: '60.0000',
      valorTotal: '480.00',
      abaixoDoMinimo: true,
    },
  ],
  conciliacao: {
    contaEstoques: { codigo: '1.0.4', saldo: '475.00' },
    diferenca: '5.00',
    conciliado: false,
  },
};
const movement: StockMovement = {
  id: 'mov-1',
  data: '2026-11-29',
  tipo: 'VENDA',
  produto: product,
  quantidade: '2.250',
  custoUnitario: '60.0000',
  custoTotal: '135.00',
  valorVenda: '225.00',
  contaContrapartida: { id: 'caixa', codigo: '1.0.1', nome: 'Caixa' },
  documento: 'NF 20',
  observacao: null,
  saldoQuantidadeApos: '5.750',
  saldoValorApos: '345.00',
  estornada: false,
  lancamentos: { principalId: 'l-1', custoId: 'l-2' },
};
const journalEntry: AccountingTransaction = {
  id: 'l-1',
  numero: '000021',
  data: movement.data,
  historico: 'Venda',
  documento: movement.documento,
  origem: 'ESTOQUE',
  estornado: false,
  partidas: [
    {
      id: 'p-1',
      contaId: 'caixa',
      contaCodigo: '1.0.1',
      contaNome: 'Caixa',
      tipo: 'DEBITO',
      valor: '225.00',
    },
    {
      id: 'p-2',
      contaId: 'receita',
      contaCodigo: '3.0.1',
      contaNome: 'Receita de vendas',
      tipo: 'CREDITO',
      valor: '225.00',
    },
  ],
};

describe('Controle de estoque', () => {
  let fixture: ComponentFixture<Inventory>;
  let element: HTMLElement;
  let http: HttpTestingController;
  let sessions: AuthenticationSessionStorage;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Inventory],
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
    fixture = TestBed.createComponent(Inventory);
    element = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    sessions.clear();
  });

  it('shows the inventory and accounting difference and opens the product Kardex', () => {
    const request = expectGet(positionUrl);
    expect(request.request.headers.get('Authorization')).toBe('Bearer access-token');
    request.flush(ok(position));
    fixture.detectChanges();
    expect(element.textContent).toContain('Com divergência');
    expect(element.textContent).toMatch(/Diferença de R\$\s*5,00/);
    expect(element.textContent).toContain('Abaixo do mínimo (1)');

    element
      .querySelector<HTMLButtonElement>('button[aria-label="Ver Kardex de Camiseta"]')!
      .click();
    expectGet(productsUrl).flush(ok([product]));
    const kardex = expectGet(`${productsUrl}/${product.id}/kardex`);
    expect(kardex.request.params.get('dataInicio')).toMatch(/-01-01$/);
    const report: KardexReport = {
      produto: product,
      periodo: { dataInicio: '2026-11-01', dataFim: '2026-11-29' },
      saldoInicial: { quantidade: '0.000', valorTotal: '0.00' },
      saldoFinal: { quantidade: '8.000', valorTotal: '480.00', custoMedio: '60.0000' },
      movimentos: [
        {
          id: 'entrada',
          data: '2026-11-29',
          tipo: 'COMPRA',
          documento: 'NF 01',
          entrada: { quantidade: '8.000', custoUnitario: '60.0000', custoTotal: '480.00' },
          saida: null,
          saldo: { quantidade: '8.000', custoMedio: '60.0000', valorTotal: '480.00' },
        },
      ],
      totais: {
        entradas: { quantidade: '8.000', custoTotal: '480.00' },
        saidas: { quantidade: '0.000', custoTotal: '0.00' },
      },
    };
    kardex.flush(ok(report));
    fixture.detectChanges();
    expect(element.querySelector('tbody')?.textContent).toContain('NF 01');
    expect(element.textContent).toContain('Saldo final');
  });

  it('creates a product and accepts catalog updates without posting a stock movement', async () => {
    const createdProduct = { ...product, unidade: 'KG', precoVenda: '1234.569' };
    expectGet(positionUrl).flush(ok(position));
    click('Novo produto');
    await fixture.whenStable();
    const unit = element.querySelector<HTMLSelectElement>('select#product-unit')!;
    expect(unit.value).toBe('UN');
    setField('#product-code', product.codigo);
    setField('#product-name', product.nome);
    setField('#product-unit', createdProduct.unidade);
    setField('#product-price', '123456');
    expect(element.querySelector<HTMLInputElement>('#product-price')?.value).toBe('1.234,56');
    pasteMoney('#product-price', 'R$ 1.234,569');
    expect(element.querySelector<HTMLInputElement>('#product-price')?.value).toBe('1.234,56');
    setField('#product-minimum', '10,125');
    submitDialog();
    const create = http.expectOne({ method: 'POST', url: productsUrl });
    expect(create.request.body).toEqual({
      codigo: product.codigo,
      nome: product.nome,
      unidade: createdProduct.unidade,
      precoVenda: '1234.56',
      estoqueMinimo: '10.125',
    });
    create.flush(ok(createdProduct), { status: 201, statusText: 'Created' });
    expectGet(productsUrl).flush(ok([createdProduct]));
    expectGet(positionUrl).flush(ok(position));
    fixture.detectChanges();
    expect(element.textContent).toContain('MERC-001 salvo');
    expect(element.querySelector('tbody')?.textContent).toMatch(/R\$\s+1\.234,56(?!\d)/);

    element.querySelector<HTMLButtonElement>('button[aria-label="Editar Camiseta"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(element.querySelector<HTMLInputElement>('#product-price')?.value).toBe('1.234,56');
    setField('#product-name', 'Camiseta básica');
    element.querySelector<HTMLInputElement>('#product-active')!.click();
    submitDialog();
    const update = http.expectOne({ method: 'PATCH', url: `${productsUrl}/${product.id}` });
    expect(update.request.body.ativo).toBe(false);
    expect(update.request.body.nome).toBe('Camiseta básica');
    expect(update.request.body.unidade).toBe(createdProduct.unidade);
    expect(update.request.body.precoVenda).toBe('1234.56');
    http.expectNone({ method: 'POST', url: movementsUrl });
    const updated = { ...createdProduct, nome: 'Camiseta básica', precoVenda: '1234.56', ativo: false };
    update.flush(ok(updated));
    expectGet(productsUrl).flush(ok([updated]));
    expectGet(positionUrl).flush(ok(position));
    fixture.detectChanges();
    expect(element.querySelector('tbody')?.textContent).toContain('Inativo');
  });

  it('keeps zero distinct from a cleared sale price', async () => {
    expectGet(positionUrl).flush(ok(position));
    click('Produtos');
    expectGet(productsUrl).flush(ok([{ ...product, precoVenda: '0.00' }]));
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('button[aria-label="Editar Camiseta"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const price = element.querySelector<HTMLInputElement>('#product-price')!;
    expect(price.value).toBe('0,00');
    setField('#product-price', '0');
    expect(price.value).toBe('0,00');
    setField('#product-price', '');
    expect(price.value).toBe('');
    submitDialog();

    const update = http.expectOne({ method: 'PATCH', url: `${productsUrl}/${product.id}` });
    expect(update.request.body.precoVenda).toBeNull();
    const updated = { ...product, precoVenda: null };
    update.flush(ok(updated));
    expectGet(productsUrl).flush(ok([updated]));
    expectGet(positionUrl).flush(ok(position));
  });

  it('deactivates a product directly from the catalog and keeps the stock quantities', () => {
    expectGet(positionUrl).flush(ok(position));
    click('Produtos');
    expectGet(productsUrl).flush(ok([product]));
    fixture.detectChanges();

    const actions = element.querySelectorAll('tbody button');
    expect(Array.from(actions, (button) => button.textContent?.trim())).toEqual(['Editar', 'Desativar']);
    click('Desativar');
    const patch = http.expectOne({ method: 'PATCH', url: `${productsUrl}/${product.id}` });
    expect(patch.request.body).toEqual({ ativo: false });
    expect(patch.request.headers.get('Authorization')).toBe('Bearer access-token');
    http.expectNone({ method: 'POST', url: movementsUrl });
    const inactive = { ...product, ativo: false };
    patch.flush(ok(inactive));
    expectGet(productsUrl).flush(ok([inactive]));
    expectGet(positionUrl).flush(ok(position));
    fixture.detectChanges();

    expect(element.querySelector('tbody')?.textContent).toContain('Inativo');
    expect(element.querySelector('tbody')?.textContent).toContain('8,000 UN');
    expect(element.querySelector('[aria-label="Desativar Camiseta"]')).toBeNull();
    expect(element.querySelector('[aria-label="Editar Camiseta"]')).toBeTruthy();
  });

  it('keeps a previously saved unit available when editing a product', async () => {
    expectGet(positionUrl).flush(ok(position));
    click('Produtos');
    expectGet(productsUrl).flush(ok([{ ...product, unidade: 'DÚZIA' }]));
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('button[aria-label="Editar Camiseta"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const unit = element.querySelector<HTMLSelectElement>('select#product-unit')!;
    expect(unit.value).toBe('DÚZIA');
    expect(Array.from(unit.options, (option) => option.value)).toContain('L');
  });

  it.each([
    { type: 'COMPRA', fieldId: '#movement-cost', payloadKey: 'custoUnitario' },
    { type: 'VENDA', fieldId: '#movement-price', payloadKey: 'precoUnitario' },
  ])('masks and truncates the unit value entered for $type', async ({ type, fieldId, payloadKey }) => {
    expectGet(positionUrl).flush(ok(position));
    click('Nova movimentação');
    expectGet(productsUrl).flush(ok([product]));
    expectGet(`${base}/contas`).flush(ok([movement.contaContrapartida]));
    fixture.detectChanges();
    await fixture.whenStable();

    setField('#movement-type', type);
    fixture.detectChanges();
    await fixture.whenStable();
    setField('#movement-product', product.id);
    setField('#movement-quantity', '2,125');
    setField('#movement-account', 'caixa');

    const field = element.querySelector<HTMLInputElement>(fieldId)!;
    setField(fieldId, '57');
    field.value += '9';
    field.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true }));
    expect(field.value).toBe('5,79');
    pasteMoney(fieldId, 'R$ 1.234,569');
    expect(field.value).toBe('1.234,56');
    submitDialog();

    const post = http.expectOne({ method: 'POST', url: movementsUrl });
    expect(post.request.body).toMatchObject({ tipo: type, quantidade: '2.125', [payloadKey]: '1234.56' });
    post.flush(ok({ movimentacao: { ...movement, tipo: type }, lancamentos: [] }));
    expectGet(positionUrl).flush(ok(position));
    expectGet(movementsUrl).flush(ok([]));
    expectGet(productsUrl).flush(ok([product]));
  });

  it.each([
    { catalogPrice: '100.00', override: {} },
    { catalogPrice: '100.009', override: { precoUnitario: '100.00' } },
  ])('posts a sale with catalog price $catalogPrice and shows both accounting entries', async ({ catalogPrice, override }) => {
    const catalogProduct = { ...product, precoVenda: catalogPrice };
    expectGet(positionUrl).flush(ok(position));
    click('Nova movimentação');
    const products = expectGet(productsUrl);
    expect(products.request.params.get('ativo')).toBe('true');
    products.flush(ok([catalogProduct]));
    expectGet(`${base}/contas`).flush(ok([movement.contaContrapartida]));
    fixture.detectChanges();
    await fixture.whenStable();

    setField('#movement-type', 'VENDA');
    fixture.detectChanges();
    await fixture.whenStable();
    setField('#movement-date', movement.data);
    setField('#movement-product', product.id);
    setField('#movement-quantity', '2,250');
    setField('#movement-account', 'caixa');
    setField('#movement-document', 'NF 20');
    fixture.detectChanges();
    expect(element.querySelector('[role="dialog"]')?.textContent).toContain(
      'Custo da mercadoria vendida',
    );
    expect(element.querySelector<HTMLInputElement>('#movement-price')?.placeholder).toMatch(
      /R\$\s+100,00$/,
    );
    submitDialog();

    const post = http.expectOne({ method: 'POST', url: movementsUrl });
    expect(post.request.body).toEqual({
      tipo: 'VENDA',
      produtoId: product.id,
      data: movement.data,
      quantidade: '2.250',
      contaContrapartidaId: 'caixa',
      documento: 'NF 20',
      observacao: null,
      ...override,
    });
    const costEntry = { ...journalEntry, id: 'l-2', numero: '000022', historico: 'CMV' };
    post.flush(ok({ movimentacao: movement, lancamentos: [journalEntry, costEntry] }), {
      status: 201,
      statusText: 'Created',
    });
    http.expectNone({ method: 'POST', url: `${base}/lancamentos` });
    expectGet(positionUrl).flush(ok(position));
    expectGet(movementsUrl).flush(ok([movement]));
    expectGet(productsUrl).flush(ok([catalogProduct]));
    fixture.detectChanges();
    expect(element.querySelector('[role="dialog"]')?.textContent).toContain('Lançamento 000021');
    expect(element.querySelector('[role="dialog"]')?.textContent).toContain('Lançamento 000022');

    click('Fechar');
    click('Contabilização');
    expectGet(`${base}/lancamentos/l-1`).flush(ok(journalEntry));
    expectGet(`${base}/lancamentos/l-2`).flush(ok(costEntry));
    fixture.detectChanges();
    expect(element.querySelector('[role="dialog"]')?.textContent).toContain('Lançamento 000022');
  });

  it('keeps reversal errors visible and reloads the history after a confirmed reversal', async () => {
    expectGet(positionUrl).flush(ok(position));
    click('Movimentações');
    expectGet(movementsUrl).flush(ok([movement]));
    expectGet(productsUrl).flush(ok([product]));
    fixture.detectChanges();
    click('Estornar');
    await fixture.whenStable();
    setField('#stock-reversal-reason', 'Duplicidade');
    submitDialog();

    const reverseUrl = `${movementsUrl}/${movement.id}/estornar`;
    const rejected = http.expectOne({ method: 'POST', url: reverseUrl });
    expect(rejected.request.body).toEqual({ motivo: 'Duplicidade' });
    rejected.flush(
      {
        success: false,
        data: null,
        error: {
          code: 'ESTORNO_APENAS_ULTIMA_MOVIMENTACAO',
          message: 'Só é possível estornar a última movimentação ativa do produto.',
        },
      },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();
    expect(element.querySelector('[role="dialog"] [role="alert"]')?.textContent).toContain(
      'última movimentação ativa',
    );

    submitDialog();
    http.expectOne({ method: 'POST', url: reverseUrl }).flush(
      ok({
        movimentacao: { ...movement, estornada: true },
        lancamentosEstorno: [
          { ...journalEntry, id: 'estorno', numero: '000023', origem: 'ESTORNO' },
        ],
      }),
    );
    expectGet(movementsUrl).flush(ok([]));
    expectGet(positionUrl).flush(ok(position));
    fixture.detectChanges();
    expect(element.querySelector('[role="dialog"]')?.textContent).toContain('Lançamento 000023');
  });

  function expectGet(url: string) {
    return http.expectOne((request) => request.method === 'GET' && request.url === url);
  }

  function click(label: string): void {
    const button = Array.from(element.querySelectorAll('button')).find(
      (item) => item.textContent?.trim() === label,
    );
    button!.click();
    fixture.detectChanges();
  }

  function setField(selector: string, value: string): void {
    const field = element.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
    field.value = value;
    field.dispatchEvent(
      new Event(field instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }),
    );
  }

  function pasteMoney(selector: string, value: string): void {
    const field = element.querySelector<HTMLInputElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new InputEvent('input', { inputType: 'insertFromPaste', bubbles: true }));
  }

  function submitDialog(): void {
    element.querySelector<HTMLFormElement>('[role="dialog"] form')!.requestSubmit();
  }
});

function ok<T>(data: T) {
  return { success: true, data };
}

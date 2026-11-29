#!/usr/bin/env node
/**
 * Popula uma empresa do Billy com dados de demonstração para o dashboard.
 *
 * Uso:
 *   node scripts/seed-demo.mjs
 *
 * O script pergunta se você quer criar uma conta nova ou usar uma existente,
 * pede e-mail e senha no terminal (a senha não aparece na tela) e então:
 *   1. garante que a empresa tem plano de contas (importa o padrão se estiver vazio);
 *   2. grava um balancete inicial equilibrado;
 *   3. cria lançamentos mensais de receitas e despesas desde o início do exercício até hoje.
 *
 * Variável opcional: BILLY_API_URL (padrão: a mesma API usada pelo front).
 */
import { createInterface } from 'node:readline';
import { stdin, stdout, exit } from 'node:process';

const API_URL = (process.env.BILLY_API_URL ?? 'https://billy-api-4ykt.onrender.com/api/v1').replace(/\/$/, '');

// ---------------------------------------------------------------------------
// Terminal

const rl = createInterface({ input: stdin, output: stdout, terminal: Boolean(stdin.isTTY) });
let muted = false;
const writeOriginal = rl._writeToOutput.bind(rl);
rl._writeToOutput = (text) => {
  if (!muted || text.includes('\n') || text.includes('\r')) writeOriginal(muted ? '\n' : text);
};

// Fila de linhas: funciona tanto digitando no terminal quanto com a entrada redirecionada.
const lines = [];
const waiting = [];
rl.on('line', (line) => (waiting.length ? waiting.shift()(line) : lines.push(line)));
rl.on('close', () => waiting.splice(0).forEach((resolve) => resolve('')));

function ask(question, { hidden = false } = {}) {
  stdout.write(question);
  muted = hidden;
  return new Promise((resolve) => {
    const finish = (answer) => {
      muted = false;
      resolve(answer.trim());
    };
    lines.length ? finish(lines.shift()) : waiting.push(finish);
  });
}

async function confirm(question) {
  const answer = (await ask(`${question} (s/N) `)).toLowerCase();
  return answer === 's' || answer === 'sim';
}

const log = (message) => console.log(message);
const step = (message) => console.log(`\n▸ ${message}`);

// ---------------------------------------------------------------------------
// API

let accessToken = '';

async function api(method, path, body) {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    const error = payload?.error;
    const detail = error?.details?.map((d) => d.mensagem).join('; ');
    throw new Error(`${method} ${path} → ${response.status} ${error?.message ?? ''}${detail ? ` (${detail})` : ''}`);
  }
  return payload;
}

async function listAll(path) {
  const items = [];
  for (let page = 1; ; page++) {
    const separator = path.includes('?') ? '&' : '?';
    const payload = await api('GET', `${path}${separator}page=${page}&pageSize=100`);
    items.push(...payload.data);
    const totalPages = payload.meta?.pagination?.totalPages ?? 1;
    if (page >= totalPages) return items;
  }
}

// ---------------------------------------------------------------------------
// Escolha das contas pelo tipo, subtipo, grupo da DRE e nome

const normalize = (text) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function finder(accounts) {
  const active = accounts.filter((account) => account.ativa !== false);

  return function find({ tipo, subtipo, grupoDre, natureza, nome, exclude = [] }) {
    const candidates = active.filter(
      (account) =>
        (!tipo || account.tipo === tipo) &&
        (!subtipo || account.subtipo === subtipo) &&
        (!grupoDre || account.grupoDre === grupoDre) &&
        (!natureza || account.natureza === natureza) &&
        !account.funcaoSistema &&
        !exclude.some((pattern) => pattern.test(normalize(account.nome))),
    );
    if (!nome) return candidates[0] ?? null;
    return candidates.find((account) => nome.test(normalize(account.nome))) ?? null;
  };
}

function pickAccounts(accounts) {
  const find = finder(accounts);
  const revenueGroup = { tipo: 'RECEITA', grupoDre: 'RECEITA_BRUTA' };
  const expenseGroup = { tipo: 'DESPESA', grupoDre: 'DESPESAS_OPERACIONAIS' };
  const anyExpense = find(expenseGroup) ?? find({ tipo: 'DESPESA' });
  // Despesa genérica para quando não houver conta específica (evita jogar tudo em "Salários").
  const otherExpense =
    find({ ...expenseGroup, nome: /administrativ|gerais|diversas|outras/ }) ??
    find({ ...expenseGroup, exclude: [/salario|ordenado|folha|pessoal|encargo/] }) ??
    anyExpense;

  const picked = {
    caixa: find({ tipo: 'ATIVO', subtipo: 'CIRCULANTE', nome: /caixa/ }),
    banco: find({ tipo: 'ATIVO', subtipo: 'CIRCULANTE', nome: /banco/ }),
    clientes: find({ tipo: 'ATIVO', subtipo: 'CIRCULANTE', nome: /cliente|duplicatas a receber|contas a receber/ }),
    estoque: find({ tipo: 'ATIVO', subtipo: 'CIRCULANTE', nome: /estoque|mercadoria/ }),
    imobilizado:
      find({ tipo: 'ATIVO', subtipo: 'IMOBILIZADO', natureza: 'DEVEDORA', nome: /maquina|equipamento|veiculo|movei/ }) ??
      find({ tipo: 'ATIVO', subtipo: 'IMOBILIZADO', natureza: 'DEVEDORA' }),
    fornecedores: find({ tipo: 'PASSIVO', subtipo: 'CIRCULANTE', nome: /fornecedor/ }),
    impostosRecolher: find({ tipo: 'PASSIVO', subtipo: 'CIRCULANTE', nome: /imposto|tributo/ }),
    emprestimos:
      find({ tipo: 'PASSIVO', subtipo: 'NAO_CIRCULANTE', nome: /emprestimo|financiamento/ }) ??
      find({ tipo: 'PASSIVO', subtipo: 'NAO_CIRCULANTE' }),
    capital:
      find({ tipo: 'PATRIMONIO_LIQUIDO', natureza: 'CREDORA', nome: /capital/ }) ??
      find({ tipo: 'PATRIMONIO_LIQUIDO', natureza: 'CREDORA' }),
    receitaServicos: find({ ...revenueGroup, nome: /servico/ }) ?? find(revenueGroup) ?? find({ tipo: 'RECEITA' }),
    receitaVendas: find({ ...revenueGroup, nome: /venda|mercadoria/ }),
    deducoes: find({ tipo: 'RECEITA', grupoDre: 'DEDUCOES_RECEITA' }) ?? find({ tipo: 'DESPESA', grupoDre: 'DEDUCOES_RECEITA' }),
    custos: find({ grupoDre: 'CUSTOS' }),
    salarios: find({ ...expenseGroup, nome: /salario|ordenado|folha|pessoal/ }) ?? anyExpense,
    aluguel: find({ ...expenseGroup, nome: /aluguel/ }) ?? otherExpense,
    utilidades: find({ ...expenseGroup, nome: /energia|luz|agua|telefone|internet|utilidade/ }) ?? otherExpense,
    marketing: find({ ...expenseGroup, nome: /marketing|propaganda|publicidade/ }) ?? otherExpense,
    material: find({ ...expenseGroup, nome: /material|consumo|escritorio/ }) ?? otherExpense,
    despesaFinanceira: find({ tipo: 'DESPESA', grupoDre: 'DESPESAS_FINANCEIRAS' }),
  };

  picked.banco ??= picked.caixa;
  picked.caixa ??= picked.banco;

  const required = ['banco', 'capital', 'receitaServicos', 'salarios'];
  const missing = required.filter((key) => !picked[key]);
  if (missing.length) {
    throw new Error(`O plano de contas não tem contas para: ${missing.join(', ')}.`);
  }
  return picked;
}

// ---------------------------------------------------------------------------
// Dados de demonstração

const money = (value) => (Math.round(value * 100) / 100).toFixed(2);
const brl = (value) => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function iso(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Sazonalidade simples: dezembro e meio de ano mais fortes, começo de ano mais fraco. */
const SEASON = [0.78, 0.84, 0.95, 1.0, 1.06, 1.12, 1.18, 1.1, 1.02, 1.08, 1.2, 1.35];
/** Pequena variação determinística por mês, para os números não ficarem idênticos. */
const jitter = (month, salt) => 1 + (((month * 37 + salt * 11) % 13) - 6) / 100;

function openingBalance(acc) {
  const debit = [
    [acc.caixa, 4500],
    [acc.banco === acc.caixa ? null : acc.banco, 38000],
    [acc.clientes, 9500],
    [acc.estoque, 12000],
    [acc.imobilizado, 42000],
  ].filter(([account]) => account);

  const credit = [
    [acc.fornecedores, 7200],
    [acc.emprestimos, 25000],
  ].filter(([account]) => account);

  const totalDebit = debit.reduce((sum, [, value]) => sum + value, 0);
  const totalCredit = credit.reduce((sum, [, value]) => sum + value, 0);
  credit.push([acc.capital, totalDebit - totalCredit]);

  return [
    ...debit.map(([account, value]) => ({ contaId: account.id, valor: money(value), lado: 'DEVEDOR' })),
    ...credit.map(([account, value]) => ({ contaId: account.id, valor: money(value), lado: 'CREDOR' })),
  ];
}

function entry(data, historico, partidas) {
  return {
    data,
    historico,
    documento: null,
    partidas: partidas
      .filter(([, , value]) => value > 0)
      .map(([account, tipo, value]) => ({ contaId: account.id, tipo, valor: money(value) })),
  };
}

function monthlyTransactions(acc, fiscalYear, today, opening) {
  const transactions = [];
  const start = new Date(`${fiscalYear.dataInicio}T00:00:00`);
  const end = new Date(`${fiscalYear.dataFim}T00:00:00`);
  const last = today < end ? today : end;
  const openingValue = (account) =>
    Number(opening.find((item) => account && item.contaId === account.id)?.valor ?? 0);

  // No primeiro mês, recebe dos clientes e paga os fornecedores do balancete inicial.
  let pendingReceivable = openingValue(acc.clientes);
  let pendingTaxes = 0;
  let pendingSuppliers = openingValue(acc.fornecedores);

  for (let cursor = new Date(start.getFullYear(), start.getMonth(), 1); cursor <= last; cursor.setMonth(cursor.getMonth() + 1)) {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();
    const day = (d) => {
      const date = new Date(year, month, Math.min(d, lastDay));
      return date >= start && date <= last ? iso(date) : null;
    };
    const season = SEASON[month];
    const add = (d, historico, partidas) => {
      const date = day(d);
      if (date) transactions.push(entry(date, historico, partidas));
    };
    const monthName = cursor.toLocaleString('pt-BR', { month: 'long' });

    // Recebimentos e pagamentos de valores do mês anterior
    if (pendingReceivable && acc.clientes) {
      add(10, 'Recebimento de clientes - vendas a prazo do mês anterior', [
        [acc.banco, 'DEBITO', pendingReceivable],
        [acc.clientes, 'CREDITO', pendingReceivable],
      ]);
    }
    if (pendingTaxes && acc.impostosRecolher) {
      add(20, 'Pagamento de impostos sobre o faturamento', [
        [acc.impostosRecolher, 'DEBITO', pendingTaxes],
        [acc.banco, 'CREDITO', pendingTaxes],
      ]);
    }
    if (pendingSuppliers && acc.fornecedores) {
      add(22, 'Pagamento a fornecedores', [
        [acc.fornecedores, 'DEBITO', pendingSuppliers],
        [acc.banco, 'CREDITO', pendingSuppliers],
      ]);
    }
    pendingReceivable = pendingTaxes = pendingSuppliers = 0;

    // Receitas
    const cashSales = 21000 * season * jitter(month, 1);
    const creditSales = acc.clientes ? 8500 * season * jitter(month, 2) : 0;
    add(5, `Receita de serviços à vista - ${monthName}`, [
      [acc.banco, 'DEBITO', cashSales],
      [acc.receitaServicos, 'CREDITO', cashSales],
    ]);
    if (creditSales && day(15)) {
      add(15, `Receita a prazo - ${monthName}`, [
        [acc.clientes, 'DEBITO', creditSales],
        [acc.receitaVendas ?? acc.receitaServicos, 'CREDITO', creditSales],
      ]);
      pendingReceivable = creditSales;
    }

    const revenue = cashSales + (day(15) ? creditSales : 0);

    if (acc.deducoes && acc.impostosRecolher && day(28)) {
      const taxes = revenue * 0.06;
      add(28, 'Impostos sobre o faturamento (Simples Nacional)', [
        [acc.deducoes, 'DEBITO', taxes],
        [acc.impostosRecolher, 'CREDITO', taxes],
      ]);
      pendingTaxes = taxes;
    }

    if (acc.custos && day(12)) {
      const cost = revenue * 0.22 * jitter(month, 3);
      add(12, 'Custo dos serviços prestados', [
        [acc.custos, 'DEBITO', cost],
        [acc.banco, 'CREDITO', cost],
      ]);
    }

    // Despesas operacionais
    add(30, `Folha de pagamento - ${monthName}`, [
      [acc.salarios, 'DEBITO', month === 11 ? 19800 : 9900],
      [acc.banco, 'CREDITO', month === 11 ? 19800 : 9900],
    ]);
    add(8, 'Aluguel do escritório', [
      [acc.aluguel, 'DEBITO', 3200],
      [acc.banco, 'CREDITO', 3200],
    ]);
    const utilities = 780 * jitter(month, 4) * (month >= 10 || month <= 1 ? 1.25 : 1);
    add(14, 'Energia, água e internet', [
      [acc.utilidades, 'DEBITO', utilities],
      [acc.banco, 'CREDITO', utilities],
    ]);
    const marketing = 1600 * season * jitter(month, 5);
    add(18, 'Campanha de marketing digital', [
      [acc.marketing, 'DEBITO', marketing],
      [acc.banco, 'CREDITO', marketing],
    ]);
    if (day(9)) {
      const material = 650 * jitter(month, 6);
      add(9, 'Compra de material de escritório', [
        [acc.material, 'DEBITO', material],
        [acc.fornecedores ?? acc.banco, 'CREDITO', material],
      ]);
      if (acc.fornecedores) pendingSuppliers = material;
    }
    if (acc.despesaFinanceira && acc.emprestimos) {
      add(25, 'Juros do empréstimo bancário', [
        [acc.despesaFinanceira, 'DEBITO', 310],
        [acc.banco, 'CREDITO', 310],
      ]);
    }
  }

  return transactions;
}

// ---------------------------------------------------------------------------
// Execução

async function authenticate() {
  log(`API: ${API_URL}`);
  const createNew = await confirm('Criar uma conta nova de demonstração? (N = usar uma conta existente)');

  if (createNew) {
    const nome = (await ask('Seu nome: ')) || 'Usuário Demo';
    const nomeEmpresa = (await ask('Nome da empresa [Billy Demo Ltda]: ')) || 'Billy Demo Ltda';
    const email = await ask('E-mail: ');
    const senha = await ask('Senha (mín. 8 caracteres, não aparece na tela): ', { hidden: true });
    step('Criando conta e empresa (com o plano de contas padrão)...');
    const { data } = await api('POST', '/auth/cadastro', { nome, email, senha, nomeEmpresa, usarPlanoPadrao: true });
    accessToken = data.accessToken;
    log(`  Conta criada para ${data.empresa.nome}.`);
    return;
  }

  const email = await ask('E-mail: ');
  const senha = await ask('Senha (não aparece na tela): ', { hidden: true });
  step('Entrando...');
  const { data } = await api('POST', '/auth/login', { email, senha });
  accessToken = data.accessToken ?? data.tokens?.accessToken;
  if (!accessToken) throw new Error('A resposta do login não trouxe o token de acesso.');
}

async function main() {
  await authenticate();

  step('Carregando plano de contas...');
  let accounts = await listAll('/contas?formato=lista');
  if (!accounts.length) {
    log('  Plano de contas vazio: importando o plano padrão...');
    await api('POST', '/contas/importar-padrao');
    accounts = await listAll('/contas?formato=lista');
  }
  const acc = pickAccounts(accounts);
  log('  Contas escolhidas:');
  for (const [key, account] of Object.entries(acc)) {
    log(`    ${key.padEnd(18)} ${account ? `${account.codigo} - ${account.nome}` : '(não encontrada, ignorada)'}`);
  }

  step('Verificando exercício aberto...');
  const today = new Date();
  const todayIso = iso(today);
  const fiscalYears = await listAll('/exercicios');
  const fiscalYear =
    fiscalYears.find((fy) => fy.status === 'ABERTO' && fy.dataInicio <= todayIso && todayIso <= fy.dataFim) ??
    fiscalYears.find((fy) => fy.status === 'ABERTO');
  if (!fiscalYear) throw new Error('A empresa não tem exercício aberto.');
  log(`  ${fiscalYear.nome} (${fiscalYear.dataInicio} a ${fiscalYear.dataFim})`);

  const existing = await api('GET', `/lancamentos?page=1&pageSize=1&dataInicio=${fiscalYear.dataInicio}&dataFim=${fiscalYear.dataFim}`);
  const existingCount = existing.meta?.pagination?.totalItems ?? existing.data.length;
  if (existingCount > 0) {
    log(`  Atenção: o exercício já tem ${existingCount} lançamento(s). Os de demonstração serão somados a eles.`);
    if (!(await confirm('Continuar mesmo assim?'))) return;
  }

  step('Gravando balancete inicial...');
  const opening = openingBalance(acc);
  const saved = await api('PUT', '/saldos-iniciais', { contas: opening });
  log(`  Débitos ${brl(saved.data.totais.devedor)} · Créditos ${brl(saved.data.totais.credor)}`);

  const transactions = monthlyTransactions(acc, fiscalYear, today, opening);
  step(`Criando ${transactions.length} lançamentos...`);
  let done = 0;
  for (const transaction of transactions) {
    await api('POST', '/lancamentos', transaction);
    done++;
    stdout.write(`\r  ${done}/${transactions.length}`);
  }
  stdout.write('\n');

  step('Pronto! Abra o dashboard do Billy para ver os dados.');
}

main()
  .catch((error) => {
    console.error(`\n✖ ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => {
    rl.close();
    exit();
  });

#!/usr/bin/env node
/**
 * Cadastra alguns bens de demonstração e lança a depreciação mensal, para ver
 * as telas de Ativos e Depreciação com dados.
 *
 * Uso:
 *   npm run seed:assets
 *
 * Pede e-mail e senha no terminal (a senha não aparece) e então:
 *   1. confere se o plano de contas tem as contas que a API exige para depreciar;
 *   2. cadastra 4 bens comprados no início do exercício (3 depreciam, 1 não);
 *   3. lança a depreciação mês a mês até o mês passado;
 *   4. vende um dos bens no meio do caminho, para aparecer um bem baixado.
 *
 * Bens com código que já existe são reaproveitados, e meses já lançados são pulados,
 * então dá para rodar de novo sem duplicar.
 *
 * Variável opcional: BILLY_API_URL (padrão: a mesma API usada pelo front).
 */
import { createInterface } from 'node:readline';
import { stdin, stdout, exit } from 'node:process';

const API_URL = (process.env.BILLY_API_URL ?? 'https://billy-api-4ykt.onrender.com/api/v1').replace(/\/$/, '');

// ---------------------------------------------------------------------------
// Terminal (fila de linhas: funciona digitando ou com entrada redirecionada)

const rl = createInterface({ input: stdin, output: stdout, terminal: Boolean(stdin.isTTY) });
let muted = false;
const writeOriginal = rl._writeToOutput.bind(rl);
rl._writeToOutput = (text) => {
  if (!muted || text.includes('\n') || text.includes('\r')) writeOriginal(muted ? '\n' : text);
};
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
    const failure = new Error(`${method} ${path} → ${response.status} ${error?.message ?? ''}${detail ? ` (${detail})` : ''}`);
    failure.code = error?.code;
    throw failure;
  }
  return payload;
}

async function listAll(path) {
  const items = [];
  for (let page = 1; ; page++) {
    const separator = path.includes('?') ? '&' : '?';
    const payload = await api('GET', `${path}${separator}page=${page}&pageSize=100`);
    items.push(...payload.data);
    if (page >= (payload.meta?.pagination?.totalPages ?? 1)) return items;
  }
}

// ---------------------------------------------------------------------------
// Datas e contas

const pad = (n) => String(n).padStart(2, '0');
const iso = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const period = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
const normalize = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const brl = (value) => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function findAccount(accounts, test) {
  return accounts.find((account) => account.ativa !== false && test(account)) ?? null;
}

function pickAccounts(accounts) {
  const fixed = (pattern) =>
    findAccount(accounts, (a) => a.tipo === 'ATIVO' && a.subtipo === 'IMOBILIZADO' && a.natureza === 'DEVEDORA' && !a.funcaoSistema && pattern.test(normalize(a.nome)));
  const anyFixed = fixed(/./);
  const byFunction = (fn) => findAccount(accounts, (a) => a.funcaoSistema === fn);

  return {
    computadores: fixed(/computador|informatica|periferico/) ?? anyFixed,
    veiculos: fixed(/veiculo/) ?? anyFixed,
    maquinas: fixed(/maquina|equipamento/) ?? anyFixed,
    moveis: fixed(/movei|utensilio/) ?? anyFixed,
    terrenos: fixed(/terreno|imove|edifica/),
    banco:
      findAccount(accounts, (a) => a.tipo === 'ATIVO' && a.subtipo === 'CIRCULANTE' && !a.funcaoSistema && /banco/.test(normalize(a.nome))) ??
      findAccount(accounts, (a) => a.tipo === 'ATIVO' && a.subtipo === 'CIRCULANTE' && !a.funcaoSistema && /caixa/.test(normalize(a.nome))),
    depreciacaoAcumulada: byFunction('DEPRECIACAO_ACUMULADA'),
    despesaDepreciacao: byFunction('DESPESA_DEPRECIACAO'),
    ganhoBaixa: byFunction('GANHO_BAIXA_ATIVOS'),
    perdaBaixa: byFunction('PERDA_BAIXA_ATIVOS'),
  };
}

// ---------------------------------------------------------------------------
// Execução

async function main() {
  log(`API: ${API_URL}`);
  const email = await ask('E-mail: ');
  const senha = await ask('Senha (não aparece na tela): ', { hidden: true });
  step('Entrando...');
  const { data: session } = await api('POST', '/auth/login', { email, senha });
  accessToken = session.accessToken;

  step('Conferindo o plano de contas...');
  const accounts = await listAll('/contas?formato=lista');
  const acc = pickAccounts(accounts);
  const missing = [];
  if (!acc.computadores) missing.push('uma conta de Ativo Imobilizado (ex.: Máquinas e Equipamentos)');
  if (!acc.banco) missing.push('uma conta de Bancos ou Caixa');
  if (!acc.depreciacaoAcumulada) missing.push('uma conta com a função "Depreciação Acumulada"');
  if (!acc.despesaDepreciacao) missing.push('uma conta com a função "Despesa com Depreciação"');
  if (missing.length) {
    throw new Error(`O plano de contas precisa de: ${missing.join('; ')}. Importe o plano padrão ou cadastre essas contas e rode de novo.`);
  }
  for (const [key, account] of Object.entries(acc)) {
    log(`  ${key.padEnd(22)} ${account ? `${account.codigo} - ${account.nome}` : '(não encontrada)'}`);
  }

  step('Escolhendo o exercício...');
  const today = new Date();
  const todayIso = iso(today);
  const fiscalYears = await listAll('/exercicios');
  const fy = fiscalYears.find((f) => f.status === 'ABERTO' && f.dataInicio <= todayIso && todayIso <= f.dataFim);
  if (!fy) throw new Error('Não há exercício aberto que inclua a data de hoje.');
  log(`  ${fy.nome} (${fy.dataInicio} a ${fy.dataFim})`);

  // Compras nos primeiros meses do exercício
  const start = new Date(`${fy.dataInicio}T00:00:00`);
  const inMonth = (offset, day) => iso(new Date(start.getFullYear(), start.getMonth() + offset, day));
  const lastClosed = new Date(today.getFullYear(), today.getMonth() - 1, 1); // mês passado
  if (lastClosed < start) throw new Error('O exercício começou neste mês: ainda não há mês fechado para depreciar.');

  const plan = [
    { codigo: 'DEMO-INF-01', nome: 'Notebook Dell Latitude 5440', conta: acc.computadores, data: inMonth(0, 10), valor: '7200.00', residual: '900.00', vida: 36 },
    { codigo: 'DEMO-VEI-01', nome: 'Fiat Fiorino Furgão 2025', conta: acc.veiculos, data: inMonth(0, 20), valor: '98000.00', residual: '38000.00', vida: 60 },
    { codigo: 'DEMO-MAQ-01', nome: 'Impressora 3D industrial', conta: acc.maquinas, data: inMonth(1, 5), valor: '18500.00', residual: '1500.00', vida: 48 },
    { codigo: 'DEMO-MOV-01', nome: 'Mesas e cadeiras do escritório', conta: acc.moveis, data: inMonth(1, 12), valor: '9600.00', residual: '600.00', vida: 120, venda: true },
    acc.terrenos
      ? { codigo: 'DEMO-TER-01', nome: 'Terreno do galpão', conta: acc.terrenos, data: inMonth(0, 3), valor: '150000.00', residual: '0', vida: null }
      : null,
  ].filter(Boolean).filter((item) => item.data <= todayIso);

  step('Cadastrando os bens...');
  const existing = await listAll('/ativos');
  const assets = {};
  for (const item of plan) {
    const found = existing.find((a) => a.codigo === item.codigo);
    if (found) {
      log(`  ${item.codigo} já existe, mantido.`);
      assets[item.codigo] = found;
      continue;
    }
    const { data } = await api('POST', '/ativos', {
      codigo: item.codigo,
      nome: item.nome,
      contaAtivoId: item.conta.id,
      dataAquisicao: item.data,
      valorAquisicao: item.valor,
      valorResidual: item.residual,
      vidaUtilMeses: item.vida,
      contabilizarAquisicao: true,
      contaContrapartidaId: acc.banco.id,
    });
    assets[item.codigo] = data.ativo;
    log(`  ${item.codigo} ${item.nome}: ${brl(item.valor)}`);
  }

  // Venda dos móveis 3 meses antes do mês passado (se houver tempo e conta de ganho/perda)
  const saleItem = plan.find((item) => item.venda);
  const saleMonth = new Date(lastClosed.getFullYear(), lastClosed.getMonth() - 2, 1);
  const canSell = saleItem && acc.ganhoBaixa && acc.perdaBaixa && saleMonth > new Date(`${saleItem.data}T00:00:00`) &&
    assets[saleItem.codigo]?.status !== 'BAIXADO';

  step('Lançando a depreciação mês a mês...');
  const done = new Set((await listAll('/depreciacao/competencias')).map((p) => p.competencia));
  let sold = false;
  for (let cursor = new Date(start.getFullYear(), start.getMonth(), 1); cursor <= lastClosed; cursor.setMonth(cursor.getMonth() + 1)) {
    const competencia = period(cursor);

    if (canSell && !sold && competencia === period(saleMonth)) {
      const saleDate = iso(new Date(cursor.getFullYear(), cursor.getMonth(), 15));
      await api('POST', `/ativos/${assets[saleItem.codigo].id}/baixa`, {
        dataBaixa: saleDate,
        valorBaixa: '8200.00',
        contaContrapartidaId: acc.banco.id,
      });
      sold = true;
      log(`  ${saleItem.codigo} vendido em ${saleDate} por ${brl('8200.00')}.`);
    }

    if (done.has(competencia)) {
      log(`  ${competencia} já estava lançado.`);
      continue;
    }
    try {
      const { data } = await api('POST', '/depreciacao/processar', { competencia });
      log(`  ${competencia}: ${brl(data.totalDepreciacao)} em ${data.quantidadeAtivos} bem(ns).`);
    } catch (error) {
      if (error.code === 'NENHUM_ATIVO_DEPRECIAVEL') {
        log(`  ${competencia}: nada a depreciar.`);
        continue;
      }
      throw error;
    }
  }
  if (saleItem && !canSell && !sold) log('  (Venda de demonstração pulada: faltam contas de ganho/perda na baixa ou meses suficientes.)');

  step('Pronto! Abra "Ativos" no menu do Billy para ver os bens e a depreciação.');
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

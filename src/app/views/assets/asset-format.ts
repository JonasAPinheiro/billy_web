import { money as formatMoney } from '../../core/accounting/transaction-format';
import { Account } from '../../core/models/account';
import { FixedAsset } from '../../core/models/fixed-asset';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTH_NAMES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

/** "1234.50" → "R$ 1.234,50" (precisão exata, sem passar por float). */
export function money(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return formatMoney(value);
}

/** "2026-03-15" → "15/03/2026". */
export function date(value: string | null | undefined): string {
  if (!value) return '—';
  const [year, month, day] = value.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

/** "2026-03" → "mar/2026". */
export function shortPeriod(period: string): string {
  const [year, month] = period.split('-').map(Number);
  return `${MONTHS[month - 1]}/${year}`;
}

/** "2026-03" → "março de 2026". */
export function longPeriod(period: string): string {
  const [year, month] = period.split('-').map(Number);
  return `${MONTH_NAMES[month - 1]} de ${year}`;
}

/** Meses em texto: 60 → "5 anos", 18 → "1 ano e 6 meses". */
export function lifespan(months: number | null): string {
  if (!months) return 'Não deprecia';
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const yearText = years ? `${years} ${years === 1 ? 'ano' : 'anos'}` : '';
  const monthText = rest ? `${rest} ${rest === 1 ? 'mês' : 'meses'}` : '';
  return [yearText, monthText].filter(Boolean).join(' e ');
}

/** Fração do valor depreciável que já foi depreciada (0 a 1), ou null se o bem não deprecia. */
export function lifeUsed(asset: Pick<FixedAsset, 'valorAquisicao' | 'valorResidual' | 'depreciacaoAcumulada' | 'vidaUtilMeses'>): number | null {
  if (!asset.vidaUtilMeses) return null;
  const depreciable = Number(asset.valorAquisicao) - Number(asset.valorResidual);
  if (depreciable <= 0) return null;
  return Math.min(1, Math.max(0, Number(asset.depreciacaoAcumulada) / depreciable));
}

export function percent(fraction: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 }).format(fraction);
}

/** Contas aceitas como conta do bem: Ativo com natureza devedora; para depreciar, Imobilizado ou Intangível. */
export function assetAccounts(accounts: Account[], depreciates: boolean): Account[] {
  return accounts.filter(
    (account) =>
      account.ativa &&
      account.tipo === 'ATIVO' &&
      account.natureza === 'DEVEDORA' &&
      (!depreciates || account.subtipo === 'IMOBILIZADO' || account.subtipo === 'INTANGIVEL'),
  );
}

/** Contas de contrapartida: quem paga ou recebe (bancos, caixa, fornecedores…). Exclui contas de sistema. */
export function counterpartAccounts(accounts: Account[], excludeId?: string): Account[] {
  return accounts.filter((account) => account.ativa && !account.funcaoSistema && account.id !== excludeId);
}

const moneyInputFormat = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Centavos → texto do campo ("123456" → "1.234,56"); vazio quando zero, para mostrar o placeholder. */
function centsToInput(cents: number): string {
  return cents ? moneyInputFormat.format(cents / 100) : '';
}

/**
 * Máscara de dinheiro estilo caixa registradora: só dígitos, preenchendo da direita
 * (digitar 12345 resulta em "123,45"). Atualiza o campo e devolve o texto formatado.
 */
export function maskMoneyInput(event: Event): string {
  const input = event.target as HTMLInputElement;
  const digits = input.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 15);
  const formatted = centsToInput(Number(digits || '0'));
  input.value = formatted;
  return formatted;
}

/** Valor da API ("1234.5") → texto do campo com máscara ("1.234,50"). */
export function moneyToInput(value: string): string {
  return centsToInput(Math.round(Number(value) * 100));
}

export function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

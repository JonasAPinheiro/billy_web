import { AccountingTransaction, BookPeriod, LedgerBalance } from '../models/accounting-transaction';
import { parseMoneyInput, splitMoneyDecimal } from './money-input';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function todayIso(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function currentBookPeriod(): BookPeriod {
  const year = todayIso().slice(0, 4);
  return { dataInicio: `${year}-01-01`, dataFim: `${year}-12-31`, incluirEncerramento: false };
}

export function bookDate(iso: string): string {
  return iso.split('-').reverse().join('/');
}

export function money(valor: string): string {
  const [integer, fraction] = splitMoneyDecimal(valor);
  const whole = integer === '-0' ? -0 : BigInt(integer);
  return currency
    .formatToParts(whole)
    .map((part) => (part.type === 'fraction' ? fraction : part.value))
    .join('');
}

export function balanceText(balance: LedgerBalance): string {
  const suffix = balance.lado === 'DEVEDOR' ? ' D' : balance.lado === 'CREDOR' ? ' C' : '';
  return `${money(balance.valor)}${suffix}`;
}

export function debitTotal(transaction: AccountingTransaction): string {
  const cents = transaction.partidas
    .filter(({ tipo }) => tipo === 'DEBITO')
    .reduce((total, { valor }) => total + (parseEntryAmount(valor)?.cents ?? 0n), 0n);
  return money(`${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`);
}

export function transactionRestriction(transaction: AccountingTransaction): string {
  if (transaction.estornado) {
    return 'Este lançamento já foi estornado.';
  }
  if (transaction.origem === 'MANUAL') {
    return '';
  }
  if (transaction.origem === 'ESTORNO') {
    return 'Lançamentos de estorno não podem ser alterados.';
  }
  return 'Este lançamento é gerenciado pelo módulo de origem.';
}

export function parseEntryAmount(input: string): { decimal: string; cents: bigint } | null {
  const decimal = parseMoneyInput(input);
  if (!decimal) return null;
  const cents = BigInt(decimal.replace('.', ''));
  return cents > 0n ? { decimal, cents } : null;
}

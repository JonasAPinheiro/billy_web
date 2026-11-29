import { AccountingTransaction, BookPeriod, LedgerBalance } from '../models/accounting-transaction';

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
  const [integer, fraction = ''] = valor.split('.');
  const whole = integer === '-0' ? -0 : BigInt(integer);
  return currency
    .formatToParts(whole)
    .map((part) => (part.type === 'fraction' ? fraction.padEnd(2, '0') : part.value))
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
  const value = input.trim();
  const brazilian = /^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d{1,2})?$/.test(value);
  const normalized = (brazilian ? value.replaceAll('.', '') : value).replace(',', '.');
  if (!/^\d{1,13}(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }

  const [integer, fraction = ''] = normalized.split('.');
  const centDigits = fraction.padEnd(2, '0');
  const cents = BigInt(integer) * 100n + BigInt(centDigits);
  return cents > 0n ? { decimal: `${BigInt(integer)}.${centDigits}`, cents } : null;
}

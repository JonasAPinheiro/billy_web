const moneyInputFormat = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function centsToInput(cents: number, showZero: boolean): string {
  return cents || (showZero && cents === 0) ? moneyInputFormat.format(cents / 100) : '';
}

/** Formata os dígitos como centavos, de modo que 123456 apareça como 1.234,56. */
export function maskMoneyInput(event: Event, showZero = false): string {
  const input = event.target as HTMLInputElement;
  const digits = input.value.replace(/\D/g, '');
  const cents = Number(digits.replace(/^0+/, '').slice(0, 15));
  const formatted = centsToInput(cents, showZero && digits.length > 0);
  input.value = formatted;
  return formatted;
}

export function moneyToInput(value: string, showZero = false): string {
  return centsToInput(Math.round(Number(value) * 100), showZero);
}

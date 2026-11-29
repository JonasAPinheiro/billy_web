const integerFormat = new Intl.NumberFormat('pt-BR');

export function splitMoneyDecimal(value: string): [string, string] {
  const [integer, fraction = ''] = value.split('.');
  return [integer, fraction.slice(0, 2).padEnd(2, '0')];
}

export function parseMoneyInput(value: string, wholeDigits = 13): string | null {
  const text = value.trim();
  const input = text.replace(/^R\$\s*/, '');
  // Um ponto isolado também pode vir de um preço decimal da API, como 12.349.
  const grouped =
    /^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(input) &&
    (text.startsWith('R$') || input.includes(',') || input.indexOf('.') !== input.lastIndexOf('.'));
  const normalized = (grouped ? input.replaceAll('.', '') : input).replace(',', '.');
  const pattern = new RegExp(`^\\d{1,${wholeDigits}}(?:\\.\\d+)?$`);
  if (!pattern.test(normalized)) return null;
  const [integer, fraction] = splitMoneyDecimal(normalized);
  return `${BigInt(integer)}.${fraction}`;
}

/** Formata os dígitos como centavos, de modo que 123456 apareça como 1.234,56. */
export function maskMoneyInput(event: Event, showZero = false, wholeDigits = 13): string {
  const input = event.target as HTMLInputElement;
  const { inputType } = event as InputEvent;
  const isReplacement =
    inputType === 'insertFromPaste' ||
    inputType === 'insertFromDrop' ||
    inputType === 'insertReplacementText' ||
    (!inputType && /[.,]/.test(input.value));
  let decimal: string | null;
  if (isReplacement) {
    decimal = parseMoneyInput(input.value, wholeDigits);
  } else {
    const digits = input.value.replace(/\D/g, '');
    const cents = digits.replace(/^0+/, '').slice(0, wholeDigits + 2).padStart(3, '0');
    decimal = digits ? `${cents.slice(0, -2)}.${cents.slice(-2)}` : null;
  }
  const formatted = decimal === null ? '' : moneyToInput(decimal, showZero);
  input.value = formatted;
  return formatted;
}

export function moneyToInput(value: string, showZero = false): string {
  if (!value) return '';
  const [integer, fraction] = splitMoneyDecimal(value);
  const whole = integer === '-0' ? -0 : BigInt(integer);
  if (!showZero && !whole && fraction === '00') return '';
  return `${integerFormat.format(whole)},${fraction}`;
}

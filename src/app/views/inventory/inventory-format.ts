import { StockEntryType, StockMovementType } from '../../core/models/inventory';

export const movementLabels: Record<StockMovementType, string> = {
  COMPRA: 'Compra',
  VENDA: 'Venda',
  SALDO_INICIAL: 'Saldo inicial',
  AJUSTE_ENTRADA: 'Ajuste de entrada',
  AJUSTE_SAIDA: 'Ajuste de saída',
};

export const movementTypes = Object.entries(movementLabels);

export function isStockEntry(type: StockMovementType): type is StockEntryType {
  return type === 'COMPRA' || type === 'SALDO_INICIAL' || type === 'AJUSTE_ENTRADA';
}

const integerFormat = new Intl.NumberFormat('pt-BR');

export function stockQuantity(value: string): string {
  const [integer, fraction = ''] = value.split('.');
  return `${integerFormat.format(BigInt(integer))},${fraction.padEnd(3, '0')}`;
}

export function stockDecimal(
  input: string,
  wholeDigits: number,
  decimalPlaces: number,
): string | null {
  const normalized = input.trim().replace(',', '.');
  const pattern = new RegExp(`^\\d{1,${wholeDigits}}(?:\\.\\d{1,${decimalPlaces}})?$`);
  return pattern.test(normalized) ? normalized : null;
}

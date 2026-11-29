import { Component, DestroyRef, OnInit, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { finalize, forkJoin } from 'rxjs';
import { maskMoneyInput, parseMoneyInput } from '../../core/accounting/money-input';
import { money, todayIso } from '../../core/accounting/transaction-format';
import { Account } from '../../core/models/account';
import { apiErrorMessage } from '../../core/models/api-response';
import {
  StockMovementInput,
  StockMovementResult,
  StockMovementType,
  StockProduct,
} from '../../core/models/inventory';
import { AccountsService } from '../../core/services/accounts';
import { InventoryService } from '../../core/services/inventory';
import { InventoryDialog } from './inventory-dialog';
import { isStockEntry, movementTypes, stockDecimal, stockQuantity } from './inventory-format';

@Component({
  selector: 'app-stock-movement-editor',
  imports: [FormsModule, InventoryDialog],
  templateUrl: './stock-movement-editor.html',
})
export class StockMovementEditor implements OnInit {
  private readonly inventory = inject(InventoryService);
  private readonly accountsService = inject(AccountsService);
  private readonly destroyRef = inject(DestroyRef);
  readonly closed = output<void>();
  readonly saved = output<StockMovementResult>();
  readonly products = signal<StockProduct[]>([]);
  readonly accounts = signal<Account[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly saving = signal(false);
  readonly error = signal('');
  readonly movementTypes = movementTypes;
  readonly money = money;
  readonly maskMoney = maskMoneyInput;
  readonly quantityText = stockQuantity;

  type: StockMovementType = 'COMPRA';
  productId = '';
  date = todayIso();
  quantity = '';
  unitCost = '';
  unitPrice = '';
  counterpartId = '';
  document = '';
  notes = '';

  get product(): StockProduct | undefined {
    return this.products().find(({ id }) => id === this.productId);
  }

  get isEntry(): boolean {
    return isStockEntry(this.type);
  }

  get salePricePlaceholder(): string {
    const price = parseMoneyInput(this.product?.precoVenda ?? '');
    return price && Number(price) > 0 ? `Preço cadastrado: ${money(price)}` : '0,00';
  }

  get posting(): { label: string; debit: string; credit: string }[] {
    const counterpart =
      this.accounts().find(({ id }) => id === this.counterpartId)?.nome ?? 'Conta de contrapartida';
    if (this.isEntry) {
      return [{ label: 'Custo da entrada', debit: 'Estoques', credit: counterpart }];
    }
    if (this.type === 'VENDA') {
      return [
        { label: 'Valor da venda', debit: counterpart, credit: 'Receita de vendas' },
        { label: 'Custo da mercadoria vendida', debit: 'CMV', credit: 'Estoques' },
      ];
    }
    return [{ label: 'Custo da saída', debit: counterpart, credit: 'Estoques' }];
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loadError.set('');
    this.loading.set(true);
    forkJoin({
      products: this.inventory.allProducts(true),
      accounts: this.accountsService.all(true),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: ({ products, accounts }) => {
          this.products.set(products);
          this.accounts.set(accounts);
          if (!this.product) {
            this.productId = '';
          }
        },
        error: (failure: unknown) =>
          this.loadError.set(
            apiErrorMessage(failure, 'Não foi possível carregar os produtos e as contas.'),
          ),
      });
  }

  save(form: NgForm): void {
    if (this.saving()) {
      return;
    }

    const product = this.product;
    if (
      form.invalid ||
      !product ||
      !this.date ||
      !this.accounts().some(({ id }) => id === this.counterpartId)
    ) {
      this.error.set(
        'Selecione um produto ativo, a data e a conta de contrapartida. Preencha os campos obrigatórios.',
      );
      return;
    }

    const quantidade = stockDecimal(this.quantity, 12, 3);
    if (!quantidade || Number(quantidade) <= 0) {
      this.error.set('Informe uma quantidade maior que zero com até 3 casas decimais.');
      return;
    }

    const fields = {
      produtoId: product.id,
      data: this.date,
      quantidade,
      contaContrapartidaId: this.counterpartId,
      documento: this.document.trim() || null,
      observacao: this.notes.trim() || null,
    };
    let movement: StockMovementInput;

    if (isStockEntry(this.type)) {
      const custoUnitario = parseMoneyInput(this.unitCost, 12);
      if (!custoUnitario || Number(custoUnitario) <= 0) {
        this.error.set('Informe um custo unitário maior que zero.');
        return;
      }
      movement = { ...fields, tipo: this.type, custoUnitario };
    } else if (this.type === 'VENDA') {
      const catalogPrice = product.precoVenda ?? '';
      const price = this.unitPrice
        ? parseMoneyInput(this.unitPrice, 12)
        : parseMoneyInput(catalogPrice);
      if (!price || Number(price) <= 0) {
        this.error.set(
          'Informe um preço de venda maior que zero com até 2 casas decimais ou use o preço cadastrado do produto.',
        );
        return;
      }
      const catalogFraction = catalogPrice.split('.')[1] ?? '';
      const catalogNeedsTruncation = /[1-9]/.test(catalogFraction.slice(2));
      const precoUnitario = this.unitPrice || catalogNeedsTruncation ? price : undefined;
      movement = { ...fields, tipo: 'VENDA', ...(precoUnitario ? { precoUnitario } : {}) };
    } else {
      movement = { ...fields, tipo: 'AJUSTE_SAIDA' };
    }

    this.error.set('');
    this.saving.set(true);
    this.inventory
      .postMovement(movement)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: (result) => this.saved.emit(result),
        error: (failure: unknown) =>
          this.error.set(apiErrorMessage(failure, 'Não foi possível registrar a movimentação.')),
      });
  }
}

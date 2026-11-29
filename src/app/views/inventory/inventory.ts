import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription, finalize } from 'rxjs';
import { bookDate, money, todayIso } from '../../core/accounting/transaction-format';
import { AccountingTransaction } from '../../core/models/accounting-transaction';
import { apiErrorMessage } from '../../core/models/api-response';
import {
  MovementFilters,
  ProductFilters,
  StockMovement,
  StockMovementResult,
  StockProduct,
  StockReversalResult,
} from '../../core/models/inventory';
import { InventoryService } from '../../core/services/inventory';
import { ReportQuery } from '../reports/report-query';
import { isStockEntry, movementLabels, movementTypes, stockQuantity } from './inventory-format';
import { ProductEditor } from './product-editor';
import { StockAccounting } from './stock-accounting';
import { StockMovementEditor } from './stock-movement-editor';
import { StockReversal } from './stock-reversal';

type InventoryTab = 'position' | 'movements' | 'products' | 'kardex';
type InventoryModal =
  | { kind: 'product'; product: StockProduct | null }
  | { kind: 'movement' }
  | { kind: 'reversal'; movement: StockMovement }
  | {
      kind: 'accounting';
      movement: StockMovement;
      entries: AccountingTransaction[] | null;
      title: string;
    };

@Component({
  imports: [FormsModule, ProductEditor, StockMovementEditor, StockReversal, StockAccounting],
  selector: 'app-inventory',
  templateUrl: './inventory.html',
  styleUrl: './inventory.scss',
})
export class Inventory implements OnInit {
  private readonly inventory = inject(InventoryService);
  private readonly destroyRef = inject(DestroyRef);
  private catalogRequest?: Subscription;

  readonly tab = signal<InventoryTab>('position');
  readonly modal = signal<InventoryModal | null>(null);
  readonly feedback = signal('');
  readonly productError = signal('');
  readonly deactivatingProduct = signal<string | null>(null);
  readonly catalog = signal<StockProduct[] | null>(null);
  readonly catalogLoading = signal(false);
  readonly catalogError = signal('');
  readonly tabs: { id: InventoryTab; label: string; icon: string }[] = [
    { id: 'position', label: 'Posição de estoque', icon: 'bi-boxes' },
    { id: 'movements', label: 'Movimentações', icon: 'bi-arrow-left-right' },
    { id: 'products', label: 'Produtos', icon: 'bi-upc-scan' },
    { id: 'kardex', label: 'Kardex', icon: 'bi-card-list' },
  ];

  readonly positionFilters = { dataBase: todayIso() };
  readonly positionSearch = signal('');
  readonly belowMinimum = signal(false);
  readonly productFilters: ProductFilters = {
    busca: '',
    ativo: '',
    abaixoDoMinimo: false,
    page: 1,
  };
  readonly movementFilters: MovementFilters = {
    produtoId: '',
    tipo: '',
    dataInicio: '',
    dataFim: '',
    incluirEstornadas: false,
    page: 1,
  };
  readonly kardexFilters = {
    produtoId: '',
    dataInicio: `${todayIso().slice(0, 4)}-01-01`,
    dataFim: todayIso(),
  };

  readonly positionQuery = new ReportQuery(
    this.positionFilters,
    ({ dataBase }) => this.inventory.position(dataBase),
    ({ dataBase }) => (dataBase ? '' : 'Informe a data-base.'),
    this.destroyRef,
    'Não foi possível consultar a posição de estoque.',
  );
  readonly productsQuery = new ReportQuery(
    this.productFilters,
    (filters) => this.inventory.products(filters),
    () => '',
    this.destroyRef,
    'Não foi possível carregar os produtos.',
  );
  readonly movementsQuery = new ReportQuery(
    this.movementFilters,
    (filters) => this.inventory.movements(filters),
    ({ dataInicio, dataFim }) =>
      dataInicio && dataFim && dataFim < dataInicio
        ? 'A data final deve ser igual ou posterior à inicial.'
        : '',
    this.destroyRef,
    'Não foi possível carregar as movimentações.',
  );
  readonly kardexQuery = new ReportQuery(
    this.kardexFilters,
    ({ produtoId, dataInicio, dataFim }) => this.inventory.kardex(produtoId, dataInicio, dataFim),
    ({ produtoId, dataInicio, dataFim }) =>
      produtoId && dataInicio && dataFim && dataFim >= dataInicio
        ? ''
        : 'Selecione o produto e informe um período válido.',
    this.destroyRef,
    'Não foi possível consultar o Kardex.',
  );

  readonly lowCount = computed(
    () => this.positionQuery.report()?.itens.filter((item) => item.abaixoDoMinimo).length ?? 0,
  );
  readonly positionItems = computed(() => {
    const term = this.positionSearch().trim().toLowerCase();
    return (
      this.positionQuery
        .report()
        ?.itens.filter(
          (item) =>
            (!this.belowMinimum() || item.abaixoDoMinimo) &&
            `${item.codigo} ${item.nome}`.toLowerCase().includes(term),
        ) ?? []
    );
  });

  readonly movementLabels = movementLabels;
  readonly movementTypes = movementTypes;
  readonly dateText = bookDate;
  readonly money = money;
  readonly quantity = stockQuantity;
  readonly entry = isStockEntry;

  ngOnInit(): void {
    this.positionQuery.load();
  }

  showTab(tab: InventoryTab): void {
    this.tab.set(tab);
    if (tab === 'products' && !this.productsQuery.report() && !this.productsQuery.loading()) {
      this.productsQuery.load();
    }
    if (tab === 'movements' && !this.movementsQuery.report() && !this.movementsQuery.loading()) {
      this.movementsQuery.load();
    }
    if ((tab === 'movements' || tab === 'kardex') && !this.catalog() && !this.catalogLoading()) {
      this.loadCatalog();
    }
  }

  loadCatalog(): void {
    this.catalogRequest?.unsubscribe();
    this.catalogError.set('');
    this.catalogLoading.set(true);
    this.catalogRequest = this.inventory
      .allProducts()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.catalogLoading.set(false)),
      )
      .subscribe({
        next: (products) => this.catalog.set(products),
        error: (failure: unknown) =>
          this.catalogError.set(
            apiErrorMessage(failure, 'Não foi possível carregar a lista de produtos.'),
          ),
      });
  }

  openKardex(productId: string): void {
    this.kardexFilters.produtoId = productId;
    this.showTab('kardex');
    this.kardexQuery.apply(this.kardexFilters);
  }

  openProduct(product: StockProduct | null = null): void {
    if (this.deactivatingProduct()) return;
    this.feedback.set('');
    this.productError.set('');
    this.modal.set({ kind: 'product', product });
  }

  openMovement(): void {
    if (this.deactivatingProduct()) return;
    this.feedback.set('');
    this.modal.set({ kind: 'movement' });
  }

  openReversal(movement: StockMovement): void {
    this.feedback.set('');
    this.modal.set({ kind: 'reversal', movement });
  }

  openAccounting(movement: StockMovement): void {
    this.modal.set({
      kind: 'accounting',
      movement,
      entries: null,
      title: 'Contabilização da movimentação',
    });
  }

  onProductSaved(product: StockProduct): void {
    this.modal.set(null);
    this.feedback.set(`Produto ${product.codigo} salvo.`);
    this.tab.set('products');
    this.refreshProducts();
  }

  deactivateProduct(product: StockProduct): void {
    if (!product.ativo || this.deactivatingProduct() || this.modal()) return;
    this.deactivatingProduct.set(product.id);
    this.feedback.set('');
    this.productError.set('');

    this.inventory
      .updateProduct(product.id, { ativo: false })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.deactivatingProduct.set(null)),
      )
      .subscribe({
        next: (updated) => {
          this.feedback.set(`Produto ${updated.codigo} desativado.`);
          this.refreshProducts();
        },
        error: (failure: unknown) =>
          this.productError.set(apiErrorMessage(failure, 'Não foi possível desativar o produto.')),
      });
  }

  private refreshProducts(): void {
    this.productsQuery.applyChanges({ page: 1 });
    this.positionQuery.load();
    if (this.catalog() || this.catalogLoading()) {
      this.loadCatalog();
    }
  }

  onMovementSaved(result: StockMovementResult): void {
    this.finishMovement(
      result.movimentacao,
      result.lancamentos,
      'Movimentação registrada',
      'Contabilização da movimentação',
    );
  }

  onMovementReversed(result: StockReversalResult): void {
    this.finishMovement(
      result.movimentacao,
      result.lancamentosEstorno,
      'Movimentação estornada',
      'Lançamentos do estorno',
    );
  }

  private finishMovement(
    movement: StockMovement,
    entries: AccountingTransaction[],
    message: string,
    title: string,
  ): void {
    this.tab.set('movements');
    this.feedback.set(`${message} com sucesso.`);
    this.modal.set({ kind: 'accounting', movement, entries, title });
    this.movementsQuery.applyChanges({ page: 1 });
    this.positionQuery.load();
    if (!this.catalog() && !this.catalogLoading()) {
      this.loadCatalog();
    }
    if (this.productsQuery.report() || this.productsQuery.loading()) {
      this.productsQuery.load();
    }
    if (this.kardexQuery.report() || this.kardexQuery.loading()) {
      this.kardexQuery.load();
    }
  }
}

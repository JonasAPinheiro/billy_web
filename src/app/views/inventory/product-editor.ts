import { Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { finalize } from 'rxjs';
import { apiErrorMessage } from '../../core/models/api-response';
import { StockProduct } from '../../core/models/inventory';
import { InventoryService } from '../../core/services/inventory';
import { InventoryDialog } from './inventory-dialog';
import { stockDecimal } from './inventory-format';

@Component({
  selector: 'app-product-editor',
  imports: [FormsModule, InventoryDialog],
  templateUrl: './product-editor.html',
})
export class ProductEditor implements OnInit {
  private readonly inventory = inject(InventoryService);
  private readonly destroyRef = inject(DestroyRef);
  readonly product = input<StockProduct | null>(null);
  readonly closed = output<void>();
  readonly saved = output<StockProduct>();
  readonly saving = signal(false);
  readonly error = signal('');

  code = '';
  name = '';
  unit = 'UN';
  salePrice = '';
  minimum = '0';
  active = true;

  ngOnInit(): void {
    const product = this.product();
    if (product) {
      this.code = product.codigo;
      this.name = product.nome;
      this.unit = product.unidade;
      this.salePrice = product.precoVenda?.replace('.', ',') ?? '';
      this.minimum = product.estoqueMinimo.replace('.', ',');
      this.active = product.ativo;
    }
  }

  save(form: NgForm): void {
    if (this.saving()) {
      return;
    }

    const codigo = this.code.trim();
    const nome = this.name.trim();
    const unidade = this.unit.trim();
    if (form.invalid || !codigo || !nome || !unidade) {
      this.error.set('Preencha o código, o nome e a unidade do produto.');
      return;
    }

    const precoVenda = stockDecimal(this.salePrice, 13, 2);
    const estoqueMinimo = stockDecimal(this.minimum, 12, 3);
    if (!estoqueMinimo || (this.salePrice.trim() && !precoVenda)) {
      this.error.set(
        'Informe um estoque mínimo com até 3 casas decimais e um preço de venda com até 2 casas decimais.',
      );
      return;
    }

    this.error.set('');
    this.saving.set(true);
    const id = this.product()?.id;
    this.inventory
      .saveProduct(
        { codigo, nome, unidade, precoVenda, estoqueMinimo, ...(id ? { ativo: this.active } : {}) },
        id,
      )
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: (product) => this.saved.emit(product),
        error: (failure: unknown) =>
          this.error.set(apiErrorMessage(failure, 'Não foi possível salvar o produto.')),
      });
  }
}

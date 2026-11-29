import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { Account } from '../../../core/models/account';
import { apiErrorMessage } from '../../../core/models/api-response';
import { FixedAsset } from '../../../core/models/fixed-asset';
import { AccountsService } from '../../../core/services/accounts';
import { FixedAssetsService } from '../../../core/services/fixed-assets';
import { counterpartAccounts, date, maskMoneyInput, money, todayIso } from '../asset-format';
import { parseMoney } from '../asset-form-modal/asset-form-modal';

/**
 * Baixa de um bem (venda, descarte, perda) ou estorno de uma baixa já feita.
 * mode = 'dispose' dá baixa; mode = 'reverse' estorna a baixa.
 */
@Component({
  imports: [FormsModule],
  selector: 'app-asset-disposal-modal',
  templateUrl: './asset-disposal-modal.html',
  styleUrl: './asset-disposal-modal.scss',
})
export class AssetDisposalModal implements OnInit {
  private readonly accountsService = inject(AccountsService);
  private readonly assets = inject(FixedAssetsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly asset = input.required<FixedAsset>();
  readonly mode = input<'dispose' | 'reverse'>('dispose');
  readonly closed = output<void>();
  readonly saved = output<FixedAsset>();

  readonly accounts = signal<Account[]>([]);
  readonly saving = signal(false);
  readonly error = signal('');

  dataBaixa = todayIso();
  valorBaixa = '';
  contaContrapartidaId = '';
  motivo = '';

  readonly money = money;
  readonly maskMoney = maskMoneyInput;
  readonly date = date;

  readonly isReverse = computed(() => this.mode() === 'reverse');

  ngOnInit(): void {
    if (this.isReverse()) return;
    this.accountsService
      .all(true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (accounts) => this.accounts.set(accounts),
        error: (failure: unknown) =>
          this.error.set(apiErrorMessage(failure, 'As contas não carregaram. Feche e abra de novo.')),
      });
  }

  counterpartOptions(): Account[] {
    return counterpartAccounts(this.accounts(), this.asset().contaAtivo?.id);
  }

  /** Valor da venda informado, em número, ou 0 enquanto o campo estiver vazio ou inválido. */
  saleValue(): number {
    return Number(parseMoney(this.valorBaixa, true) ?? 0);
  }

  /** Prévia do ganho ou perda: valor recebido menos o valor contábil do bem. */
  outcome(): { kind: 'gain' | 'loss' | 'none'; amount: string } {
    const result = this.saleValue() - Number(this.asset().valorContabil);
    const amount = Math.abs(result).toFixed(2);
    if (Math.abs(result) < 0.005) return { kind: 'none', amount: '0.00' };
    return { kind: result > 0 ? 'gain' : 'loss', amount };
  }

  submit(): void {
    if (this.saving()) return;
    this.isReverse() ? this.reverse() : this.dispose();
  }

  private dispose(): void {
    const valor = parseMoney(this.valorBaixa, true);
    if (!this.dataBaixa) return this.error.set('Informe a data da baixa.');
    if (this.dataBaixa < this.asset().dataAquisicao) {
      return this.error.set(`A baixa não pode ser antes da aquisição (${date(this.asset().dataAquisicao)}).`);
    }
    if (valor === null) return this.error.set('O valor recebido deve ser como 1.200,00, ou fique vazio se o bem foi descartado.');
    if (Number(valor) > 0 && !this.contaContrapartidaId) {
      return this.error.set('Escolha a conta que recebeu o dinheiro.');
    }

    this.run(
      this.assets.dispose(this.asset().id, {
        dataBaixa: this.dataBaixa,
        valorBaixa: valor,
        contaContrapartidaId: Number(valor) > 0 ? this.contaContrapartidaId : null,
      }),
      'A baixa não foi registrada.',
    );
  }

  private reverse(): void {
    this.run(this.assets.reverseDisposal(this.asset().id, this.motivo.trim() || null), 'A baixa não foi estornada.');
  }

  private run(request: ReturnType<FixedAssetsService['dispose']>, fallback: string): void {
    this.saving.set(true);
    this.error.set('');
    request
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: (asset) => this.saved.emit(asset),
        error: (failure: unknown) => this.error.set(apiErrorMessage(failure, `${fallback} Tente de novo.`)),
      });
  }

  close(): void {
    if (!this.saving()) this.closed.emit();
  }
}

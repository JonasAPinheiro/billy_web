import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { Account } from '../../../core/models/account';
import { apiErrorMessage } from '../../../core/models/api-response';
import { FixedAsset, FixedAssetInput } from '../../../core/models/fixed-asset';
import { AccountsService } from '../../../core/services/accounts';
import { FixedAssetsService } from '../../../core/services/fixed-assets';
import { assetAccounts, counterpartAccounts, lifespan, maskMoneyInput, moneyToInput, todayIso } from '../asset-format';

/** "1.234,56", "1234,56" ou "1234.56" → "1234.56". Zero é aceito quando allowZero. */
export function parseMoney(text: string, allowZero = false): string | null {
  const value = text.trim();
  if (!value) return allowZero ? '0.00' : null;
  const brazilian = /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(value);
  const normalized = (brazilian ? value.replaceAll('.', '') : value).replace(',', '.');
  if (!/^\d{1,13}(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [integer, fraction = ''] = normalized.split('.');
  const result = `${BigInt(integer)}.${fraction.padEnd(2, '0')}`;
  return !allowZero && Number(result) === 0 ? null : result;
}

@Component({
  imports: [FormsModule],
  selector: 'app-asset-form-modal',
  templateUrl: './asset-form-modal.html',
  styleUrl: './asset-form-modal.scss',
})
export class AssetFormModal implements OnInit {
  private readonly accountsService = inject(AccountsService);
  private readonly assets = inject(FixedAssetsService);
  private readonly destroyRef = inject(DestroyRef);

  /** Ativo em edição; vazio para cadastrar um novo. */
  readonly asset = input<FixedAsset | null>(null);
  readonly closed = output<void>();
  readonly saved = output<FixedAsset>();

  readonly accounts = signal<Account[]>([]);
  readonly loadingAccounts = signal(true);
  readonly loadError = signal('');
  readonly saving = signal(false);
  readonly error = signal('');
  readonly submitted = signal(false);

  codigo = '';
  nome = '';
  contaAtivoId = '';
  dataAquisicao = todayIso();
  valorAquisicao = '';
  valorResidual = '';
  readonly depreciates = signal(true);
  vidaUtilMeses: number | null = 60;
  contabilizarAquisicao = true;
  contaContrapartidaId = '';

  readonly isEdit = computed(() => !!this.asset());

  /** A API só deixa mudar código e nome depois de baixa ou de depreciação contabilizada. */
  readonly valuesLocked = computed(() => {
    const asset = this.asset();
    return !!asset && (asset.status === 'BAIXADO' || Number(asset.depreciacaoAcumulada) > 0);
  });

  readonly lockReason = computed(() => {
    const asset = this.asset();
    if (!asset) return '';
    if (asset.status === 'BAIXADO') return 'Este bem já foi baixado: só código e nome podem mudar.';
    return 'Este bem já tem depreciação lançada: só código e nome podem mudar.';
  });

  readonly assetAccountOptions = computed(() => assetAccounts(this.accounts(), this.depreciates()));

  ngOnInit(): void {
    const asset = this.asset();
    if (asset) {
      this.codigo = asset.codigo;
      this.nome = asset.nome;
      this.contaAtivoId = asset.contaAtivo?.id ?? '';
      this.dataAquisicao = asset.dataAquisicao;
      this.valorAquisicao = moneyToInput(asset.valorAquisicao);
      this.valorResidual = moneyToInput(asset.valorResidual);
      this.depreciates.set(asset.vidaUtilMeses !== null);
      this.vidaUtilMeses = asset.vidaUtilMeses ?? 60;
    }
    this.loadAccounts();
  }

  loadAccounts(): void {
    this.loadingAccounts.set(true);
    this.loadError.set('');
    this.accountsService
      .all(true)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loadingAccounts.set(false)),
      )
      .subscribe({
        next: (accounts) => this.accounts.set(accounts),
        error: (failure: unknown) =>
          this.loadError.set(apiErrorMessage(failure, 'As contas não carregaram. Tente de novo.')),
      });
  }

  counterpartOptions(): Account[] {
    return counterpartAccounts(this.accounts(), this.contaAtivoId);
  }

  setDepreciates(value: boolean): void {
    this.depreciates.set(value);
    if (value && !assetAccounts(this.accounts(), true).some((a) => a.id === this.contaAtivoId)) {
      this.contaAtivoId = '';
    }
  }

  readonly maskMoney = maskMoneyInput;

  lifespanText(): string {
    return lifespan(this.vidaUtilMeses);
  }

  /** Mensagem do primeiro campo inválido, ou vazio se tudo estiver certo. */
  validation(): string {
    if (!this.codigo.trim()) return 'Informe o código do bem.';
    if (!this.nome.trim()) return 'Informe o nome do bem.';
    if (this.valuesLocked()) return '';
    if (!this.contaAtivoId) return 'Escolha a conta do bem no plano de contas.';
    if (!this.dataAquisicao) return 'Informe a data de aquisição.';
    const aquisicao = parseMoney(this.valorAquisicao);
    if (!aquisicao) return 'Informe o valor de aquisição, por exemplo 4.500,00.';
    const residual = parseMoney(this.valorResidual, true);
    if (residual === null) return 'O valor residual deve ser um valor como 500,00, ou fique vazio.';
    if (Number(residual) > Number(aquisicao)) return 'O valor residual não pode passar do valor de aquisição.';
    if (this.depreciates()) {
      if (!this.vidaUtilMeses || this.vidaUtilMeses < 1 || this.vidaUtilMeses > 1200 || !Number.isInteger(this.vidaUtilMeses)) {
        return 'A vida útil deve ser um número inteiro de meses entre 1 e 1200.';
      }
      if (Number(residual) === Number(aquisicao)) return 'Para depreciar, o residual precisa ser menor que o valor de aquisição.';
    }
    if (!this.isEdit() && this.contabilizarAquisicao && !this.contaContrapartidaId) {
      return 'Escolha de onde saiu o dinheiro da compra, ou desmarque o registro na contabilidade.';
    }
    return '';
  }

  save(): void {
    this.submitted.set(true);
    const problem = this.validation();
    if (problem || this.saving()) {
      this.error.set(problem);
      return;
    }

    const base = { codigo: this.codigo.trim(), nome: this.nome.trim() };
    const values: FixedAssetInput = {
      ...base,
      contaAtivoId: this.contaAtivoId,
      dataAquisicao: this.dataAquisicao,
      valorAquisicao: parseMoney(this.valorAquisicao)!,
      valorResidual: parseMoney(this.valorResidual, true)!,
      vidaUtilMeses: this.depreciates() ? this.vidaUtilMeses : null,
    };

    const asset = this.asset();
    const request = asset
      ? this.assets.update(asset.id, this.valuesLocked() ? base : values)
      : this.assets.create({
          ...values,
          contabilizarAquisicao: this.contabilizarAquisicao,
          contaContrapartidaId: this.contabilizarAquisicao ? this.contaContrapartidaId : null,
        });

    this.saving.set(true);
    this.error.set('');
    request
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: (result) => this.saved.emit(result),
        error: (failure: unknown) =>
          this.error.set(apiErrorMessage(failure, 'O bem não foi salvo. Verifique a conexão e tente de novo.')),
      });
  }

  close(): void {
    if (!this.saving()) this.closed.emit();
  }
}

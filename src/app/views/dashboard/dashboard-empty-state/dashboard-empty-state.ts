import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

interface SetupStep {
  title: string;
  text: string;
  done: boolean;
  doneText: string;
  optional?: boolean;
}

/** Barras da prévia do painel: receitas e despesas de um ano fictício, em proporção. */
const PREVIEW_BARS = [
  [0.42, 0.36], [0.5, 0.4], [0.58, 0.44], [0.55, 0.47], [0.66, 0.5], [0.72, 0.52],
  [0.78, 0.55], [0.7, 0.53], [0.64, 0.5], [0.74, 0.54], [0.84, 0.58], [0.95, 0.66],
];

@Component({
  imports: [RouterLink],
  selector: 'app-dashboard-empty-state',
  templateUrl: './dashboard-empty-state.html',
  styleUrl: './dashboard-empty-state.scss',
})
export class DashboardEmptyState {
  readonly fiscalYearName = input('');
  /** null enquanto não se sabe se o plano de contas tem contas. */
  readonly hasAccounts = input<boolean | null>(null);
  readonly hasOpeningBalance = input(false);

  readonly newTransaction = output<void>();

  readonly bars = PREVIEW_BARS.map(([revenue, expenses], index) => ({
    index,
    revenue,
    expenses,
    // Linha de resultado: diferença entre as barras, deslocada para caber no gráfico
    result: 0.18 + (revenue - expenses) * 1.2,
  }));

  readonly resultPath = this.bars
    .map((bar, index) => `${index === 0 ? 'M' : 'L'}${24 + index * 26 + 9},${150 - bar.result * 120}`)
    .join(' ');

  readonly steps = computed<SetupStep[]>(() => [
    {
      title: 'Confira o plano de contas',
      text: 'São as contas que organizam receitas, despesas, bens e dívidas da empresa.',
      done: this.hasAccounts() === true,
      doneText: 'Plano de contas pronto',
    },
    {
      title: 'Informe os saldos de abertura',
      text: 'Quanto a empresa já tinha em caixa, bancos, bens e dívidas no início do exercício.',
      done: this.hasOpeningBalance(),
      doneText: 'Saldos de abertura informados',
      optional: true,
    },
    {
      title: 'Registre o primeiro lançamento',
      text: 'Uma venda, um pagamento ou qualquer dinheiro que entrou ou saiu.',
      done: false,
      doneText: '',
    },
  ]);

  readonly intro = computed(() => {
    const name = this.fiscalYearName();
    const period = name ? ` no ${name}` : '';
    return `Receitas, despesas, lucro e patrimônio entram no painel assim que a empresa tiver lançamentos${period}. Faltam poucos passos.`;
  });

  readonly doneCount = computed(() => this.steps().filter((step) => step.done).length);
}

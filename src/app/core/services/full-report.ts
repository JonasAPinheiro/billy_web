import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';
import {
  AccountingTransaction,
  BookPage,
  BookPeriod,
  JournalReport,
  LedgerAccount,
} from '../models/accounting-transaction';
import { BalanceSheetReport, IncomeStatementReport } from '../models/financial-report';
import { FiscalYear } from '../models/fiscal-year';
import { FixedAssetReport } from '../models/fixed-asset';
import { KardexReport, StockPosition } from '../models/inventory';
import { FinancialReportsService } from './financial-reports';
import { FixedAssetsService } from './fixed-assets';
import { InventoryService } from './inventory';
import { TransactionsService } from './transactions';

/** Maior página aceita pela API nos livros. */
const BOOK_PAGE_SIZE = 100;

/** Todos os relatórios de um exercício, reunidos para impressão ou PDF. */
export interface FullReport {
  exercicio: FiscalYear;
  /** Último dia considerado: fim do exercício (inclui a depreciação datada no fim do mês). */
  dataBase: string;
  diario: JournalReport;
  razao: LedgerAccount[];
  balanco: BalanceSheetReport;
  dre: IncomeStatementReport;
  estoque: StockPosition;
  kardex: KardexReport[];
  ativo: FixedAssetReport;
}

@Injectable({ providedIn: 'root' })
export class FullReportService {
  private readonly transactions = inject(TransactionsService);
  private readonly financial = inject(FinancialReportsService);
  private readonly inventory = inject(InventoryService);
  private readonly assets = inject(FixedAssetsService);

  load(exercicio: FiscalYear): Observable<FullReport> {
    const dataBase = exercicio.dataFim;
    const period: BookPeriod = { dataInicio: exercicio.dataInicio, dataFim: dataBase, incluirEncerramento: false };

    return forkJoin({
      diario: this.journal(period),
      razao: this.ledger(period),
      balanco: this.financial.balanceSheet({ dataBase, incluirZerados: false }),
      dre: this.financial.incomeStatement(period),
      estoque: this.inventory.position(dataBase),
      ativo: this.assets.report(true, dataBase),
    }).pipe(
      switchMap((reports) =>
        this.kardex(reports.estoque, period).pipe(
          map((kardex) => ({ ...reports, kardex, exercicio, dataBase })),
        ),
      ),
    );
  }

  /** Junta todas as páginas do Livro diário; os totais valem para o período inteiro. */
  private journal(period: BookPeriod): Observable<JournalReport> {
    return allPages((page) => this.transactions.journal(period, page, BOOK_PAGE_SIZE)).pipe(
      map((pages) => ({
        lancamentos: pages.flatMap((page) => page.lancamentos) as AccountingTransaction[],
        totais: pages[0].totais,
      })),
    );
  }

  private ledger(period: BookPeriod): Observable<LedgerAccount[]> {
    return allPages((page) => this.transactions.ledger(period, page, '', BOOK_PAGE_SIZE)).pipe(
      map((pages) => pages.flatMap((page) => page.contas)),
    );
  }

  /** Kardex de cada produto da posição de estoque, no período do exercício. */
  private kardex(position: StockPosition, period: BookPeriod): Observable<KardexReport[]> {
    if (!position.itens.length) return of([]);
    return forkJoin(
      position.itens.map((item) =>
        this.inventory.kardex(item.produtoId, period.dataInicio, period.dataFim),
      ),
    );
  }
}

function allPages<T>(fetch: (page: number) => Observable<BookPage<T>>): Observable<T[]> {
  return fetch(1).pipe(
    switchMap((first) => {
      if (first.totalPages <= 1) return of([first.data]);
      const rest = Array.from({ length: first.totalPages - 1 }, (_, index) => fetch(index + 2));
      return forkJoin(rest).pipe(map((pages) => [first.data, ...pages.map((page) => page.data)]));
    }),
  );
}

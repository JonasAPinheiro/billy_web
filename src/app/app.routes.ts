import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth-guard';
import { MainLayout } from './core/main-layout/main-layout';
import { Login } from './views/login/login';
import { Signin } from './views/signin/signin';
import { Dashboard } from './views/dashboard/dashboard';
import { Transactions } from './views/transactions/transactions';
import { ChartOfAccounts } from './views/chart-of-accounts/chart-of-accounts';
import { Reports } from './views/reports/reports';
import { Settings } from './views/settings/settings';
import { OpeningBalance } from './views/opening-balance/opening-balance';
import { JournalBook } from './views/journal-book/journal-book';
import { LedgerBook } from './views/ledger-book/ledger-book';
import { TrialBalance } from './views/trial-balance/trial-balance';
import { BalanceSheet } from './views/balance-sheet/balance-sheet';
import { IncomeStatement } from './views/income-statement/income-statement';
import { Assets } from './views/assets/assets';
import { AssetDetail } from './views/assets/asset-detail/asset-detail';
import { Depreciation } from './views/depreciation/depreciation';

export const routes: Routes = [
    { path: 'login', component: Login },
    { path: 'signin', component: Signin },
    {
        path: 'app',
        component: MainLayout,
        canActivateChild: [authGuard],
        children: [
            { path: 'dashboard', component: Dashboard },
            { path: 'transactions', component: Transactions },
            { path: 'chart-of-accounts', component: ChartOfAccounts },
            { path: 'opening-balance', component: OpeningBalance },
            { path: 'inventory', loadComponent: () => import('./views/inventory/inventory').then((m) => m.Inventory) },
            { path: 'journal-book', component: JournalBook },
            { path: 'ledger-book', component: LedgerBook },
            { path: 'trial-balance', component: TrialBalance },
            { path: 'balance-sheet', component: BalanceSheet },
            { path: 'income-statement', component: IncomeStatement },
            { path: 'assets', component: Assets },
            { path: 'assets/:id', component: AssetDetail },
            { path: 'depreciation', component: Depreciation },
            { path: 'reports', component: Reports },
            { path: 'settings', component: Settings },
            { path: '', pathMatch: 'full', redirectTo: 'dashboard' }
        ]
    },
    { path: '', pathMatch: 'full', redirectTo: 'app/dashboard' },
    { path: '**', redirectTo: 'app/dashboard' }
];

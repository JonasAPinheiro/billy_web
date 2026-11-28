import { Routes } from '@angular/router';
import { MainLayout } from './core/main-layout/main-layout';
import { Login } from './views/login/login';
import { Signin } from './views/signin/signin';
import { Dashboard } from './views/dashboard/dashboard';
import { Transactions } from './views/transactions/transactions';
import { ChartOfAccounts } from './views/chart-of-accounts/chart-of-accounts';
import { Reports } from './views/reports/reports';
import { Settings } from './views/settings/settings';
import { OpeningBalance } from './views/opening-balance/opening-balance';

export const routes: Routes = [
    { path: 'login', component: Login },
    { path: 'signin', component: Signin },
    {
        path: 'app',
        component: MainLayout,
        children: [
            { path: 'dashboard', component: Dashboard },
            { path: 'transactions', component: Transactions },
            { path: 'chart-of-accounts', component: ChartOfAccounts },
            { path: 'opening-balance', component: OpeningBalance },
            { path: 'reports', component: Reports },
            { path: 'settings', component: Settings },
            { path: '', pathMatch: 'full', redirectTo: 'chart-of-accounts' }
        ]
    },
    { path: '', pathMatch: 'full', redirectTo: 'app/chart-of-accounts' },
    { path: '**', redirectTo: 'app/chart-of-accounts' }
];

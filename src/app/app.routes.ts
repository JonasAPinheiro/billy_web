import { Routes } from '@angular/router';
import { Login } from './views/login/login';
import { Signin } from './views/signin/signin';

export const routes: Routes = [
    { path: 'login', component: Login },
    { path: 'signin', component: Signin }
];

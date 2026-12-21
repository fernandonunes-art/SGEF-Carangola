import { Routes } from '@angular/router';
import { FractionationTermView } from './components/fractionation-term-view/fractionation-term-view';
import { PayrollClosureView } from './components/payroll-closure-view/payroll-closure-view';
import { ManualsView } from './components/manuals-view/manuals-view';
import { schoolScopeGuard } from './guards/school-scope.guard';

export const routes: Routes = [
  { path: '', children: [] },
  { path: 'manuals', component: ManualsView },
  { path: 'manuals-view', component: ManualsView },
  {
    path: 'fractionation/:scheduleId',
    component: FractionationTermView,
    canActivate: [schoolScopeGuard],
  },
  {
    path: 'payroll-closure/:schoolId',
    component: PayrollClosureView,
    canActivate: [schoolScopeGuard],
  },
  { path: '**', redirectTo: '' },
];

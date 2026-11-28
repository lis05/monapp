import { describe, expect, it } from 'vitest';
import { SEED_CATEGORIES, SEED_SHOPS } from '../db/seed';
import {
  buildCategoryBreakdown,
  buildShopBreakdown,
  buildTopProducts,
  computeKPIs,
  computeMonthlyBudgetStatuses,
  filterExpensesByRange,
  getPeriodRange,
} from '../services/stats';
import type { Budget, Expense } from '../types';

const SAMPLE_EXPENSES: Expense[] = [
  {
    id: 'e1',
    tripId: null,
    productId: 'p1',
    shopId: 'shop_biedronka',
    title: 'Milka',
    categoryId: 'snacks',
    unitPrice: 5.5,
    quantity: 2,
    unit: 'pcs',
    totalAmount: 11.0,
    date: '2026-11-10',
    timestamp: new Date(2026, 10, 10, 12).getTime(),
  },
  {
    id: 'e2',
    tripId: null,
    productId: 'p2',
    shopId: 'shop_lidl',
    title: 'Milk',
    categoryId: 'food',
    unitPrice: 4.0,
    quantity: 1,
    unit: 'pcs',
    totalAmount: 4.0,
    date: '2026-11-12',
    timestamp: new Date(2026, 10, 12, 14).getTime(),
  },
  {
    id: 'e3',
    tripId: null,
    productId: 'p1',
    shopId: 'shop_biedronka',
    title: 'Milka',
    categoryId: 'snacks',
    unitPrice: 5.0,
    quantity: 1,
    unit: 'pcs',
    totalAmount: 5.0,
    date: '2026-10-10',
    timestamp: new Date(2026, 9, 10, 12).getTime(),
  },
];

describe('stats service', () => {
  it('computes month range, KPIs, and period-over-period delta', () => {
    const novRange = getPeriodRange('month', new Date(2026, 10, 15));
    const octRange = getPeriodRange('month', new Date(2026, 9, 15));
    const novExp = filterExpensesByRange(SAMPLE_EXPENSES, novRange);
    const octExp = filterExpensesByRange(SAMPLE_EXPENSES, octRange);

    const kpis = computeKPIs(novExp, octExp, novRange);
    expect(kpis.totalSpent).toBe(15.0);
    expect(kpis.previousTotal).toBe(5.0);
    expect(kpis.deltaPercent).toBe(200);
    expect(kpis.purchaseCount).toBe(2);
    expect(kpis.avgPerPurchase).toBe(7.5);
  });

  it('builds category breakdown and shop breakdown', () => {
    const novRange = getPeriodRange('month', new Date(2026, 10, 15));
    const novExp = filterExpensesByRange(SAMPLE_EXPENSES, novRange);

    const catBreak = buildCategoryBreakdown(novExp, SEED_CATEGORIES);
    expect(catBreak).toHaveLength(2);
    expect(catBreak[0].categoryId).toBe('snacks');

    const shopBreak = buildShopBreakdown(novExp, SEED_SHOPS);
    expect(shopBreak[0].shopId).toBe('shop_biedronka');
    expect(shopBreak[0].total).toBe(11.0);

    const top = buildTopProducts(novExp);
    expect(top[0].title).toBe('Milka');
    expect(top[0].total).toBe(11.0);
  });

  it('computes monthly budget utilization', () => {
    const budgets: Budget[] = [
      { id: 'b1', categoryId: '__overall__', monthlyLimit: 100, active: true },
      { id: 'b2', categoryId: 'snacks', monthlyLimit: 10, active: true },
    ];
    const statuses = computeMonthlyBudgetStatuses(
      budgets,
      SAMPLE_EXPENSES,
      SEED_CATEGORIES,
      new Date(2026, 10, 15)
    );
    expect(statuses[0].spent).toBe(15);
    expect(statuses[0].percent).toBe(15);
    expect(statuses[1].spent).toBe(11);
    expect(statuses[1].percent).toBe(110);
  });
});

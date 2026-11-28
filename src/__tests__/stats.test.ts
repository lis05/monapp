import { describe, expect, it } from 'vitest';
import { SEED_CATEGORIES, SEED_SHOPS } from '../db/seed';
import {
  buildCategoryBreakdown,
  buildShopBreakdown,
  buildTopProducts,
  computeDynamicDailyBudget,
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

  it('computes dynamic daily budget allowance smoothly across remaining days', () => {
    const makeExp = (date: string, amount: number): Expense => ({
      id: `exp_${date}_${amount}`,
      tripId: null,
      productId: null,
      shopId: null,
      title: 'Test',
      categoryId: 'food',
      unitPrice: amount,
      quantity: 1,
      unit: 'pcs',
      totalAmount: amount,
      date,
      timestamp: Date.now(),
    });

    // Day 1 of November (30 days): 3000 / 30 = 100.00
    const day1 = computeDynamicDailyBudget(3000, [], new Date(2026, 10, 1));
    expect(day1.dailyAllowance).toBe(100);
    expect(day1.remainingToday).toBe(100);
    expect(day1.remainingDays).toBe(30);
    expect(day1.isMonthOverBudget).toBe(false);

    // Spent 40 on day 1 -> day 2 allowance = (3000 - 40) / 29 = 102.07
    const day2Under = computeDynamicDailyBudget(
      3000,
      [makeExp('2026-11-01', 40)],
      new Date(2026, 10, 2)
    );
    expect(day2Under.dailyAllowance).toBe(102.07);
    expect(day2Under.remainingToday).toBe(102.07);

    // Spent 400 on day 1 -> day 2 allowance = (3000 - 400) / 29 = 89.66
    const day2Over = computeDynamicDailyBudget(
      3000,
      [makeExp('2026-11-01', 400)],
      new Date(2026, 10, 2)
    );
    expect(day2Over.dailyAllowance).toBe(89.66);

    // Mid-day spending reduces remainingToday; exceeding today's pace stays within month budget
    const day2Mid = computeDynamicDailyBudget(
      3000,
      [makeExp('2026-11-01', 40), makeExp('2026-11-02', 25)],
      new Date(2026, 10, 2)
    );
    expect(day2Mid.remainingToday).toBe(77.07);
    expect(day2Mid.isMonthOverBudget).toBe(false);

    const day2OverPace = computeDynamicDailyBudget(
      3000,
      [makeExp('2026-11-01', 40), makeExp('2026-11-02', 120)],
      new Date(2026, 10, 2)
    );
    expect(day2OverPace.remainingToday).toBe(-17.93);
    expect(day2OverPace.isMonthOverBudget).toBe(false);

    // Last day of month & over monthly budget
    const lastDay = computeDynamicDailyBudget(
      3000,
      [makeExp('2026-11-15', 2900)],
      new Date(2026, 10, 30)
    );
    expect(lastDay.remainingDays).toBe(1);
    expect(lastDay.dailyAllowance).toBe(100);

    const overBudget = computeDynamicDailyBudget(
      3000,
      [makeExp('2026-11-15', 3100)],
      new Date(2026, 10, 30)
    );
    expect(overBudget.dailyAllowance).toBe(0);
    expect(overBudget.remainingToday).toBe(0);
    expect(overBudget.isMonthOverBudget).toBe(true);
  });

  it('returns null deltaPercent when previousTotal is 0 and handles empty custom dates safely', () => {
    const range = getPeriodRange('custom', new Date(2026, 10, 15), '', '');
    expect(range.startDate).toBe('2026-11-01');
    expect(range.endDate).toBe('2026-11-15');

    const kpis = computeKPIs([SAMPLE_EXPENSES[0]], [], range);
    expect(kpis.previousTotal).toBe(0);
    expect(kpis.deltaPercent).toBeNull();
  });
});

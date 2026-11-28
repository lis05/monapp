import type { Budget, Category, Expense, Shop } from '../types';
import { formatLocalDate, roundCurrency } from '../db/database';

export type StatsPeriod = 'day' | 'week' | 'month' | 'year' | 'all' | 'custom';

export interface DateRange {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  label: string;
}

function isValidIsoDate(str?: string): str is string {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function parseLocalDate(dateStr: string): Date {
  if (!isValidIsoDate(dateStr)) return new Date();
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  return copy;
}

export function getPeriodRange(
  period: StatsPeriod,
  anchorDate: Date = new Date(),
  customStart?: string,
  customEnd?: string
): DateRange {
  const y = anchorDate.getFullYear();
  const m = anchorDate.getMonth();
  const d = anchorDate.getDate();

  if (period === 'day') {
    const s = formatLocalDate(anchorDate);
    return {
      startDate: s,
      endDate: s,
      label: anchorDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
    };
  }

  if (period === 'week') {
    // Monday-start week
    const dayOfWeek = (anchorDate.getDay() + 6) % 7;
    const monday = addDays(anchorDate, -dayOfWeek);
    const sunday = addDays(monday, 6);
    const fmt = (dt: Date) => dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return {
      startDate: formatLocalDate(monday),
      endDate: formatLocalDate(sunday),
      label: `${fmt(monday)} – ${fmt(sunday)}`,
    };
  }

  if (period === 'month') {
    const start = new Date(y, m, 1);
    const end = new Date(y, m + 1, 0);
    return {
      startDate: formatLocalDate(start),
      endDate: formatLocalDate(end),
      label: anchorDate.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
    };
  }

  if (period === 'year') {
    const start = new Date(y, 0, 1);
    const end = new Date(y, 11, 31);
    return {
      startDate: formatLocalDate(start),
      endDate: formatLocalDate(end),
      label: String(y),
    };
  }

  if (period === 'custom') {
    const s = isValidIsoDate(customStart) ? customStart : formatLocalDate(new Date(y, m, 1));
    const e = isValidIsoDate(customEnd) ? customEnd : formatLocalDate(new Date(y, m, d));
    const [startDate, endDate] = s <= e ? [s, e] : [e, s];
    return {
      startDate,
      endDate,
      label: `${startDate} → ${endDate}`,
    };
  }

  // 'all'
  return {
    startDate: '1970-01-01',
    endDate: '2999-12-31',
    label: 'All Time',
  };
}

export function shiftAnchorDate(period: StatsPeriod, anchor: Date, direction: -1 | 1): Date {
  if (period === 'day') return addDays(anchor, direction);
  if (period === 'week') return addDays(anchor, direction * 7);
  if (period === 'month') return new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1);
  if (period === 'year') return new Date(anchor.getFullYear() + direction, anchor.getMonth(), 1);
  return anchor;
}

export function getPreviousPeriodRange(period: StatsPeriod, range: DateRange): DateRange | null {
  if (period === 'all') return null;
  const start = parseLocalDate(range.startDate);
  const end = parseLocalDate(range.endDate);

  if (period === 'month') {
    const prevStart = new Date(start.getFullYear(), start.getMonth() - 1, 1);
    const prevEnd = new Date(start.getFullYear(), start.getMonth(), 0);
    return { startDate: formatLocalDate(prevStart), endDate: formatLocalDate(prevEnd), label: 'Previous month' };
  }
  if (period === 'year') {
    const prevStart = new Date(start.getFullYear() - 1, 0, 1);
    const prevEnd = new Date(start.getFullYear() - 1, 11, 31);
    return { startDate: formatLocalDate(prevStart), endDate: formatLocalDate(prevEnd), label: 'Previous year' };
  }

  const diffDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
  const prevEnd = addDays(start, -1);
  const prevStart = addDays(prevEnd, -(diffDays - 1));
  return { startDate: formatLocalDate(prevStart), endDate: formatLocalDate(prevEnd), label: 'Previous period' };
}

export function filterExpensesByRange(expenses: Expense[], range: DateRange): Expense[] {
  return expenses.filter((e) => e.date >= range.startDate && e.date <= range.endDate);
}

export interface StatsKPIs {
  totalSpent: number;
  previousTotal: number | null;
  deltaPercent: number | null;
  dailyAverage: number;
  purchaseCount: number;
  avgPerPurchase: number;
}

export function computeKPIs(
  currentExpenses: Expense[],
  previousExpenses: Expense[] | null,
  range: DateRange
): StatsKPIs {
  const totalSpent = roundCurrency(currentExpenses.reduce((sum, e) => sum + e.totalAmount, 0));
  const purchaseCount = currentExpenses.length;
  const avgPerPurchase = purchaseCount > 0 ? roundCurrency(totalSpent / purchaseCount) : 0;

  let dayCount = 1;
  if (range.startDate === '1970-01-01') {
    if (currentExpenses.length > 0) {
      const dates = currentExpenses.map((e) => e.date).sort();
      const first = parseLocalDate(dates[0]);
      const last = parseLocalDate(dates[dates.length - 1]);
      dayCount = Math.max(1, Math.round((last.getTime() - first.getTime()) / 86400000) + 1);
    }
  } else {
    const start = parseLocalDate(range.startDate);
    const end = parseLocalDate(range.endDate);
    dayCount = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
  }
  const dailyAverage = roundCurrency(totalSpent / dayCount);

  let previousTotal: number | null = null;
  let deltaPercent: number | null = null;
  if (previousExpenses !== null) {
    previousTotal = roundCurrency(previousExpenses.reduce((sum, e) => sum + e.totalAmount, 0));
    if (previousTotal > 0) {
      deltaPercent = Math.round(((totalSpent - previousTotal) / previousTotal) * 100);
    } else {
      deltaPercent = null;
    }
  }

  return { totalSpent, previousTotal, deltaPercent, dailyAverage, purchaseCount, avgPerPurchase };
}

export interface TimeBucketPoint {
  key: string;
  label: string;
  total: number;
}

export function buildTimeSeries(
  expenses: Expense[],
  period: StatsPeriod,
  range: DateRange
): TimeBucketPoint[] {
  if (period === 'day') {
    const buckets = new Map<number, number>();
    for (let h = 0; h < 24; h++) buckets.set(h, 0);
    for (const e of expenses) {
      const h = new Date(e.timestamp).getHours();
      buckets.set(h, roundCurrency((buckets.get(h) ?? 0) + e.totalAmount));
    }
    return Array.from(buckets.entries())
      .filter(([h, val]) => val > 0 || h % 4 === 0)
      .map(([h, total]) => ({
        key: String(h),
        label: `${String(h).padStart(2, '0')}:00`,
        total,
      }));
  }

  const start = parseLocalDate(range.startDate);
  const end = parseLocalDate(range.endDate);
  const diffDays = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;

  if (period === 'year' || period === 'all' || diffDays > 62) {
    const monthly = new Map<string, number>();
    if (period === 'year') {
      const yr = start.getFullYear();
      for (let m = 0; m < 12; m++) {
        monthly.set(`${yr}-${String(m + 1).padStart(2, '0')}`, 0);
      }
    }
    for (const e of expenses) {
      const ym = e.date.slice(0, 7);
      monthly.set(ym, roundCurrency((monthly.get(ym) ?? 0) + e.totalAmount));
    }
    return Array.from(monthly.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ym, total]) => {
        const [y, m] = ym.split('-').map(Number);
        const dt = new Date(y, (m || 1) - 1, 1);
        return {
          key: ym,
          label: dt.toLocaleDateString('en-GB', { month: 'short', year: period === 'all' ? '2-digit' : undefined }),
          total,
        };
      });
  }

  // Daily buckets
  const daily = new Map<string, number>();
  for (let i = 0; i < diffDays; i++) {
    const dStr = formatLocalDate(addDays(start, i));
    daily.set(dStr, 0);
  }
  for (const e of expenses) {
    daily.set(e.date, roundCurrency((daily.get(e.date) ?? 0) + e.totalAmount));
  }
  return Array.from(daily.entries()).map(([dateStr, total]) => {
    const dt = parseLocalDate(dateStr);
    const label =
      diffDays <= 7
        ? dt.toLocaleDateString('en-GB', { weekday: 'short' })
        : dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return { key: dateStr, label, total };
  });
}

export interface CategoryBreakdownItem {
  categoryId: string;
  name: string;
  color: string;
  icon: string;
  total: number;
  sharePercent: number;
  count: number;
}

export function buildCategoryBreakdown(
  expenses: Expense[],
  categories: Category[]
): CategoryBreakdownItem[] {
  const grandTotal = roundCurrency(expenses.reduce((s, e) => s + e.totalAmount, 0));
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const agg = new Map<string, { total: number; count: number }>();

  for (const e of expenses) {
    const catId = e.categoryId || 'other';
    const entry = agg.get(catId) ?? { total: 0, count: 0 };
    entry.total = roundCurrency(entry.total + e.totalAmount);
    entry.count += 1;
    agg.set(catId, entry);
  }

  return Array.from(agg.entries())
    .map(([categoryId, data]) => {
      const cat = catMap.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? categoryId,
        color: cat?.color ?? '#71717a',
        icon: cat?.icon ?? 'Package',
        total: data.total,
        sharePercent: grandTotal > 0 ? Math.round((data.total / grandTotal) * 100) : 0,
        count: data.count,
      };
    })
    .sort((a, b) => b.total - a.total);
}

export interface ShopBreakdownItem {
  shopId: string;
  name: string;
  color: string;
  total: number;
  count: number;
  sharePercent: number;
}

export function buildShopBreakdown(expenses: Expense[], shops: Shop[]): ShopBreakdownItem[] {
  const grandTotal = roundCurrency(expenses.reduce((s, e) => s + e.totalAmount, 0));
  const shopMap = new Map(shops.map((s) => [s.id, s]));
  const agg = new Map<string, { total: number; count: number }>();

  for (const e of expenses) {
    const key = e.shopId || '__none__';
    const curr = agg.get(key) ?? { total: 0, count: 0 };
    curr.total = roundCurrency(curr.total + e.totalAmount);
    curr.count += 1;
    agg.set(key, curr);
  }

  return Array.from(agg.entries())
    .map(([shopId, data]) => {
      const shop = shopMap.get(shopId);
      return {
        shopId,
        name: shop?.name ?? 'No Shop / Other',
        color: shop?.color ?? '#71717a',
        total: data.total,
        count: data.count,
        sharePercent: grandTotal > 0 ? Math.round((data.total / grandTotal) * 100) : 0,
      };
    })
    .sort((a, b) => b.total - a.total);
}

export interface TopProductItem {
  key: string;
  title: string;
  total: number;
  totalQuantity: number;
  unit: string;
  count: number;
}

export function buildTopProducts(expenses: Expense[], limit = 10): TopProductItem[] {
  const agg = new Map<string, TopProductItem>();
  for (const e of expenses) {
    const key = e.productId || `title:${e.title.toLowerCase()}`;
    const existing = agg.get(key);
    if (existing) {
      existing.total = roundCurrency(existing.total + e.totalAmount);
      existing.totalQuantity = roundCurrency(existing.totalQuantity + e.quantity);
      existing.count += 1;
    } else {
      agg.set(key, {
        key,
        title: e.title,
        total: e.totalAmount,
        totalQuantity: e.quantity,
        unit: e.unit,
        count: 1,
      });
    }
  }
  return Array.from(agg.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);
}

export interface BudgetStatus {
  budget: Budget;
  name: string;
  color: string;
  spent: number;
  percent: number;
}

export function computeMonthlyBudgetStatuses(
  budgets: Budget[],
  allExpenses: Expense[],
  categories: Category[],
  referenceDate: Date = new Date()
): BudgetStatus[] {
  const monthRange = getPeriodRange('month', referenceDate);
  const monthExpenses = filterExpensesByRange(allExpenses, monthRange);
  const catMap = new Map(categories.map((c) => [c.id, c]));

  return budgets
    .filter((b) => b.active)
    .map((budget) => {
      const isOverall = budget.categoryId === '__overall__';
      const spent = roundCurrency(
        monthExpenses
          .filter((e) => isOverall || e.categoryId === budget.categoryId)
          .reduce((s, e) => s + e.totalAmount, 0)
      );
      const percent = budget.monthlyLimit > 0 ? Math.round((spent / budget.monthlyLimit) * 100) : 0;
      const cat = catMap.get(budget.categoryId);
      return {
        budget,
        name: isOverall ? 'Overall Monthly Budget' : cat?.name ?? budget.categoryId,
        color: isOverall ? '#10b981' : cat?.color ?? '#6366f1',
        spent,
        percent,
      };
    });
}

export interface DynamicDailyBudget {
  dailyAllowance: number;
  remainingToday: number;
  spentToday: number;
  remainingDays: number;
  isMonthOverBudget: boolean;
}

export function computeDynamicDailyBudget(
  monthlyLimit: number,
  allExpenses: Expense[],
  referenceDate: Date = new Date()
): DynamicDailyBudget {
  const todayStr = formatLocalDate(referenceDate);
  const monthRange = getPeriodRange('month', referenceDate);
  const monthExpenses = filterExpensesByRange(allExpenses, monthRange);

  const spentToday = roundCurrency(
    monthExpenses
      .filter((e) => e.date === todayStr)
      .reduce((sum, e) => sum + e.totalAmount, 0)
  );

  const spentOtherDays = roundCurrency(
    monthExpenses
      .filter((e) => e.date !== todayStr)
      .reduce((sum, e) => sum + e.totalAmount, 0)
  );

  const daysInMonth = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth() + 1,
    0
  ).getDate();
  const remainingDays = Math.max(1, daysInMonth - referenceDate.getDate() + 1);

  const remainingBeforeToday = roundCurrency(monthlyLimit - spentOtherDays);
  const dailyAllowance =
    remainingBeforeToday > 0 ? roundCurrency(remainingBeforeToday / remainingDays) : 0;
  const remainingToday = roundCurrency(dailyAllowance - spentToday);
  const isMonthOverBudget = roundCurrency(spentOtherDays + spentToday) > monthlyLimit;

  return {
    dailyAllowance,
    remainingToday,
    spentToday,
    remainingDays,
    isMonthOverBudget,
  };
}

import { useLiveQuery } from 'dexie-react-hooks';
import {
  ChevronDown,
  ChevronRight,
  PlusCircle,
  Receipt,
  ScanBarcode,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CategoryIcon } from '../components/common/CategoryIcon';
import { db, deleteTripWithExpenses, formatLocalDate, roundCurrency } from '../db/database';
import {
  computeDynamicDailyBudget,
  computeKPIs,
  computeMonthlyBudgetStatuses,
  filterExpensesByRange,
  getPeriodRange,
  getPreviousPeriodRange,
} from '../services/stats';
import type { Expense, Trip } from '../types';

interface HomePageProps {
  currency: string;
  basketCount: number;
  basketTotal: number;
  basketShopName?: string;
  onOpenScanner: () => void;
  onOpenQuickExpense: () => void;
  onOpenBasket: () => void;
  onOpenNewProduct: () => void;
  onSelectExpense: (expense: Expense) => void;
  onNotify: (msg: string) => void;
}

export function HomePage({
  currency,
  basketCount,
  basketTotal,
  basketShopName,
  onOpenScanner,
  onOpenQuickExpense,
  onOpenBasket,
  onOpenNewProduct,
  onSelectExpense,
  onNotify,
}: HomePageProps) {
  const expenses = useLiveQuery(() => db.expenses.orderBy('timestamp').reverse().toArray(), [], []);
  const trips = useLiveQuery(() => db.trips.toArray(), [], []);
  const shops = useLiveQuery(() => db.shops.toArray(), [], []);
  const categories = useLiveQuery(() => db.categories.toArray(), [], []);
  const budgets = useLiveQuery(() => db.budgets.toArray(), [], []);

  const [expandedTrips, setExpandedTrips] = useState<Set<string>>(new Set());

  const shopMap = useMemo(() => new Map(shops.map((s) => [s.id, s])), [shops]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const tripMap = useMemo(() => new Map(trips.map((t) => [t.id, t])), [trips]);

  const now = new Date();
  const todayStr = formatLocalDate(now);
  const yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayStr = formatLocalDate(yesterdayDate);

  const summary = useMemo(() => {
    const dayRange = getPeriodRange('day', now);
    const weekRange = getPeriodRange('week', now);
    const monthRange = getPeriodRange('month', now);
    const prevMonthRange = getPreviousPeriodRange('month', monthRange)!;

    const todayTotal = roundCurrency(
      filterExpensesByRange(expenses, dayRange).reduce((s, e) => s + e.totalAmount, 0)
    );
    const weekTotal = roundCurrency(
      filterExpensesByRange(expenses, weekRange).reduce((s, e) => s + e.totalAmount, 0)
    );
    const monthExpenses = filterExpensesByRange(expenses, monthRange);
    const prevMonthExpenses = filterExpensesByRange(expenses, prevMonthRange);
    const monthKPI = computeKPIs(monthExpenses, prevMonthExpenses, monthRange);

    return { todayTotal, weekTotal, monthKPI };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expenses, todayStr]);

  const overallBudget = useMemo(() => {
    const statuses = computeMonthlyBudgetStatuses(budgets, expenses, categories, now);
    return statuses.find((s) => s.budget.categoryId === '__overall__') ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [budgets, expenses, categories]);

  const dailyBudget = useMemo(() => {
    if (!overallBudget) return null;
    return computeDynamicDailyBudget(overallBudget.budget.monthlyLimit, expenses, now);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overallBudget, expenses, todayStr]);

  // Group recent activity by date, collapsing trip items under their tripId
  const groupedDays = useMemo(() => {
    const days = new Map<
      string,
      Array<{ kind: 'trip'; trip: Trip; items: Expense[] } | { kind: 'expense'; expense: Expense }>
    >();
    const seenTrips = new Set<string>();

    for (const exp of expenses.slice(0, 80)) {
      if (!days.has(exp.date)) days.set(exp.date, []);
      const list = days.get(exp.date)!;

      if (exp.tripId) {
        if (seenTrips.has(exp.tripId)) continue;
        seenTrips.add(exp.tripId);
        const trip = tripMap.get(exp.tripId);
        const items = expenses.filter((x) => x.tripId === exp.tripId);
        if (trip) {
          list.push({ kind: 'trip', trip, items });
          continue;
        }
      }
      list.push({ kind: 'expense', expense: exp });
    }

    return Array.from(days.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [expenses, tripMap]);

  const formatDayHeader = (dateStr: string) => {
    if (dateStr === todayStr) return 'Today';
    if (dateStr === yesterdayStr) return 'Yesterday';
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  };

  const toggleTrip = (tripId: string) => {
    setExpandedTrips((prev) => {
      const next = new Set(prev);
      if (next.has(tripId)) next.delete(tripId);
      else next.add(tripId);
      return next;
    });
  };

  return (
    <div className="space-y-5">
      {/* Spending Summary Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Today</p>
          <p className="text-base sm:text-lg font-bold mt-1 tabular-nums">
            {summary.todayTotal.toFixed(2)} <span className="text-xs font-medium">{currency}</span>
          </p>
          {dailyBudget && (
            <p
              title={`Today's allowance: ${dailyBudget.dailyAllowance.toFixed(2)} ${currency} (${dailyBudget.remainingDays}d left in month)`}
              className={`text-[11px] font-medium mt-0.5 tabular-nums ${
                dailyBudget.isMonthOverBudget && dailyBudget.remainingToday <= 0
                  ? 'text-rose-500'
                  : dailyBudget.remainingToday >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-500'
              }`}
            >
              {dailyBudget.remainingToday >= 0
                ? `${dailyBudget.remainingToday.toFixed(2)} ${currency} left`
                : `${Math.abs(dailyBudget.remainingToday).toFixed(2)} ${currency} over`}
            </p>
          )}
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">This Week</p>
          <p className="text-base sm:text-lg font-bold mt-1 tabular-nums">
            {summary.weekTotal.toFixed(2)} <span className="text-xs font-medium">{currency}</span>
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">This Month</p>
            {summary.monthKPI.deltaPercent !== null && (
              <span
                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                  summary.monthKPI.deltaPercent > 0
                    ? 'bg-rose-500/15 text-rose-500'
                    : 'bg-emerald-500/15 text-emerald-500'
                }`}
              >
                {summary.monthKPI.deltaPercent > 0 ? '+' : ''}
                {summary.monthKPI.deltaPercent}%
              </span>
            )}
          </div>
          <p className="text-base sm:text-lg font-bold mt-1 tabular-nums">
            {summary.monthKPI.totalSpent.toFixed(2)}{' '}
            <span className="text-xs font-medium">{currency}</span>
          </p>
        </div>
      </div>

      {/* Monthly Budget Bar */}
      {overallBudget && (
        <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-zinc-600 dark:text-zinc-300">
              Monthly Budget
            </span>
            <span className="font-semibold tabular-nums">
              {overallBudget.spent.toFixed(0)} / {overallBudget.budget.monthlyLimit.toFixed(0)}{' '}
              {currency} ({overallBudget.percent}%)
            </span>
          </div>
          <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                overallBudget.percent >= 100
                  ? 'bg-rose-500'
                  : overallBudget.percent >= 75
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(100, overallBudget.percent)}%` }}
            />
          </div>
        </div>
      )}

      {/* Active Basket Banner */}
      {basketCount > 0 && (
        <button
          type="button"
          onClick={onOpenBasket}
          className="w-full p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/35 flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                Active Shopping Basket ({basketCount} items)
              </p>
              <p className="text-xs text-emerald-600/80 dark:text-emerald-400/80">
                {basketShopName ? `${basketShopName} · ` : ''}Tap to review & save trip
              </p>
            </div>
          </div>
          <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {basketTotal.toFixed(2)} {currency}
          </span>
        </button>
      )}

      {/* Quick Actions */}
      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={onOpenScanner}
          className="p-3 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white flex flex-col items-center gap-1.5 shadow-sm transition-colors"
        >
          <ScanBarcode className="w-5 h-5" />
          <span className="text-[11px] font-semibold">Scan</span>
        </button>
        <button
          type="button"
          onClick={onOpenQuickExpense}
          className="p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/50 flex flex-col items-center gap-1.5 transition-colors"
        >
          <PlusCircle className="w-5 h-5 text-emerald-500" />
          <span className="text-[11px] font-semibold">Quick Spend</span>
        </button>
        <button
          type="button"
          onClick={onOpenBasket}
          className="p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/50 flex flex-col items-center gap-1.5 transition-colors"
        >
          <ShoppingBag className="w-5 h-5 text-indigo-400" />
          <span className="text-[11px] font-semibold">Basket</span>
        </button>
        <button
          type="button"
          onClick={onOpenNewProduct}
          className="p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/50 flex flex-col items-center gap-1.5 transition-colors"
        >
          <Sparkles className="w-5 h-5 text-amber-400" />
          <span className="text-[11px] font-semibold">Custom Item</span>
        </button>
      </div>

      {/* Recent Activity */}
      <div className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          Recent Activity
        </h3>

        {groupedDays.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-center space-y-2">
            <Receipt className="w-8 h-8 text-zinc-400 mx-auto" />
            <p className="text-sm font-medium text-zinc-600 dark:text-zinc-300">
              No spending logged yet
            </p>
            <p className="text-xs text-zinc-400">
              Scan a barcode or tap Quick Spend to start tracking your finances.
            </p>
          </div>
        ) : (
          groupedDays.map(([dateStr, entries]) => {
            const daySum = roundCurrency(
              entries.reduce(
                (s, entry) =>
                  s + (entry.kind === 'trip' ? entry.trip.totalAmount : entry.expense.totalAmount),
                0
              )
            );
            return (
              <div key={dateStr} className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    {formatDayHeader(dateStr)}
                  </span>
                  <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {daySum.toFixed(2)} {currency}
                  </span>
                </div>

                <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
                  {entries.map((entry) => {
                    if (entry.kind === 'trip') {
                      const { trip, items } = entry;
                      const shop = trip.shopId ? shopMap.get(trip.shopId) : undefined;
                      const isExpanded = expandedTrips.has(trip.id);
                      return (
                        <div key={trip.id}>
                          <div className="px-3.5 py-3 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => toggleTrip(trip.id)}
                              className="flex-1 flex items-center gap-3 text-left min-w-0"
                            >
                              <div className="w-9 h-9 rounded-xl bg-indigo-500/15 flex items-center justify-center shrink-0">
                                <Receipt className="w-4 h-4 text-indigo-400" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-sm font-semibold truncate">
                                    {shop ? `${shop.name} Trip` : 'Shopping Trip'}
                                  </span>
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
                                  )}
                                </div>
                                <p className="text-xs text-zinc-500">
                                  {items.length} items{trip.note ? ` · ${trip.note}` : ''}
                                </p>
                              </div>
                            </button>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-sm font-bold tabular-nums">
                                {trip.totalAmount.toFixed(2)} {currency}
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteTripWithExpenses(trip.id);
                                  onNotify('Trip deleted');
                                }}
                                className="p-1 text-zinc-400 hover:text-rose-500"
                                aria-label="Delete trip"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          {isExpanded && (
                            <div className="bg-zinc-50 dark:bg-zinc-950/60 border-t border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                              {items.map((item) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => onSelectExpense(item)}
                                  className="w-full px-4 py-2 pl-14 flex items-center justify-between text-left hover:bg-zinc-100 dark:hover:bg-zinc-900 text-xs"
                                >
                                  <span className="truncate pr-2">
                                    {item.title}{' '}
                                    <span className="text-zinc-400">
                                      ({item.quantity} {item.unit})
                                    </span>
                                  </span>
                                  <span className="font-semibold tabular-nums shrink-0">
                                    {item.totalAmount.toFixed(2)} {currency}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    }

                    const exp = entry.expense;
                    const cat = catMap.get(exp.categoryId);
                    const shop = exp.shopId ? shopMap.get(exp.shopId) : undefined;
                    return (
                      <button
                        key={exp.id}
                        type="button"
                        onClick={() => onSelectExpense(exp)}
                        className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                            style={{ backgroundColor: `${cat?.color ?? '#71717a'}20` }}
                          >
                            <CategoryIcon
                              name={cat?.icon}
                              color={cat?.color ?? '#71717a'}
                              className="w-4 h-4"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{exp.title}</p>
                            <p className="text-xs text-zinc-500 truncate">
                              {cat?.name ?? 'Other'}
                              {shop ? ` · ${shop.name}` : ''}
                              {exp.quantity !== 1 ? ` · ${exp.quantity} ${exp.unit}` : ''}
                            </p>
                          </div>
                        </div>
                        <span className="text-sm font-semibold tabular-nums shrink-0">
                          {exp.totalAmount.toFixed(2)} {currency}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

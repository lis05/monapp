import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CategoryIcon } from '../components/common/CategoryIcon';
import { BudgetModal } from '../components/stats/BudgetModal';
import { CategoryDrilldown } from '../components/stats/CategoryDrilldown';
import { db, formatLocalDate } from '../db/database';
import {
  buildCategoryBreakdown,
  buildShopBreakdown,
  buildTimeSeries,
  buildTopProducts,
  computeKPIs,
  computeMonthlyBudgetStatuses,
  filterExpensesByRange,
  getPeriodRange,
  getPreviousPeriodRange,
  shiftAnchorDate,
  type StatsPeriod,
} from '../services/stats';
import type { Budget, Expense } from '../types';

interface StatsPageProps {
  currency: string;
  onSelectExpense: (expense: Expense) => void;
  onNotify: (msg: string) => void;
}

const PERIODS: Array<{ key: StatsPeriod; label: string }> = [
  { key: 'day', label: 'Day' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'year', label: 'Year' },
  { key: 'all', label: 'All' },
  { key: 'custom', label: 'Custom' },
];

export function StatsPage({ currency, onSelectExpense, onNotify }: StatsPageProps) {
  const expenses = useLiveQuery(() => db.expenses.toArray(), [], []);
  const categories = useLiveQuery(() => db.categories.toArray(), [], []);
  const shops = useLiveQuery(() => db.shops.toArray(), [], []);
  const budgets = useLiveQuery(() => db.budgets.toArray(), [], []);

  const [period, setPeriod] = useState<StatsPeriod>('month');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date();
    return formatLocalDate(new Date(d.getFullYear(), d.getMonth(), 1));
  });
  const [customEnd, setCustomEnd] = useState<string>(() => formatLocalDate());
  const [drillCategoryId, setDrillCategoryId] = useState<string | null>(null);
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);

  const range = useMemo(
    () => getPeriodRange(period, anchorDate, customStart, customEnd),
    [period, anchorDate, customStart, customEnd]
  );

  const prevRange = useMemo(() => getPreviousPeriodRange(period, range), [period, range]);

  const currentExpenses = useMemo(
    () => filterExpensesByRange(expenses, range),
    [expenses, range]
  );

  const previousExpenses = useMemo(
    () => (prevRange ? filterExpensesByRange(expenses, prevRange) : null),
    [expenses, prevRange]
  );

  const kpis = useMemo(
    () => computeKPIs(currentExpenses, previousExpenses, range),
    [currentExpenses, previousExpenses, range]
  );

  const timeSeries = useMemo(
    () => buildTimeSeries(currentExpenses, period, range),
    [currentExpenses, period, range]
  );

  const categoryBreakdown = useMemo(
    () => buildCategoryBreakdown(currentExpenses, categories),
    [currentExpenses, categories]
  );

  const shopBreakdown = useMemo(
    () => buildShopBreakdown(currentExpenses, shops),
    [currentExpenses, shops]
  );

  const topProducts = useMemo(() => buildTopProducts(currentExpenses, 8), [currentExpenses]);

  const budgetStatuses = useMemo(
    () => computeMonthlyBudgetStatuses(budgets, expenses, categories),
    [budgets, expenses, categories]
  );

  const drillCategory = useMemo(
    () => categoryBreakdown.find((c) => c.categoryId === drillCategoryId) ?? null,
    [categoryBreakdown, drillCategoryId]
  );

  return (
    <div className="space-y-5">
      {/* Period Selector */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-6 gap-1 p-1 rounded-2xl bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => {
                setPeriod(p.key);
                setDrillCategoryId(null);
              }}
              className={`py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                period === p.key
                  ? 'bg-emerald-500 text-white shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {period === 'custom' ? (
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
            />
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
            />
          </div>
        ) : period !== 'all' ? (
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setAnchorDate((d) => shiftAnchorDate(period, d, -1))}
              className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
              aria-label="Previous period"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-semibold">{range.label}</span>
            <button
              type="button"
              onClick={() => setAnchorDate((d) => shiftAnchorDate(period, d, 1))}
              className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
              aria-label="Next period"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        ) : null}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-zinc-500">Total Spent</span>
            {kpis.deltaPercent !== null && (
              <span
                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                  kpis.deltaPercent > 0
                    ? 'bg-rose-500/15 text-rose-500'
                    : 'bg-emerald-500/15 text-emerald-500'
                }`}
              >
                {kpis.deltaPercent > 0 ? '+' : ''}
                {kpis.deltaPercent}%
              </span>
            )}
          </div>
          <p className="text-lg font-bold mt-1 tabular-nums">
            {kpis.totalSpent.toFixed(2)} {currency}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          <span className="text-[11px] text-zinc-500">Daily Avg</span>
          <p className="text-lg font-bold mt-1 tabular-nums">
            {kpis.dailyAverage.toFixed(2)} {currency}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          <span className="text-[11px] text-zinc-500">Purchases</span>
          <p className="text-lg font-bold mt-1 tabular-nums">{kpis.purchaseCount}</p>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          <span className="text-[11px] text-zinc-500">Avg / Item</span>
          <p className="text-lg font-bold mt-1 tabular-nums">
            {kpis.avgPerPurchase.toFixed(2)} {currency}
          </p>
        </div>
      </div>

      {/* Spending Over Time */}
      <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
        <h3 className="text-sm font-semibold">Spending Over Time</h3>
        <div className="h-52 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={timeSeries} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#71717a' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 10, fill: '#71717a' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(16, 185, 129, 0.1)' }}
                contentStyle={{
                  backgroundColor: '#18181b',
                  borderColor: '#27272a',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: '#f4f4f5',
                }}
                formatter={(val: number) => [`${val.toFixed(2)} ${currency}`, 'Spent']}
              />
              <Bar dataKey="total" fill="#10b981" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2-Level Category Breakdown */}
      <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
        <h3 className="text-sm font-semibold">Spending by Category</h3>

        {drillCategory ? (
          <CategoryDrilldown
            category={drillCategory}
            expenses={currentExpenses}
            shops={shops}
            currency={currency}
            onBack={() => setDrillCategoryId(null)}
            onSelectExpense={onSelectExpense}
          />
        ) : categoryBreakdown.length === 0 ? (
          <p className="text-xs text-zinc-500 py-4 text-center">No spending in this period.</p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4 items-center">
            <div className="h-48 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryBreakdown}
                    dataKey="total"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={2}
                  >
                    {categoryBreakdown.map((entry) => (
                      <Cell key={entry.categoryId} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#18181b',
                      borderColor: '#27272a',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#f4f4f5',
                    }}
                    formatter={(val: number) => [`${val.toFixed(2)} ${currency}`, 'Spent']}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2">
              {categoryBreakdown.map((c) => (
                <button
                  key={c.categoryId}
                  type="button"
                  onClick={() => setDrillCategoryId(c.categoryId)}
                  className="w-full text-left p-2 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium">
                      <CategoryIcon name={c.icon} color={c.color} className="w-3.5 h-3.5" />
                      {c.name}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {c.total.toFixed(2)} {currency}{' '}
                      <span className="text-zinc-400 font-normal">({c.sharePercent}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${c.sharePercent}%`, backgroundColor: c.color }}
                    />
                  </div>
                </button>
              ))}
              <p className="text-[11px] text-zinc-400 text-center pt-1">
                Tap any category to view transactions
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Spending by Shop */}
      {shopBreakdown.length > 0 && (
        <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
          <h3 className="text-sm font-semibold">Spending by Shop</h3>
          <div className="space-y-2.5">
            {shopBreakdown.map((s) => (
              <div key={s.shopId} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-medium">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    {s.name}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {s.total.toFixed(2)} {currency}{' '}
                    <span className="text-zinc-400 font-normal">({s.sharePercent}%)</span>
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${s.sharePercent}%`, backgroundColor: s.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top Products */}
      {topProducts.length > 0 && (
        <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
          <h3 className="text-sm font-semibold">Top Purchased Items</h3>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {topProducts.map((tp, idx) => (
              <div key={tp.key} className="py-2 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-5 text-zinc-400 font-semibold">#{idx + 1}</span>
                  <div className="min-w-0">
                    <p className="font-medium truncate">{tp.title}</p>
                    <p className="text-[11px] text-zinc-500">
                      {tp.count}× · {tp.totalQuantity} {tp.unit}
                    </p>
                  </div>
                </div>
                <span className="font-semibold tabular-nums shrink-0">
                  {tp.total.toFixed(2)} {currency}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Monthly Budgets */}
      <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold">Monthly Budgets</h3>
            <p className="text-[11px] text-zinc-500">Tracked against current calendar month</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingBudget(null);
              setBudgetModalOpen(true);
            }}
            className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Budget
          </button>
        </div>

        {budgetStatuses.length === 0 ? (
          <p className="text-xs text-zinc-500 py-2">No monthly budgets configured yet.</p>
        ) : (
          <div className="space-y-2.5">
            {budgetStatuses.map((bs) => (
              <button
                key={bs.budget.id}
                type="button"
                onClick={() => {
                  setEditingBudget(bs.budget);
                  setBudgetModalOpen(true);
                }}
                className="w-full text-left p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">{bs.name}</span>
                  <span className="tabular-nums font-medium">
                    {bs.spent.toFixed(0)} / {bs.budget.monthlyLimit.toFixed(0)} {currency} (
                    {bs.percent}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      bs.percent >= 100
                        ? 'bg-rose-500'
                        : bs.percent >= 75
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, bs.percent)}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <BudgetModal
        open={budgetModalOpen}
        onClose={() => setBudgetModalOpen(false)}
        editingBudget={editingBudget}
        currency={currency}
        onNotify={onNotify}
      />
    </div>
  );
}

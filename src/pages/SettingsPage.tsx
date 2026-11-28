import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowDown,
  ArrowUp,
  Database,
  Download,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { db, DEFAULT_SETTINGS, generateId, getSettings, hardResetDatabase, updateSetting } from '../db/database';
import { seedDatabaseIfNeeded, seedDemoData } from '../db/seed';
import { useTheme } from '../hooks/useTheme';
import {
  downloadTextFile,
  exportExpensesCsv,
  exportFullBackupJson,
  getBackupFilename,
  importBackupJson,
} from '../services/backup';
import type { Category, Shop, ThemeMode } from '../types';

interface SettingsPageProps {
  onNotify: (msg: string) => void;
}

export function SettingsPage({ onNotify }: SettingsPageProps) {
  const shops = useLiveQuery(() => db.shops.orderBy('sortOrder').toArray(), [], []);
  const categories = useLiveQuery(() => db.categories.orderBy('sortOrder').toArray(), [], []);
  const settings = useLiveQuery(() => getSettings(db), [], DEFAULT_SETTINGS);
  const { theme, setTheme } = useTheme();

  const [newShopName, setNewShopName] = useState('');
  const [newShopColor, setNewShopColor] = useState('#10b981');

  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#10b981');
  const [currencyInput, setCurrencyInput] = useState(settings.currency);

  useEffect(() => {
    setCurrencyInput(settings.currency);
  }, [settings.currency]);

  const [pendingImportJson, setPendingImportJson] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Shop handlers
  const handleAddShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShopName.trim()) return;
    const maxOrder = shops.reduce((m, s) => Math.max(m, s.sortOrder), 0);
    await db.shops.add({
      id: generateId('shop'),
      name: newShopName.trim(),
      color: newShopColor,
      active: true,
      sortOrder: maxOrder + 1,
    });
    setNewShopName('');
    onNotify('Shop added');
  };

  const toggleShopActive = async (shop: Shop) => {
    await db.shops.update(shop.id, { active: !shop.active });
  };

  const moveShop = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= shops.length) return;
    const reordered = [...shops];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    await db.transaction('rw', db.shops, async () => {
      for (let i = 0; i < reordered.length; i++) {
        await db.shops.update(reordered[i].id, { sortOrder: i + 1 });
      }
    });
  };

  const deleteShop = async (shop: Shop) => {
    await db.transaction('rw', db.shops, db.shopPrices, async () => {
      await db.shopPrices.where('shopId').equals(shop.id).delete();
      await db.shops.delete(shop.id);
    });
    onNotify(`Removed ${shop.name}`);
  };

  // Category handlers
  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const maxOrder = categories.reduce((m, c) => Math.max(m, c.sortOrder), 0);
    await db.categories.add({
      id: generateId('cat'),
      name: newCatName.trim(),
      icon: 'Package',
      color: newCatColor,
      sortOrder: maxOrder + 1,
    });
    setNewCatName('');
    onNotify('Category added');
  };

  const handleDeleteCategory = async (cat: Category) => {
    if (cat.id === 'other') {
      onNotify('Default "Other" category cannot be deleted');
      return;
    }
    await db.transaction('rw', db.categories, db.products, db.expenses, db.budgets, async () => {
      await db.categories.delete(cat.id);
      await db.budgets.where('categoryId').equals(cat.id).delete();
      await db.products.where('categoryId').equals(cat.id).modify({ categoryId: 'other' });
      await db.expenses.where('categoryId').equals(cat.id).modify({ categoryId: 'other' });
    });
    onNotify('Category deleted');
  };

  // Backup handlers
  const handleExportJson = async () => {
    const json = await exportFullBackupJson();
    downloadTextFile(getBackupFilename('json'), json, 'application/json');
    onNotify('JSON backup exported');
  };

  const handleExportCsv = async () => {
    const csv = await exportExpensesCsv();
    downloadTextFile(getBackupFilename('csv'), csv, 'text/csv;charset=utf-8');
    onNotify('CSV exported');
  };

  const handleFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setPendingImportJson(text);
    e.target.value = '';
  };

  const runImport = async (mode: 'replace' | 'merge') => {
    if (!pendingImportJson) return;
    try {
      const res = await importBackupJson(pendingImportJson, mode);
      setPendingImportJson(null);
      onNotify(`Imported ${res.importedProducts} products & ${res.importedExpenses} expenses`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid backup file');
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm('Clear all products, prices, expenses, and budgets? Shops & categories will be re-seeded.')) {
      return;
    }
    await db.transaction(
      'rw',
      [db.products, db.shopPrices, db.trips, db.expenses, db.budgets],
      async () => {
        await Promise.all([
          db.products.clear(),
          db.shopPrices.clear(),
          db.trips.clear(),
          db.expenses.clear(),
          db.budgets.clear(),
        ]);
      }
    );
    await seedDatabaseIfNeeded();
    onNotify('All transaction & product data cleared');
  };

  return (
    <div className="space-y-5">
      <h1 className="text-lg font-bold">Settings</h1>

      {/* Preferences */}
      <section className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3.5">
        <h2 className="text-sm font-semibold">Preferences</h2>

        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">Theme</span>
          <div className="flex gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
            {(['dark', 'light', 'system'] as ThemeMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => void setTheme(m)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize ${
                  theme === m
                    ? 'bg-emerald-500 text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">Currency</span>
          <input
            type="text"
            value={currencyInput}
            onChange={(e) => {
              const val = e.target.value;
              setCurrencyInput(val);
              if (val.trim()) {
                void updateSetting('currency', val);
              }
            }}
            onBlur={() => {
              if (!currencyInput.trim()) {
                setCurrencyInput('zł');
                void updateSetting('currency', 'zł');
              }
            }}
            className="w-20 px-2.5 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-center"
          />
        </div>

        <label className="flex items-center justify-between cursor-pointer">
          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">Scan Beep Sound</span>
          <input
            type="checkbox"
            checked={settings.soundEnabled}
            onChange={(e) => void updateSetting('soundEnabled', e.target.checked)}
            className="accent-emerald-500 w-4 h-4"
          />
        </label>

        <label className="flex items-center justify-between cursor-pointer">
          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
            Haptic Vibration on Scan
          </span>
          <input
            type="checkbox"
            checked={settings.hapticsEnabled}
            onChange={(e) => void updateSetting('hapticsEnabled', e.target.checked)}
            className="accent-emerald-500 w-4 h-4"
          />
        </label>
      </section>

      {/* Configured Shops */}
      <section className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Configured Shops</h2>
          <p className="text-[11px] text-zinc-500">
            Toggle active shops or reorder how they appear when scanning
          </p>
        </div>

        <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800">
          {shops.map((shop, idx) => (
            <div key={shop.id} className="px-3 py-2 flex items-center justify-between gap-2">
              <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                <input
                  type="checkbox"
                  checked={shop.active}
                  onChange={() => void toggleShopActive(shop)}
                  className="accent-emerald-500 w-4 h-4"
                />
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: shop.color }}
                />
                <span className={`text-xs font-medium truncate ${!shop.active ? 'opacity-50' : ''}`}>
                  {shop.name}
                </span>
              </label>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void moveShop(idx, -1)}
                  disabled={idx === 0}
                  className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void moveShop(idx, 1)}
                  disabled={idx === shops.length - 1}
                  className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void deleteShop(shop)}
                  className="p-1 text-zinc-400 hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={(e) => void handleAddShop(e)} className="flex gap-2">
          <input
            type="color"
            value={newShopColor}
            onChange={(e) => setNewShopColor(e.target.value)}
            className="w-10 h-9 rounded-xl bg-transparent border border-zinc-200 dark:border-zinc-800 cursor-pointer"
          />
          <input
            type="text"
            value={newShopName}
            onChange={(e) => setNewShopName(e.target.value)}
            placeholder="Add shop (e.g. Aldi, Hebe)..."
            className="flex-1 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </form>
      </section>

      {/* Categories */}
      <section className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
        <h2 className="text-sm font-semibold">Categories</h2>

        <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800">
          {categories.map((cat) => (
            <div key={cat.id} className="px-3 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: cat.color }}
                />
                <span className="text-xs font-medium truncate">{cat.name}</span>
              </div>
              {cat.id !== 'other' && (
                <button
                  type="button"
                  onClick={() => void handleDeleteCategory(cat)}
                  className="p-1 text-zinc-400 hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={(e) => void handleAddCategory(e)} className="flex gap-2">
          <input
            type="color"
            value={newCatColor}
            onChange={(e) => setNewCatColor(e.target.value)}
            className="w-10 h-9 rounded-xl bg-transparent border border-zinc-200 dark:border-zinc-800 cursor-pointer"
          />
          <input
            type="text"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="New category..."
            className="flex-1 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </form>
      </section>

      {/* Data & Backup */}
      <section className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Backup & Data</h2>
            <p className="text-[11px] text-zinc-500">
              Last backup:{' '}
              {settings.lastBackupAt
                ? new Date(settings.lastBackupAt).toLocaleString()
                : 'Never backed up'}
            </p>
          </div>
          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
              db.isOpen()
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-rose-500/15 text-rose-500'
            }`}
          >
            {db.isOpen() ? `DB Connected (v${db.verno})` : 'DB Disconnected'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="py-2.5 px-3 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Backup JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="py-2.5 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Upload className="w-4 h-4" />
            Restore JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleFileChosen(e)}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="py-2.5 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>

        {pendingImportJson && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
            <p className="text-xs font-semibold text-amber-600 dark:text-amber-300">
              Choose how to restore this backup:
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void runImport('merge')}
                className="flex-1 py-2 rounded-lg bg-emerald-500 text-white text-xs font-semibold"
              >
                Merge with Existing
              </button>
              <button
                type="button"
                onClick={() => void runImport('replace')}
                className="flex-1 py-2 rounded-lg bg-rose-500 text-white text-xs font-semibold"
              >
                Replace All Data
              </button>
              <button
                type="button"
                onClick={() => setPendingImportJson(null)}
                className="px-3 py-2 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-xs"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={async () => {
              await seedDemoData();
              onNotify('Sample Polish products & expenses loaded');
            }}
            className="flex-1 py-2.5 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Database className="w-3.5 h-3.5" />
            Load Sample Data
          </button>
          <button
            type="button"
            onClick={() => void handleClearAll()}
            className="py-2.5 px-3 rounded-xl text-rose-500 hover:bg-rose-500/10 text-xs font-semibold"
          >
            Clear All Data
          </button>
          <button
            type="button"
            onClick={async () => {
              if (!window.confirm('Reset and recreate the local database? All local data will be deleted.')) {
                return;
              }
              await hardResetDatabase();
              window.location.reload();
            }}
            className="py-2.5 px-3 rounded-xl bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 text-xs font-semibold"
          >
            Reset DB
          </button>
        </div>
      </section>
    </div>
  );
}

import type { Budget, Category, Expense, Product, SettingRecord, Shop, ShopPrice, Trip } from '../types';
import { db, formatLocalDate, MonAppDatabase, updateSetting } from '../db/database';

export interface MonAppBackupPayload {
  version: 1;
  exportedAt: string;
  data: {
    shops: Shop[];
    categories: Category[];
    products: Product[];
    shopPrices: ShopPrice[];
    trips: Trip[];
    expenses: Expense[];
    budgets: Budget[];
    settings: SettingRecord[];
  };
}

export async function exportFullBackupJson(database: MonAppDatabase = db): Promise<string> {
  const [shops, categories, products, shopPrices, trips, expenses, budgets, settings] =
    await Promise.all([
      database.shops.toArray(),
      database.categories.toArray(),
      database.products.toArray(),
      database.shopPrices.toArray(),
      database.trips.toArray(),
      database.expenses.toArray(),
      database.budgets.toArray(),
      database.settings.toArray(),
    ]);

  const exportedAt = new Date().toISOString();
  await updateSetting('lastBackupAt', exportedAt, database);

  const payload: MonAppBackupPayload = {
    version: 1,
    exportedAt,
    data: {
      shops,
      categories,
      products,
      shopPrices,
      trips,
      expenses,
      budgets,
      settings,
    },
  };

  return JSON.stringify(payload, null, 2);
}

export function validateBackupPayload(raw: unknown): MonAppBackupPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid backup file: expected JSON object.');
  }
  const obj = raw as Partial<MonAppBackupPayload>;
  if (obj.version !== 1 || !obj.data || typeof obj.data !== 'object') {
    throw new Error('Unsupported or corrupted backup format.');
  }
  const requiredArrays: Array<keyof MonAppBackupPayload['data']> = [
    'shops',
    'categories',
    'products',
    'shopPrices',
    'trips',
    'expenses',
    'budgets',
  ];
  for (const key of requiredArrays) {
    if (!Array.isArray(obj.data[key])) {
      throw new Error(`Invalid backup: missing "${key}" array.`);
    }
  }
  return obj as MonAppBackupPayload;
}

export async function importBackupJson(
  jsonText: string,
  mode: 'replace' | 'merge',
  database: MonAppDatabase = db
): Promise<{ importedExpenses: number; importedProducts: number }> {
  const parsed = JSON.parse(jsonText) as unknown;
  const payload = validateBackupPayload(parsed);
  const { shops, categories, products, shopPrices, trips, expenses, budgets, settings } =
    payload.data;

  await database.transaction(
    'rw',
    [
      database.shops,
      database.categories,
      database.products,
      database.shopPrices,
      database.trips,
      database.expenses,
      database.budgets,
      database.settings,
    ],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          database.shops.clear(),
          database.categories.clear(),
          database.products.clear(),
          database.shopPrices.clear(),
          database.trips.clear(),
          database.expenses.clear(),
          database.budgets.clear(),
          database.settings.clear(),
        ]);
      }

      const flatCategories = categories.filter(
        (c) => (c as { parentId?: string | null }).parentId == null
      );
      if (shops.length) await database.shops.bulkPut(shops);
      if (flatCategories.length) await database.categories.bulkPut(flatCategories);
      if (products.length) await database.products.bulkPut(products);
      if (shopPrices.length) {
        if (mode === 'merge') {
          for (const sp of shopPrices) {
            const existing = await database.shopPrices
              .where('[productId+shopId]')
              .equals([sp.productId, sp.shopId])
              .first();
            await database.shopPrices.put(existing ? { ...sp, id: existing.id } : sp);
          }
        } else {
          await database.shopPrices.bulkPut(shopPrices);
        }
      }
      if (trips.length) await database.trips.bulkPut(trips);
      if (expenses.length) await database.expenses.bulkPut(expenses);
      if (budgets.length) {
        if (mode === 'merge') {
          for (const b of budgets) {
            const existing = await database.budgets
              .where('categoryId')
              .equals(b.categoryId)
              .first();
            await database.budgets.put(existing ? { ...b, id: existing.id } : b);
          }
        } else {
          await database.budgets.bulkPut(budgets);
        }
      }
      if (Array.isArray(settings) && settings.length) {
        await database.settings.bulkPut(settings);
      }
    }
  );

  return {
    importedExpenses: expenses.length,
    importedProducts: products.length,
  };
}

function escapeCsvCell(val: string | number | undefined | null): string {
  const s = val === undefined || val === null ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function exportExpensesCsv(database: MonAppDatabase = db): Promise<string> {
  const [expenses, shops, categories] = await Promise.all([
    database.expenses.orderBy('timestamp').reverse().toArray(),
    database.shops.toArray(),
    database.categories.toArray(),
  ]);

  const shopMap = new Map(shops.map((s) => [s.id, s.name]));
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  const headers = [
    'Date',
    'Title',
    'Category',
    'Shop',
    'Unit Price',
    'Quantity',
    'Unit',
    'Total Amount',
    'Note',
  ];

  const rows = expenses.map((e) => [
    e.date,
    e.title,
    catMap.get(e.categoryId) ?? e.categoryId,
    e.shopId ? shopMap.get(e.shopId) ?? e.shopId : '',
    e.unitPrice.toFixed(2),
    e.quantity,
    e.unit,
    e.totalAmount.toFixed(2),
    e.note ?? '',
  ]);

  const csvLines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  // UTF-8 BOM so Excel opens Polish diacritics cleanly
  return '\uFEFF' + csvLines.join('\r\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function getBackupFilename(ext: 'json' | 'csv'): string {
  const dateStr = formatLocalDate();
  return ext === 'json' ? `monapp-backup-${dateStr}.json` : `monapp-expenses-${dateStr}.csv`;
}

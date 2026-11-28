import Dexie, { type EntityTable } from 'dexie';
import type {
  AppSettings,
  BasketItem,
  Budget,
  Category,
  Expense,
  Product,
  SettingRecord,
  Shop,
  ShopPrice,
  Trip,
  UnitType,
} from '../types';

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function formatLocalDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateId(prefix = ''): string {
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}_${uuid}` : uuid;
}

export class MonAppDatabase extends Dexie {
  shops!: EntityTable<Shop, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  products!: EntityTable<Product, 'id'>;
  shopPrices!: EntityTable<ShopPrice, 'id'>;
  trips!: EntityTable<Trip, 'id'>;
  expenses!: EntityTable<Expense, 'id'>;
  budgets!: EntityTable<Budget, 'id'>;
  settings!: EntityTable<SettingRecord, 'key'>;

  constructor(name = 'monapp-db') {
    super(name);
    this.version(1).stores({
      shops: 'id, name, active, sortOrder',
      categories: 'id, parentId, name, sortOrder',
      products: 'id, barcode, name, categoryId, subcategoryId, updatedAt',
      shopPrices: 'id, &[productId+shopId], productId, shopId, updatedAt',
      trips: 'id, shopId, date, timestamp',
      expenses: 'id, tripId, productId, shopId, categoryId, subcategoryId, date, timestamp',
      budgets: 'id, &categoryId',
      settings: 'key',
    });
    this.version(2)
      .stores({
        shops: 'id, name, active, sortOrder',
        categories: 'id, name, sortOrder',
        products: 'id, barcode, name, categoryId, updatedAt',
        shopPrices: 'id, &[productId+shopId], productId, shopId, updatedAt',
        trips: 'id, shopId, date, timestamp',
        expenses: 'id, tripId, productId, shopId, categoryId, date, timestamp',
        budgets: 'id, &categoryId',
        settings: 'key',
      })
      .upgrade(async (tx) => {
        await tx
          .table('categories')
          .filter((c: { parentId?: string | null }) => c.parentId != null)
          .delete();
      });
    this.on('versionchange', () => {
      this.close({ disableAutoOpen: false });
    });
  }
}

export const db = new MonAppDatabase();

export async function ensureDbOpen(database: MonAppDatabase = db): Promise<void> {
  if (!database.isOpen()) {
    await database.open();
  }
}

export async function hardResetDatabase(database: MonAppDatabase = db): Promise<void> {
  const name = database.name;
  database.close({ disableAutoOpen: false });
  await Dexie.delete(name);
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  currency: 'zł',
  soundEnabled: true,
  hapticsEnabled: true,
  lastBackupAt: null,
};

export async function getSettings(database: MonAppDatabase = db): Promise<AppSettings> {
  const rows = await database.settings.toArray();
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    theme: (map.get('theme') as AppSettings['theme']) ?? DEFAULT_SETTINGS.theme,
    currency: (map.get('currency') as string) ?? DEFAULT_SETTINGS.currency,
    soundEnabled:
      typeof map.get('soundEnabled') === 'boolean'
        ? (map.get('soundEnabled') as boolean)
        : DEFAULT_SETTINGS.soundEnabled,
    hapticsEnabled:
      typeof map.get('hapticsEnabled') === 'boolean'
        ? (map.get('hapticsEnabled') as boolean)
        : DEFAULT_SETTINGS.hapticsEnabled,
    lastBackupAt: (map.get('lastBackupAt') as string | null) ?? DEFAULT_SETTINGS.lastBackupAt,
  };
}

export async function updateSetting<K extends keyof AppSettings>(
  key: K,
  value: AppSettings[K],
  database: MonAppDatabase = db
): Promise<void> {
  await database.settings.put({ key, value });
}

export interface UpsertProductInput {
  id?: string;
  barcode: string | null;
  name: string;
  brand?: string;
  imageUrl?: string;
  categoryId: string;
  unit?: UnitType;
  isCustom: boolean;
}

export async function upsertProductAndShopPrice(
  productInput: UpsertProductInput,
  shopId?: string | null,
  price?: number | null,
  database: MonAppDatabase = db
): Promise<Product> {
  await ensureDbOpen(database);
  const now = Date.now();
  return database.transaction('rw', database.products, database.shopPrices, async () => {
    let existing: Product | undefined;
    if (productInput.id) {
      existing = await database.products.get(productInput.id);
    }
    if (!existing && productInput.barcode) {
      existing = await database.products.where('barcode').equals(productInput.barcode).first();
    }

    const product: Product = existing
      ? {
          ...existing,
          name: productInput.name.trim() || existing.name,
          brand: productInput.brand ?? existing.brand,
          imageUrl: productInput.imageUrl ?? existing.imageUrl,
          categoryId: productInput.categoryId || existing.categoryId,
          unit: productInput.unit ?? existing.unit,
          updatedAt: now,
        }
      : {
          id: productInput.id ?? generateId('prod'),
          barcode: productInput.barcode,
          name: productInput.name.trim(),
          brand: productInput.brand,
          imageUrl: productInput.imageUrl,
          categoryId: productInput.categoryId,
          unit: productInput.unit ?? 'pcs',
          isCustom: productInput.isCustom,
          createdAt: now,
          updatedAt: now,
        };

    await database.products.put(product);

    if (shopId && typeof price === 'number' && Number.isFinite(price) && price >= 0) {
      const roundedPrice = roundCurrency(price);
      const existingPrice = await database.shopPrices
        .where('[productId+shopId]')
        .equals([product.id, shopId])
        .first();

      await database.shopPrices.put({
        id: existingPrice?.id ?? generateId('sp'),
        productId: product.id,
        shopId,
        price: roundedPrice,
        updatedAt: now,
      });
    }

    return product;
  });
}

export interface RecordSingleExpenseInput {
  productId: string | null;
  shopId: string | null;
  title: string;
  categoryId: string;
  unitPrice: number;
  quantity: number;
  unit: UnitType;
  date?: string;
  note?: string;
}

export async function recordSingleExpense(
  input: RecordSingleExpenseInput,
  database: MonAppDatabase = db
): Promise<Expense> {
  await ensureDbOpen(database);
  const now = Date.now();
  const unitPrice = roundCurrency(input.unitPrice);
  const quantity = input.quantity > 0 ? input.quantity : 1;
  const totalAmount = roundCurrency(unitPrice * quantity);

  const expense: Expense = {
    id: generateId('exp'),
    tripId: null,
    productId: input.productId,
    shopId: input.shopId,
    title: input.title.trim(),
    categoryId: input.categoryId,
    unitPrice,
    quantity,
    unit: input.unit,
    totalAmount,
    date: input.date || formatLocalDate(new Date(now)),
    timestamp: now,
    note: input.note?.trim() || undefined,
  };

  await database.expenses.add(expense);
  return expense;
}

export async function saveTripFromBasket(
  shopId: string | null,
  items: BasketItem[],
  date: string = formatLocalDate(),
  note?: string,
  database: MonAppDatabase = db
): Promise<{ trip: Trip; expenses: Expense[] }> {
  if (items.length === 0) {
    throw new Error('Cannot save an empty basket.');
  }
  await ensureDbOpen(database);

  const safeDate = date || formatLocalDate();
  const now = Date.now();
  const tripId = generateId('trip');

  return database.transaction(
    'rw',
    database.trips,
    database.expenses,
    database.shopPrices,
    async () => {
      const expenses: Expense[] = items.map((item, idx) => {
        const unitPrice = roundCurrency(item.unitPrice);
        const qty = item.quantity > 0 ? item.quantity : 1;
        return {
          id: generateId('exp'),
          tripId,
          productId: item.productId,
          shopId,
          title: item.title.trim(),
          categoryId: item.categoryId,
          unitPrice,
          quantity: qty,
          unit: item.unit,
          totalAmount: roundCurrency(unitPrice * qty),
          date: safeDate,
          timestamp: now + idx,
        };
      });

      const totalAmount = roundCurrency(expenses.reduce((sum, e) => sum + e.totalAmount, 0));
      const trip: Trip = {
        id: tripId,
        shopId,
        date: safeDate,
        timestamp: now,
        totalAmount,
        itemCount: expenses.length,
        note: note?.trim() || undefined,
      };

      await database.trips.add(trip);
      await database.expenses.bulkAdd(expenses);

      if (shopId) {
        for (const item of items) {
          if (item.productId && item.unitPrice >= 0) {
            const existingPrice = await database.shopPrices
              .where('[productId+shopId]')
              .equals([item.productId, shopId])
              .first();
            await database.shopPrices.put({
              id: existingPrice?.id ?? generateId('sp'),
              productId: item.productId,
              shopId,
              price: roundCurrency(item.unitPrice),
              updatedAt: now,
            });
          }
        }
      }

      return { trip, expenses };
    }
  );
}

export async function deleteExpenseAndUpdateTrip(
  expenseId: string,
  database: MonAppDatabase = db
): Promise<void> {
  await database.transaction('rw', database.expenses, database.trips, async () => {
    const exp = await database.expenses.get(expenseId);
    if (!exp) return;
    await database.expenses.delete(expenseId);

    if (exp.tripId) {
      const remaining = await database.expenses.where('tripId').equals(exp.tripId).toArray();
      if (remaining.length === 0) {
        await database.trips.delete(exp.tripId);
      } else {
        const totalAmount = roundCurrency(remaining.reduce((s, r) => s + r.totalAmount, 0));
        await database.trips.update(exp.tripId, {
          totalAmount,
          itemCount: remaining.length,
        });
      }
    }
  });
}

export async function deleteTripWithExpenses(
  tripId: string,
  database: MonAppDatabase = db
): Promise<void> {
  await database.transaction('rw', database.expenses, database.trips, async () => {
    await database.expenses.where('tripId').equals(tripId).delete();
    await database.trips.delete(tripId);
  });
}

export async function updateExpenseAndSyncTrip(
  updated: Expense,
  database: MonAppDatabase = db
): Promise<void> {
  await database.transaction('rw', database.expenses, database.trips, async () => {
    const unitPrice = roundCurrency(updated.unitPrice);
    const quantity = updated.quantity > 0 ? updated.quantity : 1;
    const totalAmount = roundCurrency(unitPrice * quantity);
    await database.expenses.put({
      ...updated,
      unitPrice,
      quantity,
      totalAmount,
    });

    if (updated.tripId) {
      const siblings = await database.expenses.where('tripId').equals(updated.tripId).toArray();
      const tripTotal = roundCurrency(siblings.reduce((s, r) => s + r.totalAmount, 0));
      await database.trips.update(updated.tripId, {
        totalAmount: tripTotal,
        itemCount: siblings.length,
      });
    }
  });
}

import type { Category, Expense, Product, Shop, ShopPrice } from '../types';
import { db, ensureDbOpen, formatLocalDate, generateId, MonAppDatabase, roundCurrency } from './database';

export const SEED_SHOPS: Shop[] = [
  { id: 'shop_biedronka', name: 'Biedronka', color: '#ef4444', active: true, sortOrder: 1 },
  { id: 'shop_lidl', name: 'Lidl', color: '#3b82f6', active: true, sortOrder: 2 },
  { id: 'shop_zabka', name: 'Żabka', color: '#22c55e', active: true, sortOrder: 3 },
  { id: 'shop_auchan', name: 'Auchan', color: '#dc2626', active: true, sortOrder: 4 },
  { id: 'shop_carrefour', name: 'Carrefour', color: '#2563eb', active: true, sortOrder: 5 },
  { id: 'shop_dino', name: 'Dino', color: '#16a34a', active: true, sortOrder: 6 },
  { id: 'shop_kaufland', name: 'Kaufland', color: '#e11d48', active: true, sortOrder: 7 },
  { id: 'shop_netto', name: 'Netto', color: '#eab308', active: true, sortOrder: 8 },
  { id: 'shop_rossmann', name: 'Rossmann', color: '#f43f5e', active: true, sortOrder: 9 },
  { id: 'shop_stokrotka', name: 'Stokrotka', color: '#f97316', active: true, sortOrder: 10 },
];

export const SEED_CATEGORIES: Category[] = [
  { id: 'food', name: 'Food & Groceries', icon: 'ShoppingBasket', color: '#10b981', sortOrder: 1 },
  { id: 'snacks', name: 'Snacks & Sweets', icon: 'Candy', color: '#ec4899', sortOrder: 2 },
  { id: 'drinks', name: 'Drinks', icon: 'CupSoda', color: '#06b6d4', sortOrder: 3 },
  { id: 'household', name: 'Household', icon: 'Home', color: '#6366f1', sortOrder: 4 },
  { id: 'personal', name: 'Personal Care', icon: 'HeartPulse', color: '#f43f5e', sortOrder: 5 },
  { id: 'dining', name: 'Dining Out', icon: 'Utensils', color: '#f97316', sortOrder: 6 },
  { id: 'transport', name: 'Transport', icon: 'Car', color: '#3b82f6', sortOrder: 7 },
  { id: 'bills', name: 'Bills & Housing', icon: 'Receipt', color: '#8b5cf6', sortOrder: 8 },
  { id: 'other', name: 'Lifestyle & Other', icon: 'Package', color: '#71717a', sortOrder: 9 },
];

let seedPromise: Promise<void> | null = null;

export function seedDatabaseIfNeeded(database: MonAppDatabase = db): Promise<void> {
  if (database === db && seedPromise) return seedPromise;

  const run = (async () => {
    await ensureDbOpen(database);
    await database.transaction('rw', database.shops, database.categories, async () => {
      const shopCount = await database.shops.count();
      if (shopCount === 0) {
        await database.shops.bulkPut(SEED_SHOPS);
      }
      const catCount = await database.categories.count();
      if (catCount === 0) {
        await database.categories.bulkPut(SEED_CATEGORIES);
      }
    });
  })();

  if (database === db) {
    seedPromise = run.catch((err) => {
      seedPromise = null;
      throw err;
    });
    return seedPromise;
  }
  return run;
}

export function resetSeedPromiseForTests(): void {
  seedPromise = null;
}

export async function seedDemoData(database: MonAppDatabase = db): Promise<void> {
  await seedDatabaseIfNeeded(database);
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const sampleProducts: Product[] = [
    {
      id: 'demo_prod_milk',
      barcode: '5900512320102',
      name: 'Mleko Łaciate 3.2% 1L',
      brand: 'Mlekpol',
      categoryId: 'food',
      unit: 'pcs',
      isCustom: false,
      createdAt: now - 30 * dayMs,
      updatedAt: now - 2 * dayMs,
    },
    {
      id: 'demo_prod_chocolate',
      barcode: '7622210449283',
      name: 'Milka Alpine Milk 100g',
      brand: 'Milka',
      categoryId: 'snacks',
      unit: 'pcs',
      isCustom: false,
      createdAt: now - 28 * dayMs,
      updatedAt: now - 3 * dayMs,
    },
    {
      id: 'demo_prod_water',
      barcode: '5900635001056',
      name: 'Żywiec Zdrój Niezwykle 1.5L',
      brand: 'Żywiec Zdrój',
      categoryId: 'drinks',
      unit: 'pcs',
      isCustom: false,
      createdAt: now - 25 * dayMs,
      updatedAt: now - 1 * dayMs,
    },
    {
      id: 'demo_prod_bananas',
      barcode: null,
      name: 'Bananas (Loose)',
      categoryId: 'food',
      unit: 'kg',
      isCustom: true,
      createdAt: now - 20 * dayMs,
      updatedAt: now - 1 * dayMs,
    },
    {
      id: 'demo_prod_bread',
      barcode: null,
      name: 'Fresh Sourdough Bread',
      categoryId: 'food',
      unit: 'pcs',
      isCustom: true,
      createdAt: now - 18 * dayMs,
      updatedAt: now - 1 * dayMs,
    },
    {
      id: 'demo_prod_chips',
      barcode: '5900259110356',
      name: 'Lay’s Papryka 140g',
      brand: 'Lay’s',
      categoryId: 'snacks',
      unit: 'pcs',
      isCustom: false,
      createdAt: now - 14 * dayMs,
      updatedAt: now - 4 * dayMs,
    },
  ];

  const samplePrices: ShopPrice[] = [
    { id: 'demo_sp_1', productId: 'demo_prod_milk', shopId: 'shop_biedronka', price: 3.99, updatedAt: now },
    { id: 'demo_sp_2', productId: 'demo_prod_milk', shopId: 'shop_lidl', price: 4.09, updatedAt: now },
    { id: 'demo_sp_3', productId: 'demo_prod_chocolate', shopId: 'shop_biedronka', price: 5.49, updatedAt: now },
    { id: 'demo_sp_4', productId: 'demo_prod_chocolate', shopId: 'shop_zabka', price: 6.99, updatedAt: now },
    { id: 'demo_sp_5', productId: 'demo_prod_water', shopId: 'shop_lidl', price: 2.49, updatedAt: now },
    { id: 'demo_sp_6', productId: 'demo_prod_bananas', shopId: 'shop_biedronka', price: 6.99, updatedAt: now },
    { id: 'demo_sp_7', productId: 'demo_prod_bread', shopId: 'shop_lidl', price: 5.99, updatedAt: now },
    { id: 'demo_sp_8', productId: 'demo_prod_chips', shopId: 'shop_zabka', price: 8.49, updatedAt: now },
  ];

  const sampleExpenses: Expense[] = [];
  const entries: Array<{
    daysAgo: number;
    productId: string | null;
    shopId: string | null;
    title: string;
    categoryId: string;
    unitPrice: number;
    quantity: number;
    unit: Expense['unit'];
  }> = [
    { daysAgo: 0, productId: 'demo_prod_milk', shopId: 'shop_biedronka', title: 'Mleko Łaciate 3.2% 1L', categoryId: 'food', unitPrice: 3.99, quantity: 2, unit: 'pcs' },
    { daysAgo: 0, productId: 'demo_prod_bananas', shopId: 'shop_biedronka', title: 'Bananas (Loose)', categoryId: 'food', unitPrice: 6.99, quantity: 1.2, unit: 'kg' },
    { daysAgo: 1, productId: 'demo_prod_chocolate', shopId: 'shop_zabka', title: 'Milka Alpine Milk 100g', categoryId: 'snacks', unitPrice: 6.99, quantity: 1, unit: 'pcs' },
    { daysAgo: 2, productId: null, shopId: null, title: 'Coffee & Croissant', categoryId: 'dining', unitPrice: 24.5, quantity: 1, unit: 'pcs' },
    { daysAgo: 3, productId: 'demo_prod_bread', shopId: 'shop_lidl', title: 'Fresh Sourdough Bread', categoryId: 'food', unitPrice: 5.99, quantity: 1, unit: 'pcs' },
    { daysAgo: 4, productId: 'demo_prod_water', shopId: 'shop_lidl', title: 'Żywiec Zdrój Niezwykle 1.5L', categoryId: 'drinks', unitPrice: 2.49, quantity: 6, unit: 'pcs' },
    { daysAgo: 6, productId: 'demo_prod_chips', shopId: 'shop_zabka', title: 'Lay’s Papryka 140g', categoryId: 'snacks', unitPrice: 8.49, quantity: 2, unit: 'pcs' },
    { daysAgo: 8, productId: null, shopId: 'shop_rossmann', title: 'Shower Gel & Toothpaste', categoryId: 'personal', unitPrice: 34.9, quantity: 1, unit: 'pcs' },
    { daysAgo: 11, productId: null, shopId: null, title: 'Monthly Transit Pass', categoryId: 'transport', unitPrice: 110.0, quantity: 1, unit: 'pcs' },
    { daysAgo: 15, productId: null, shopId: 'shop_auchan', title: 'Laundry Detergent', categoryId: 'household', unitPrice: 42.99, quantity: 1, unit: 'pcs' },
    { daysAgo: 22, productId: null, shopId: null, title: 'Dinner with Friends', categoryId: 'dining', unitPrice: 92.0, quantity: 1, unit: 'pcs' },
    { daysAgo: 34, productId: 'demo_prod_milk', shopId: 'shop_biedronka', title: 'Mleko Łaciate 3.2% 1L', categoryId: 'food', unitPrice: 3.89, quantity: 3, unit: 'pcs' },
    { daysAgo: 38, productId: null, shopId: null, title: 'Internet Bill', categoryId: 'bills', unitPrice: 69.0, quantity: 1, unit: 'pcs' },
  ];

  for (const e of entries) {
    const ts = now - e.daysAgo * dayMs;
    sampleExpenses.push({
      id: generateId('exp'),
      tripId: null,
      productId: e.productId,
      shopId: e.shopId,
      title: e.title,
      categoryId: e.categoryId,
      unitPrice: e.unitPrice,
      quantity: e.quantity,
      unit: e.unit,
      totalAmount: roundCurrency(e.unitPrice * e.quantity),
      date: formatLocalDate(new Date(ts)),
      timestamp: ts,
    });
  }

  await database.transaction(
    'rw',
    database.products,
    database.shopPrices,
    database.expenses,
    database.budgets,
    async () => {
      await database.products.bulkPut(sampleProducts);
      await database.shopPrices.bulkPut(samplePrices);
      await database.expenses.bulkAdd(sampleExpenses);
      const existingBudget = await database.budgets.where('categoryId').equals('__overall__').first();
      if (!existingBudget) {
        await database.budgets.put({
          id: 'budget_overall',
          categoryId: '__overall__',
          monthlyLimit: 2000,
          active: true,
        });
      }
    }
  );
}

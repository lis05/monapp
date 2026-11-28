import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MonAppDatabase, recordSingleExpense } from '../db/database';
import { seedDatabaseIfNeeded } from '../db/seed';
import { exportExpensesCsv, exportFullBackupJson, importBackupJson } from '../services/backup';

describe('backup & export service', () => {
  let dbA: MonAppDatabase;
  let dbB: MonAppDatabase;

  beforeEach(async () => {
    dbA = new MonAppDatabase(`backup-a-${Math.random().toString(36).slice(2)}`);
    dbB = new MonAppDatabase(`backup-b-${Math.random().toString(36).slice(2)}`);
    await seedDatabaseIfNeeded(dbA);
    await seedDatabaseIfNeeded(dbB);
  });

  afterEach(async () => {
    await dbA.delete();
    await dbB.delete();
  });

  it('exports and restores full JSON backup in replace mode', async () => {
    await recordSingleExpense(
      {
        productId: null,
        shopId: 'shop_biedronka',
        title: 'Chleb Żytni',
        categoryId: 'food',
        unitPrice: 6.5,
        quantity: 1,
        unit: 'pcs',
        date: '2026-11-28',
      },
      dbA
    );

    const json = await exportFullBackupJson(dbA);
    const result = await importBackupJson(json, 'replace', dbB);
    expect(result.importedExpenses).toBe(1);

    const restoredExpenses = await dbB.expenses.toArray();
    expect(restoredExpenses).toHaveLength(1);
    expect(restoredExpenses[0].title).toBe('Chleb Żytni');
  });

  it('exports UTF-8 BOM CSV with Polish characters', async () => {
    await recordSingleExpense(
      {
        productId: null,
        shopId: 'shop_zabka',
        title: 'Bułka z serem',
        categoryId: 'food',
        unitPrice: 3.5,
        quantity: 2,
        unit: 'pcs',
        date: '2026-11-28',
      },
      dbA
    );

    const csv = await exportExpensesCsv(dbA);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Bułka z serem');
    expect(csv).toContain('Żabka');
    expect(csv).toContain('7.00');
  });

  it('merges backup without ConstraintError on duplicate shopPrices or budgets', async () => {
    await dbB.shopPrices.put({
      id: 'existing_sp',
      productId: 'prod_1',
      shopId: 'shop_biedronka',
      price: 4.5,
      updatedAt: 1000,
    });
    await dbB.budgets.put({
      id: 'existing_bud',
      categoryId: '__overall__',
      monthlyLimit: 1500,
      active: true,
    });

    const payload = JSON.stringify({
      version: 1,
      exportedAt: new Date().toISOString(),
      data: {
        shops: [],
        categories: [],
        products: [],
        shopPrices: [
          {
            id: 'different_sp_id',
            productId: 'prod_1',
            shopId: 'shop_biedronka',
            price: 5.25,
            updatedAt: 2000,
          },
        ],
        trips: [],
        expenses: [],
        budgets: [
          {
            id: 'different_bud_id',
            categoryId: '__overall__',
            monthlyLimit: 2000,
            active: true,
          },
        ],
        settings: [],
      },
    });

    await importBackupJson(payload, 'merge', dbB);
    const prices = await dbB.shopPrices.toArray();
    const budgets = await dbB.budgets.toArray();
    expect(prices).toHaveLength(1);
    expect(prices[0].price).toBe(5.25);
    expect(budgets).toHaveLength(1);
    expect(budgets[0].monthlyLimit).toBe(2000);
  });
});

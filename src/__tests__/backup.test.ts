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
});

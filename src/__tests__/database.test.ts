import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  deleteExpenseAndUpdateTrip,
  MonAppDatabase,
  recordSingleExpense,
  saveTripFromBasket,
  upsertProductAndShopPrice,
} from '../db/database';
import { seedDatabaseIfNeeded } from '../db/seed';

describe('MonAppDatabase CRUD & Transactions', () => {
  let testDb: MonAppDatabase;

  beforeEach(async () => {
    testDb = new MonAppDatabase(`test-db-${Math.random().toString(36).slice(2)}`);
    await seedDatabaseIfNeeded(testDb);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('seeds Polish shops and flat categories idempotently', async () => {
    await seedDatabaseIfNeeded(testDb);
    const shops = await testDb.shops.toArray();
    const cats = await testDb.categories.toArray();
    expect(shops.length).toBe(10);
    expect(shops.some((s) => s.name === 'Biedronka')).toBe(true);
    expect(cats.length).toBe(9);
  });

  it('upserts product and updates per-shop price on re-scan', async () => {
    const p1 = await upsertProductAndShopPrice(
      {
        barcode: '5901234567890',
        name: 'Test Milk',
        categoryId: 'food',
        unit: 'pcs',
        isCustom: false,
      },
      'shop_biedronka',
      3.99,
      testDb
    );

    const p2 = await upsertProductAndShopPrice(
      {
        barcode: '5901234567890',
        name: 'Test Milk 1L',
        categoryId: 'food',
        unit: 'pcs',
        isCustom: false,
      },
      'shop_biedronka',
      4.29,
      testDb
    );

    expect(p2.id).toBe(p1.id);
    const prices = await testDb.shopPrices.where('productId').equals(p1.id).toArray();
    expect(prices).toHaveLength(1);
    expect(prices[0].price).toBe(4.29);
  });

  it('records single expense with rounded total', async () => {
    const exp = await recordSingleExpense(
      {
        productId: null,
        shopId: 'shop_lidl',
        title: 'Bananas',
        categoryId: 'food',
        unitPrice: 6.99,
        quantity: 1.35,
        unit: 'kg',
        date: '2026-11-28',
      },
      testDb
    );
    expect(exp.totalAmount).toBe(9.44);
  });

  it('saves trip from basket and updates trip when deleting an item', async () => {
    const { trip, expenses } = await saveTripFromBasket(
      'shop_zabka',
      [
        {
          id: 'bi_1',
          productId: null,
          barcode: null,
          title: 'Item A',
          categoryId: 'food',
          unitPrice: 5.0,
          quantity: 2,
          unit: 'pcs',
        },
        {
          id: 'bi_2',
          productId: null,
          barcode: null,
          title: 'Item B',
          categoryId: 'drinks',
          unitPrice: 2.5,
          quantity: 1,
          unit: 'pcs',
        },
      ],
      '2026-11-28',
      'Quick stop',
      testDb
    );

    expect(trip.totalAmount).toBe(12.5);
    expect(expenses).toHaveLength(2);

    await deleteExpenseAndUpdateTrip(expenses[0].id, testDb);
    const updatedTrip = await testDb.trips.get(trip.id);
    expect(updatedTrip?.totalAmount).toBe(2.5);
    expect(updatedTrip?.itemCount).toBe(1);
  });

  it('re-opens automatically after close({ disableAutoOpen: false }) for trips and budgets', async () => {
    testDb.close({ disableAutoOpen: false });
    expect(testDb.isOpen()).toBe(false);

    const { trip } = await saveTripFromBasket(
      'shop_biedronka',
      [
        {
          id: 'bi_reopen',
          productId: null,
          barcode: null,
          title: 'Bread',
          categoryId: 'food',
          unitPrice: 4.5,
          quantity: 1,
          unit: 'pcs',
        },
      ],
      '2026-11-28',
      undefined,
      testDb
    );
    expect(trip.totalAmount).toBe(4.5);

    testDb.close({ disableAutoOpen: false });
    await testDb.budgets.put({
      id: 'bud_reopen',
      categoryId: '__overall__',
      monthlyLimit: 1200,
      active: true,
    });
    const bud = await testDb.budgets.get('bud_reopen');
    expect(bud?.monthlyLimit).toBe(1200);
  });
});

import { useCallback, useEffect, useState } from 'react';
import type { BasketItem, BasketState } from '../types';
import { generateId, roundCurrency } from '../db/database';

const STORAGE_KEY = 'monapp-active-basket-v1';

const EMPTY_BASKET: BasketState = {
  shopId: null,
  items: [],
  note: '',
};

function loadInitialBasket(): BasketState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_BASKET;
    const parsed = JSON.parse(raw) as Partial<BasketState>;
    return {
      shopId: parsed.shopId ?? null,
      items: Array.isArray(parsed.items) ? parsed.items : [],
      note: typeof parsed.note === 'string' ? parsed.note : '',
    };
  } catch {
    return EMPTY_BASKET;
  }
}

export function useBasket() {
  const [basket, setBasket] = useState<BasketState>(loadInitialBasket);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(basket));
    } catch {
      // Ignore storage quota errors
    }
  }, [basket]);

  const setShopId = useCallback((shopId: string | null) => {
    setBasket((prev) => ({ ...prev, shopId }));
  }, []);

  const setNote = useCallback((note: string) => {
    setBasket((prev) => ({ ...prev, note }));
  }, []);

  const addItem = useCallback((item: Omit<BasketItem, 'id'>, shopIdOverride?: string | null) => {
    setBasket((prev) => {
      const nextShopId = shopIdOverride !== undefined ? shopIdOverride : prev.shopId;
      const existingIdx = prev.items.findIndex(
        (x) =>
          (item.productId && x.productId === item.productId) ||
          (!item.productId && x.title.toLowerCase() === item.title.toLowerCase())
      );

      if (existingIdx >= 0) {
        const updated = [...prev.items];
        const curr = updated[existingIdx];
        updated[existingIdx] = {
          ...curr,
          unitPrice: roundCurrency(item.unitPrice),
          quantity: roundCurrency(curr.quantity + item.quantity),
        };
        return { ...prev, shopId: nextShopId, items: updated };
      }

      return {
        ...prev,
        shopId: nextShopId,
        items: [
          ...prev.items,
          {
            ...item,
            id: generateId('bi'),
            unitPrice: roundCurrency(item.unitPrice),
          },
        ],
      };
    });
  }, []);

  const updateItem = useCallback((id: string, patch: Partial<Pick<BasketItem, 'quantity' | 'unitPrice'>>) => {
    setBasket((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === id
          ? {
              ...item,
              quantity: patch.quantity !== undefined ? Math.max(0.01, patch.quantity) : item.quantity,
              unitPrice: patch.unitPrice !== undefined ? roundCurrency(Math.max(0, patch.unitPrice)) : item.unitPrice,
            }
          : item
      ),
    }));
  }, []);

  const removeItem = useCallback((id: string) => {
    setBasket((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== id),
    }));
  }, []);

  const clearBasket = useCallback(() => {
    setBasket(EMPTY_BASKET);
  }, []);

  const totalAmount = roundCurrency(
    basket.items.reduce((sum, item) => sum + roundCurrency(item.unitPrice * item.quantity), 0)
  );

  return {
    basket,
    totalAmount,
    itemCount: basket.items.length,
    setShopId,
    setNote,
    addItem,
    updateItem,
    removeItem,
    clearBasket,
  };
}

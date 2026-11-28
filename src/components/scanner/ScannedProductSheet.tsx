import { useLiveQuery } from 'dexie-react-hooks';
import {
  Check,
  ExternalLink,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Store,
  WifiOff,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  db,
  recordSingleExpense,
  roundCurrency,
  upsertProductAndShopPrice,
} from '../../db/database';
import {
  getExternalLookupLinks,
  lookupBarcodeOnline,
  matchShopName,
} from '../../services/barcodeLookup';
import type { BarcodeLookupResult, BasketItem, UnitType } from '../../types';
import { Modal } from '../layout/Modal';

interface ScannedProductSheetProps {
  barcode: string | null;
  onClose: () => void;
  currency: string;
  activeBasketShopId: string | null;
  onAddToBasket: (item: Omit<BasketItem, 'id'>, shopId: string | null) => void;
  onNotify: (msg: string) => void;
}

const UNITS: UnitType[] = ['pcs', 'kg', 'g', 'l', 'ml'];

export function ScannedProductSheet({
  barcode,
  onClose,
  currency,
  activeBasketShopId,
  onAddToBasket,
  onNotify,
}: ScannedProductSheetProps) {
  const shops = useLiveQuery(() => db.shops.orderBy('sortOrder').toArray(), [], []);
  const categories = useLiveQuery(() => db.categories.orderBy('sortOrder').toArray(), [], []);
  const existingProduct = useLiveQuery(
    async () => {
      if (!barcode) return null;
      return (await db.products.where('barcode').equals(barcode).first()) ?? null;
    },
    [barcode],
    undefined
  );
  const savedPrices = useLiveQuery(
    () =>
      existingProduct
        ? db.shopPrices.where('productId').equals(existingProduct.id).toArray()
        : [],
    [existingProduct?.id],
    []
  );

  const activeShops = useMemo(() => shops.filter((s) => s.active), [shops]);

  const [name, setName] = useState('');
  const [brand, setBrand] = useState<string | undefined>(undefined);
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [categoryId, setCategoryId] = useState('food');
  const [unit, setUnit] = useState<UnitType>('pcs');
  const [selectedShopId, setSelectedShopId] = useState<string | null>(activeBasketShopId);
  const [priceInput, setPriceInput] = useState('');
  const [quantity, setQuantity] = useState(1);

  const [loadingOnline, setLoadingOnline] = useState(false);
  const [onlineInfo, setOnlineInfo] = useState<BarcodeLookupResult | null>(null);
  const [saving, setSaving] = useState(false);

  const lookupSeqRef = useRef(0);
  const priceDirtyRef = useRef(false);
  const existingProductRef = useRef(existingProduct);
  existingProductRef.current = existingProduct;

  const savedPriceMap = useMemo(
    () => new Map(savedPrices.map((sp) => [sp.shopId, sp])),
    [savedPrices]
  );

  // Reactively match community prices against loaded shops
  const matchedCommunityPrices = useMemo(() => {
    if (!onlineInfo) return [];
    return onlineInfo.communityPrices.map((p) => ({
      ...p,
      matchedShopId: matchShopName(p.locationName, shops) ?? p.matchedShopId,
    }));
  }, [onlineInfo, shops]);

  const unmatchedCommunityPrices = useMemo(
    () =>
      matchedCommunityPrices.filter(
        (p) => !p.matchedShopId || !activeShops.some((s) => s.id === p.matchedShopId)
      ),
    [matchedCommunityPrices, activeShops]
  );

  // Reset form when barcode changes, and sync from local DB when existingProduct resolves
  useEffect(() => {
    if (!barcode) return;
    priceDirtyRef.current = false;
    setQuantity(1);
    setSelectedShopId(activeBasketShopId ?? activeShops[0]?.id ?? null);
    if (existingProduct) {
      setName(existingProduct.name);
      setBrand(existingProduct.brand);
      setImageUrl(existingProduct.imageUrl);
      setCategoryId(existingProduct.categoryId);
      setUnit(existingProduct.unit);
    } else if (existingProduct === null) {
      setName('');
      setBrand(undefined);
      setImageUrl(undefined);
      setCategoryId('food');
      setUnit('pcs');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [barcode, existingProduct?.id, activeBasketShopId]);

  // Ensure a default shop is selected once activeShops finishes loading
  useEffect(() => {
    if (!barcode || selectedShopId) return;
    const fallback = activeBasketShopId ?? activeShops[0]?.id ?? null;
    if (fallback) setSelectedShopId(fallback);
  }, [barcode, selectedShopId, activeBasketShopId, activeShops]);

  // Fetch online metadata & Open Prices
  const runOnlineLookup = async (forceFill = false) => {
    if (!barcode) return;
    const seq = ++lookupSeqRef.current;
    setLoadingOnline(true);
    const result = await lookupBarcodeOnline(barcode, shops);
    if (seq !== lookupSeqRef.current) return;
    setOnlineInfo(result);
    setLoadingOnline(false);

    if (result.found && (!existingProductRef.current || forceFill)) {
      if (result.name) setName(result.name);
      if (result.brand) setBrand(result.brand);
      if (result.imageUrl) setImageUrl(result.imageUrl);
      if (result.categoryId) setCategoryId(result.categoryId);
    }
  };

  useEffect(() => {
    if (!barcode) return;
    setOnlineInfo(null);
    void runOnlineLookup(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [barcode]);

  // Auto-fill price input when shop changes (without clobbering manual user input)
  useEffect(() => {
    if (!selectedShopId || priceDirtyRef.current) return;
    const saved = savedPriceMap.get(selectedShopId);
    if (saved) {
      setPriceInput(saved.price.toFixed(2));
      return;
    }
    const community = matchedCommunityPrices.find((p) => p.matchedShopId === selectedShopId);
    if (community) {
      setPriceInput(community.price.toFixed(2));
    } else {
      setPriceInput('');
    }
  }, [selectedShopId, savedPriceMap, matchedCommunityPrices]);

  const parsedPrice = Number.parseFloat(priceInput.replace(',', '.'));
  const hasValidPrice = Number.isFinite(parsedPrice) && parsedPrice >= 0;
  const lineTotal = hasValidPrice ? roundCurrency(parsedPrice * quantity) : 0;

  const links = barcode ? getExternalLookupLinks(barcode) : null;

  const handleSaveProduct = async () => {
    return upsertProductAndShopPrice(
      {
        id: existingProduct?.id,
        barcode,
        name: name.trim() || `Product ${barcode}`,
        brand,
        imageUrl,
        categoryId,
        unit,
        isCustom: false,
      },
      selectedShopId,
      hasValidPrice ? parsedPrice : null
    );
  };

  const handleLogNow = async () => {
    if (!hasValidPrice) {
      onNotify('Enter a price to log purchase');
      return;
    }
    setSaving(true);
    try {
      const product = await handleSaveProduct();
      await recordSingleExpense({
        productId: product.id,
        shopId: selectedShopId,
        title: product.name,
        categoryId: product.categoryId,
        unitPrice: parsedPrice,
        quantity,
        unit: product.unit,
      });
      onNotify(`Logged ${lineTotal.toFixed(2)} ${currency}`);
      onClose();
    } catch (err) {
      console.error('Failed to log purchase:', err);
      onNotify(`Failed to log purchase: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const handleAddBasket = async () => {
    if (!hasValidPrice) {
      onNotify('Enter a price to add to basket');
      return;
    }
    setSaving(true);
    try {
      const product = await handleSaveProduct();
      onAddToBasket(
        {
          productId: product.id,
          barcode: product.barcode,
          title: product.name,
          categoryId: product.categoryId,
          unitPrice: parsedPrice,
          quantity,
          unit: product.unit,
          imageUrl: product.imageUrl,
        },
        selectedShopId
      );
      onNotify(`Added ${product.name} to basket`);
      onClose();
    } catch (err) {
      console.error('Failed to add to basket:', err);
      onNotify(`Failed to add to basket: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveOnly = async () => {
    setSaving(true);
    try {
      await handleSaveProduct();
      onNotify('Saved to local product database');
      onClose();
    } catch (err) {
      console.error('Failed to save product:', err);
      onNotify(`Failed to save product: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(barcode)}
      onClose={onClose}
      title={existingProduct ? 'Scanned Product (Saved)' : 'New Scanned Product'}
      subtitle={barcode ? `Barcode: ${barcode}` : undefined}
    >
      {/* Status Banner */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800/70 text-xs">
        {loadingOnline ? (
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Checking Open Food Facts & Open Prices...</span>
          </div>
        ) : onlineInfo?.offline ? (
          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
            <WifiOff className="w-3.5 h-3.5" />
            <span>Offline — using local database</span>
          </div>
        ) : onlineInfo?.found ? (
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Matched via {onlineInfo.sourceDb?.toUpperCase()} database</span>
          </div>
        ) : (
          <span className="text-zinc-500 dark:text-zinc-400">
            {existingProduct ? 'Loaded from your local DB' : 'Not found online — enter details below'}
          </span>
        )}
        <button
          type="button"
          onClick={() => void runOnlineLookup(true)}
          disabled={loadingOnline}
          className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 p-1"
          title="Re-fetch online"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingOnline ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Product Info */}
      <div className="flex gap-3 items-start">
        {imageUrl && (
          <img
            src={imageUrl}
            alt={name}
            className="w-16 h-16 rounded-xl object-cover bg-zinc-100 dark:bg-zinc-800 shrink-0 border border-zinc-200 dark:border-zinc-700"
          />
        )}
        <div className="flex-1 space-y-2">
          <div>
            <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Product Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={`Product ${barcode ?? ''}`}
              className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>
      </div>

      {/* Category */}
      <div>
        <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
          Category
        </label>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:border-emerald-500"
        >
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Configured Shops List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
            <Store className="w-3.5 h-3.5 text-emerald-500" />
            Select Shop & Saved Price
          </span>
          {links && (
            <div className="flex items-center gap-2 text-[11px]">
              <a
                href={links.ceneo}
                target="_blank"
                rel="noreferrer"
                className="text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5"
              >
                Ceneo <ExternalLink className="w-2.5 h-2.5" />
              </a>
              <a
                href={links.allegro}
                target="_blank"
                rel="noreferrer"
                className="text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5"
              >
                Allegro <ExternalLink className="w-2.5 h-2.5" />
              </a>
              <a
                href={links.google}
                target="_blank"
                rel="noreferrer"
                className="text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5"
              >
                Google <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </div>
          )}
        </div>

        <div className="max-h-44 overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800">
          {activeShops.map((shop) => {
            const saved = savedPriceMap.get(shop.id);
            const comm = matchedCommunityPrices.find((p) => p.matchedShopId === shop.id);
            const isSelected = selectedShopId === shop.id;
            return (
              <button
                key={shop.id}
                type="button"
                onClick={() => {
                  priceDirtyRef.current = false;
                  setSelectedShopId(shop.id);
                }}
                className={`w-full px-3 py-2.5 flex items-center justify-between text-left transition-colors ${
                  isSelected
                    ? 'bg-emerald-500/12 dark:bg-emerald-500/15'
                    : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: shop.color }}
                  />
                  <span className="text-sm font-medium">{shop.name}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-emerald-500" />}
                </div>
                <div className="text-right">
                  {saved ? (
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {saved.price.toFixed(2)} {currency}
                    </span>
                  ) : comm ? (
                    <span className="text-xs text-emerald-600 dark:text-emerald-400">
                      ~{comm.price.toFixed(2)} {currency} (community)
                    </span>
                  ) : (
                    <span className="text-xs text-zinc-400">—</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
        {unmatchedCommunityPrices.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[11px] text-zinc-500">Community hints:</span>
            {unmatchedCommunityPrices.map((cp) => (
              <button
                key={`${cp.locationName}-${cp.price}`}
                type="button"
                onClick={() => {
                  priceDirtyRef.current = true;
                  setPriceInput(cp.price.toFixed(2));
                }}
                className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px] font-medium hover:bg-emerald-500/20"
              >
                {cp.locationName}: {cp.price.toFixed(2)} {cp.currency}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Price & Quantity */}
      <div className="grid grid-cols-12 gap-2.5 items-end">
        <div className="col-span-5">
          <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
            Your Price ({currency})
          </label>
          <input
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            value={priceInput}
            onChange={(e) => {
              priceDirtyRef.current = true;
              setPriceInput(e.target.value);
            }}
            placeholder="0.00"
            className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-base font-semibold focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="col-span-4">
          <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
            Quantity
          </label>
          <div className="flex items-center rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() =>
                setQuantity((q) =>
                  Math.max(unit === 'pcs' ? 1 : 0.1, roundCurrency(q - (unit === 'pcs' ? 1 : 0.1)))
                )
              }
              className="p-2.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="number"
              step={unit === 'pcs' ? '1' : '0.01'}
              min="0.01"
              value={quantity}
              onChange={(e) => setQuantity(Math.max(0.01, Number(e.target.value) || 1))}
              className="w-full text-center bg-transparent text-sm font-semibold focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setQuantity((q) => roundCurrency(q + (unit === 'pcs' ? 1 : 0.1)))}
              className="p-2.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="col-span-3">
          <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
            Unit
          </label>
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value as UnitType)}
            className="w-full px-2 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:border-emerald-500"
          >
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="pt-2 space-y-2">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleLogNow()}
            className="py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm shadow-sm disabled:opacity-50 transition-colors"
          >
            Log {hasValidPrice ? `${lineTotal.toFixed(2)} ${currency}` : 'Purchase'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleAddBasket()}
            className="py-3 px-4 rounded-xl bg-zinc-900 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-white font-semibold text-sm flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
          >
            <ShoppingBag className="w-4 h-4" />
            Add to Basket
          </button>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSaveOnly()}
          className="w-full py-2 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors"
        >
          Save Product & Price to Database Only
        </button>
      </div>
    </Modal>
  );
}

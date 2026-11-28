import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { BasketDrawer } from './components/expenses/BasketDrawer';
import { ExpenseEditModal } from './components/expenses/ExpenseEditModal';
import { QuickExpenseModal } from './components/expenses/QuickExpenseModal';
import { AppShell } from './components/layout/AppShell';
import { ProductDetailModal } from './components/products/ProductDetailModal';
import { ProductFormModal } from './components/products/ProductFormModal';
import { BarcodeScannerModal } from './components/scanner/BarcodeScannerModal';
import { ScannedProductSheet } from './components/scanner/ScannedProductSheet';
import { db, DEFAULT_SETTINGS, getSettings, hardResetDatabase } from './db/database';
import { resetSeedPromiseForTests, seedDatabaseIfNeeded } from './db/seed';
import { useBasket } from './hooks/useBasket';
import { useTheme } from './hooks/useTheme';
import { HomePage } from './pages/HomePage';
import { ProductsPage } from './pages/ProductsPage';
import { SettingsPage } from './pages/SettingsPage';
import { StatsPage } from './pages/StatsPage';
import type { Expense, Product, TabKey } from './types';

function readTabFromHash(): TabKey {
  const hash = window.location.hash.replace('#', '');
  if (hash === 'products' || hash === 'stats' || hash === 'settings') return hash;
  return 'home';
}

export default function App() {
  useTheme();

  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [slowInit, setSlowInit] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>(readTabFromHash);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannedBarcode, setScannedBarcode] = useState<string | null>(null);
  const [quickExpenseOpen, setQuickExpenseOpen] = useState(false);
  const [basketOpen, setBasketOpen] = useState(false);
  const [newProductOpen, setNewProductOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const settings = useLiveQuery(() => getSettings(db), [], DEFAULT_SETTINGS);
  const shops = useLiveQuery(() => db.shops.toArray(), [], []);

  const {
    basket,
    totalAmount: basketTotal,
    itemCount: basketCount,
    setShopId: setBasketShopId,
    setNote: setBasketNote,
    addItem: addToBasket,
    updateItem: updateBasketItem,
    removeItem: removeBasketItem,
    clearBasket,
  } = useBasket();

  const startInit = () => {
    setInitError(null);
    setSlowInit(false);
    let cancelled = false;
    const timer = setTimeout(() => {
      if (!cancelled) setSlowInit(true);
    }, 3000);

    void seedDatabaseIfNeeded()
      .then(() => {
        if (cancelled) return;
        clearTimeout(timer);
        setReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        clearTimeout(timer);
        setInitError(err instanceof Error ? err.message : String(err));
      });

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  };

  useEffect(() => {
    return startInit();
  }, []);

  useEffect(() => {
    const onHash = () => setActiveTab(readTabFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const handleTabChange = (tab: TabKey) => {
    setActiveTab(tab);
    window.location.hash = tab;
  };

  const notify = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const basketShopName = shops.find((s) => s.id === basket.shopId)?.name;

  if (!ready) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-zinc-950 text-zinc-200 p-6">
        <div className="max-w-sm w-full text-center space-y-4">
          <p className="text-sm font-medium text-zinc-300">
            {initError ? 'Failed to initialize database' : 'Loading MonApp...'}
          </p>
          {initError && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl p-3 break-words">
              {initError}
            </p>
          )}
          {!initError && slowInit && (
            <p className="text-xs text-zinc-400">
              Database is taking longer than expected ({db.isOpen() ? 'open' : 'closed'}). If
              another MonApp tab is open, close it or reload.
            </p>
          )}
          {(initError || slowInit) && (
            <div className="flex flex-wrap justify-center gap-2">
              {initError ? (
                <button
                  type="button"
                  onClick={() => {
                    resetSeedPromiseForTests();
                    startInit();
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-white text-xs font-semibold"
                >
                  Retry
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setReady(true);
                    if (!db.isOpen()) {
                      notify('Database is not open — try Reload or Reset');
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-white text-xs font-semibold"
                >
                  Continue Anyway
                </button>
              )}
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-200 text-xs font-semibold"
              >
                Reload
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!window.confirm('Reset local MonApp database? All local data will be cleared.')) {
                    return;
                  }
                  await hardResetDatabase();
                  window.location.reload();
                }}
                className="px-4 py-2 rounded-xl bg-rose-500/15 text-rose-400 text-xs font-semibold"
              >
                Reset Local Database
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onOpenScanner={() => setScannerOpen(true)}
        onOpenBasket={() => setBasketOpen(true)}
        basketCount={basketCount}
        basketTotal={basketTotal}
        currency={settings.currency}
      >
        {activeTab === 'home' && (
          <HomePage
            currency={settings.currency}
            basketCount={basketCount}
            basketTotal={basketTotal}
            basketShopName={basketShopName}
            onOpenScanner={() => setScannerOpen(true)}
            onOpenQuickExpense={() => setQuickExpenseOpen(true)}
            onOpenBasket={() => setBasketOpen(true)}
            onOpenNewProduct={() => setNewProductOpen(true)}
            onSelectExpense={(e) => setSelectedExpense(e)}
            onNotify={notify}
          />
        )}

        {activeTab === 'products' && (
          <ProductsPage
            currency={settings.currency}
            onOpenNewProduct={() => setNewProductOpen(true)}
            onSelectProduct={(p) => setSelectedProduct(p)}
            onOpenScanner={() => setScannerOpen(true)}
          />
        )}

        {activeTab === 'stats' && (
          <StatsPage
            currency={settings.currency}
            onSelectExpense={(e) => setSelectedExpense(e)}
            onNotify={notify}
          />
        )}

        {activeTab === 'settings' && <SettingsPage onNotify={notify} />}
      </AppShell>

      {/* Modals & Drawers */}
      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(code) => {
          setScannerOpen(false);
          setScannedBarcode(code);
        }}
        soundEnabled={settings.soundEnabled}
        hapticsEnabled={settings.hapticsEnabled}
      />

      <ScannedProductSheet
        barcode={scannedBarcode}
        onClose={() => setScannedBarcode(null)}
        currency={settings.currency}
        activeBasketShopId={basket.shopId}
        onAddToBasket={addToBasket}
        onNotify={notify}
      />

      <QuickExpenseModal
        open={quickExpenseOpen}
        onClose={() => setQuickExpenseOpen(false)}
        currency={settings.currency}
        onNotify={notify}
      />

      <BasketDrawer
        open={basketOpen}
        onClose={() => setBasketOpen(false)}
        basket={basket}
        totalAmount={basketTotal}
        currency={settings.currency}
        onSetShopId={setBasketShopId}
        onSetNote={setBasketNote}
        onAddItem={addToBasket}
        onUpdateItem={updateBasketItem}
        onRemoveItem={removeBasketItem}
        onClearBasket={clearBasket}
        onOpenScanner={() => setScannerOpen(true)}
        onNotify={notify}
      />

      <ProductFormModal
        open={newProductOpen}
        onClose={() => setNewProductOpen(false)}
        currency={settings.currency}
        onNotify={notify}
      />

      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        currency={settings.currency}
        activeBasketShopId={basket.shopId}
        onAddToBasket={addToBasket}
        onNotify={notify}
      />

      <ExpenseEditModal
        expense={selectedExpense}
        onClose={() => setSelectedExpense(null)}
        currency={settings.currency}
        onNotify={notify}
      />

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold shadow-xl">
          {toast}
        </div>
      )}
    </>
  );
}

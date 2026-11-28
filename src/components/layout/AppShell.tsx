import { BarChart3, Home, Package, ScanBarcode, Settings, ShoppingBag } from 'lucide-react';
import type { ReactNode } from 'react';
import type { TabKey } from '../../types';

interface AppShellProps {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  onOpenScanner: () => void;
  onOpenBasket: () => void;
  basketCount: number;
  basketTotal: number;
  currency: string;
  children: ReactNode;
}

export function AppShell({
  activeTab,
  onTabChange,
  onOpenScanner,
  onOpenBasket,
  basketCount,
  basketTotal,
  currency,
  children,
}: AppShellProps) {
  const navBtn = (tab: TabKey, label: string, Icon: typeof Home) => {
    const active = activeTab === tab;
    return (
      <button
        type="button"
        onClick={() => onTabChange(tab)}
        className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-2 rounded-xl transition-colors ${
          active
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
        }`}
      >
        <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
        <span className="text-[11px] font-medium">{label}</span>
      </button>
    );
  };

  return (
    <div className="min-h-dvh flex flex-col bg-zinc-100 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <ScanBarcode className="w-4 h-4 text-emerald-500" />
            </div>
            <span className="font-bold tracking-tight text-lg">MonApp</span>
          </div>

          <div className="flex items-center gap-2">
            {basketCount > 0 && (
              <button
                type="button"
                onClick={onOpenBasket}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500 text-white text-xs font-semibold shadow-sm hover:bg-emerald-600 transition-colors"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>{basketCount}</span>
                <span>·</span>
                <span>
                  {basketTotal.toFixed(2)} {currency}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenScanner}
              className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-emerald-500/50 transition-colors"
              aria-label="Scan barcode"
            >
              <ScanBarcode className="w-5 h-5 text-emerald-500" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 pt-4 pb-28">{children}</main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-3xl mx-auto px-2 h-16 grid grid-cols-5 items-center">
          {navBtn('home', 'Home', Home)}
          {navBtn('products', 'Products', Package)}

          <div className="flex justify-center -mt-6">
            <button
              type="button"
              onClick={onOpenScanner}
              aria-label="Scan barcode"
              className="w-14 h-14 rounded-2xl bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white shadow-lg shadow-emerald-500/30 flex items-center justify-center transition-all border-4 border-zinc-100 dark:border-zinc-950"
            >
              <ScanBarcode className="w-6 h-6" />
            </button>
          </div>

          {navBtn('stats', 'Stats', BarChart3)}
          {navBtn('settings', 'Settings', Settings)}
        </div>
      </nav>
    </div>
  );
}

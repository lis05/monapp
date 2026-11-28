export type UnitType = 'pcs' | 'kg' | 'g' | 'l' | 'ml';

export type ThemeMode = 'dark' | 'light' | 'system';

export type TabKey = 'home' | 'products' | 'stats' | 'settings';

export interface Shop {
  id: string;
  name: string;
  color: string;
  active: boolean;
  sortOrder: number;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  sortOrder: number;
}

export interface Product {
  id: string;
  barcode: string | null;
  name: string;
  brand?: string;
  imageUrl?: string;
  categoryId: string;
  unit: UnitType;
  isCustom: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ShopPrice {
  id: string;
  productId: string;
  shopId: string;
  price: number;
  updatedAt: number;
}

export interface Trip {
  id: string;
  shopId: string | null;
  date: string; // YYYY-MM-DD local
  timestamp: number;
  totalAmount: number;
  itemCount: number;
  note?: string;
}

export interface Expense {
  id: string;
  tripId: string | null;
  productId: string | null;
  shopId: string | null;
  title: string;
  categoryId: string;
  unitPrice: number;
  quantity: number;
  unit: UnitType;
  totalAmount: number;
  date: string; // YYYY-MM-DD local
  timestamp: number;
  note?: string;
}

export interface Budget {
  id: string;
  categoryId: string; // '__overall__' or main category ID
  monthlyLimit: number;
  active: boolean;
}

export interface AppSettings {
  theme: ThemeMode;
  currency: string;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  lastBackupAt: string | null;
}

export interface SettingRecord {
  key: string;
  value: unknown;
}

export interface BasketItem {
  id: string;
  productId: string | null;
  barcode: string | null;
  title: string;
  categoryId: string;
  unitPrice: number;
  quantity: number;
  unit: UnitType;
  imageUrl?: string;
}

export interface BasketState {
  shopId: string | null;
  items: BasketItem[];
  note: string;
}

export interface CommunityPrice {
  price: number;
  currency: string;
  locationName: string;
  matchedShopId?: string;
  date?: string;
}

export interface BarcodeLookupResult {
  found: boolean;
  offline?: boolean;
  barcode: string;
  name?: string;
  brand?: string;
  imageUrl?: string;
  categoryId?: string;
  sourceDb?: 'food' | 'beauty' | 'products';
  communityPrices: CommunityPrice[];
}

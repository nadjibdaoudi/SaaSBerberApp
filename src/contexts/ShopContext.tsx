import { createContext, useContext, type ReactNode } from "react";
import { useShop } from "../hooks/useShop";

type ShopContextValue = ReturnType<typeof useShop>;

const ShopContext = createContext<ShopContextValue | null>(null);

/**
 * One shop subscription for the whole app. Without it every page that reads
 * the shop (layout, sidebar, settings, subscription) created its own auth
 * listener and Realtime channel.
 */
export function ShopProvider({ children }: { children: ReactNode }) {
  const value = useShop();
  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShopContext(): ShopContextValue {
  const value = useContext(ShopContext);
  if (!value) {
    throw new Error("useShopContext must be used inside <ShopProvider>.");
  }
  return value;
}

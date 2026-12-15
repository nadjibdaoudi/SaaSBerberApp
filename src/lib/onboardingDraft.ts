const STORAGE_KEY = "barberhub_shop_draft_v1";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export interface ShopDraft {
  shopName: string;
  ownerName: string;
  phone: string;
  city: string;
  address: string;
  currency: string;
  country: string;
  businessType: string;
  email: string;
}

function clean(value: unknown, max = 240): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/**
 * Keeps the shop details collected on the signup form until the shop exists.
 * When email confirmation is enabled there is no session right after signup,
 * so the draft is what lets the app create the shop automatically on the first
 * confirmed sign-in. It is keyed by email so a shared browser cannot leak one
 * owner's draft into another owner's signup.
 */
export function saveShopDraft(input: Partial<ShopDraft> & { email?: string | null }): void {
  if (typeof window === "undefined") return;
  try {
    const draft: ShopDraft & { savedAt: number } = {
      shopName: clean(input.shopName, 120),
      ownerName: clean(input.ownerName, 120),
      phone: clean(input.phone, 40),
      city: clean(input.city, 80),
      address: clean(input.address, 240),
      currency: clean(input.currency, 3).toUpperCase() || "DZD",
      country: clean(input.country, 80) || "Algeria",
      businessType: clean(input.businessType, 80) || "Barber Shop",
      email: clean(input.email, 254).toLowerCase(),
      savedAt: Date.now(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Private mode / storage disabled: the shop is still created from the
    // auth metadata written during signup.
  }
}

export function getShopDraft(email?: string | null): ShopDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<ShopDraft> & { savedAt?: number };
    if (!parsed || typeof parsed !== "object") return null;

    if (parsed.savedAt && Date.now() - parsed.savedAt > MAX_AGE_MS) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }

    const draftEmail = clean(parsed.email, 254).toLowerCase();
    const currentEmail = clean(email, 254).toLowerCase();
    if (draftEmail && currentEmail && draftEmail !== currentEmail) {
      return null;
    }

    return {
      shopName: clean(parsed.shopName, 120),
      ownerName: clean(parsed.ownerName, 120),
      phone: clean(parsed.phone, 40),
      city: clean(parsed.city, 80),
      address: clean(parsed.address, 240),
      currency: clean(parsed.currency, 3).toUpperCase() || "DZD",
      country: clean(parsed.country, 80) || "Algeria",
      businessType: clean(parsed.businessType, 80) || "Barber Shop",
      email: draftEmail,
    };
  } catch {
    return null;
  }
}

export function clearShopDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

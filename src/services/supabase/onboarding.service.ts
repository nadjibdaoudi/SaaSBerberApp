import type { User } from "@supabase/supabase-js";
import { supabase } from "../../lib/supabase";
import { clearShopDraft, getShopDraft, type ShopDraft } from "../../lib/onboardingDraft";
import { dbError } from "./_shared";
import { shopsService, type Shop } from "./shops.service";

export const ONBOARDING_STEPS = ["business", "hours", "services", "team", "logo"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];
export type OnboardingStepStatus = "completed" | "skipped" | "pending";

function metadataString(user: User, key: string): string {
  const value = user.user_metadata?.[key];
  return typeof value === "string" ? value.trim() : "";
}

function draftFromAuthMetadata(user: User): ShopDraft | null {
  const shopName = metadataString(user, "shop_name");
  if (!shopName) return null;

  return {
    shopName,
    ownerName: metadataString(user, "shop_owner_name") || metadataString(user, "full_name"),
    phone: metadataString(user, "shop_phone"),
    city: metadataString(user, "shop_city"),
    address: metadataString(user, "shop_address"),
    currency: metadataString(user, "shop_currency") || "DZD",
    country: metadataString(user, "shop_country") || "Algeria",
    businessType: metadataString(user, "shop_business_type") || "Barber Shop",
    email: (user.email || "").toLowerCase(),
  };
}

export const onboardingService = {
  /**
   * Creates the signed-in owner's shop from the signup draft, or returns the
   * shop that already exists. Safe to call on every authenticated page load:
   * the database enforces one shop per owner and returns the existing row.
   */
  ensureShopForCurrentUser: async (): Promise<Shop | null> => {
    if (!supabase) return null;

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();
    if (userError || !user) return null;

    const existing = await shopsService.getCurrentShop(user.id);
    if (existing) {
      clearShopDraft();
      return existing;
    }

    const draft = getShopDraft(user.email) || draftFromAuthMetadata(user);
    if (!draft?.shopName) return null;

    const created = await shopsService.createShop({
      name: draft.shopName,
      owner_name: draft.ownerName || metadataString(user, "full_name"),
      phone: draft.phone,
      email: user.email || draft.email,
      address: draft.address,
      city: draft.city,
      country: draft.country,
      currency: draft.currency,
      business_type: draft.businessType,
    });

    clearShopDraft();
    return created;
  },

  /**
   * Records the state of one wizard step. The RPC derives the shop from the
   * authenticated user, so a client cannot target another tenant.
   */
  markStep: async (step: OnboardingStep, status: OnboardingStepStatus): Promise<Shop> => {
    if (!supabase) throw new Error("Supabase client is not initialized.");

    const { data, error } = await supabase.rpc("mark_onboarding_step", {
      p_step: step,
      p_status: status,
    });

    if (error) throw dbError(error, "Could not save your setup progress");
    return data as Shop;
  },

  /**
   * Marks every optional step that has not been completed as skipped. This is
   * what the wizard's "Finish" button calls so the owner can open the
   * dashboard and still add the skipped items later.
   */
  finishSetup: async (shop?: Shop | null): Promise<Shop | null> => {
    let current = shop ?? null;
    if (!current) {
      current = await shopsService.getCurrentShop();
    }
    if (!current) return null;

    const completed = new Set(current.onboarding_completed_steps ?? []);
    const skipped = new Set(current.onboarding_skipped_steps ?? []);
    let latest: Shop | null = current;

    for (const step of ONBOARDING_STEPS) {
      if (step === "business" || completed.has(step) || skipped.has(step)) continue;
      latest = await onboardingService.markStep(step, "skipped");
    }

    return latest;
  },
};

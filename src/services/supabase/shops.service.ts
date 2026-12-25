import { supabase } from "../../lib/supabase";
import { clearShopCache } from "./_shared";

export interface BusinessDayHours {
  open: string;
  close: string;
  closed: boolean;
}

export type BusinessHours = Record<string, BusinessDayHours>;

export const DEFAULT_BUSINESS_HOURS: BusinessHours = {
  "0": { open: "09:00", close: "19:00", closed: false },
  "1": { open: "09:00", close: "19:00", closed: false },
  "2": { open: "09:00", close: "19:00", closed: false },
  "3": { open: "09:00", close: "19:00", closed: false },
  "4": { open: "09:00", close: "19:00", closed: false },
  "5": { open: "09:00", close: "19:00", closed: false },
  "6": { open: "09:00", close: "19:00", closed: false },
};

export interface Shop {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  logo_url: string | null;
  about_text?: string;
  business_type?: string | null;
  currency: string;
  timezone: string;
  business_hours?: BusinessHours;
  slot_interval?: number;
  tax_rate?: number;
  monthly_revenue_goal?: number;
  onboarding_completed_at?: string | null;
  onboarding_completed_steps?: string[];
  onboarding_skipped_steps?: string[];
  created_at?: string;
  updated_at?: string;
}

export interface CreateShopInput {
  name: string;
  owner_name?: string;
  slug?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  country?: string;
  logo_url?: string | null;
  about_text?: string;
  business_type?: string;
  currency?: string;
  timezone?: string;
  business_hours?: BusinessHours;
  slot_interval?: number;
  tax_rate?: number;
  monthly_revenue_goal?: number;
}

export interface UpdateShopInput {
  name?: string;
  slug?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  country?: string;
  logo_url?: string | null;
  about_text?: string;
  business_type?: string;
  currency?: string;
  timezone?: string;
  business_hours?: BusinessHours;
  slot_interval?: number;
  tax_rate?: number;
  monthly_revenue_goal?: number;
}

/**
 * Utility function to convert shop name to a clean, URL-safe slug
 */
export function slugifyShopName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || "barber-shop";
}

export const shopsService = {
  /**
   * Retrieves the shop owned by the currently authenticated user
   */
  getCurrentShop: async (ownerId?: string): Promise<Shop | null> => {
    if (!supabase) {
      console.warn("Supabase client is not initialized.");
      return null;
    }

    try {
      let targetOwnerId = ownerId;

      if (!targetOwnerId) {
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError || !userData.user) {
          return null;
        }
        targetOwnerId = userData.user.id;
      }

      const { data, error } = await supabase
        .from("shops")
        .select("*")
        .eq("owner_id", targetOwnerId)
        .order("created_at", { ascending: true })
        .maybeSingle();

      if (error) {
        console.warn("Error retrieving current shop:", error.message);
        return null;
      }

      return data as Shop | null;
    } catch (err: any) {
      console.error("Unexpected error in getCurrentShop:", err);
      return null;
    }
  },

  /**
   * Creates a new shop for the authenticated user through the
   * create_shop_for_owner() RPC.
   *
   * The owner is always derived from auth.uid() inside Postgres, so a forged
   * owner_id is impossible. The RPC is idempotent: a retry, a double click or
   * the post-confirmation redirect returns the existing shop instead of
   * creating a second one.
   */
  createShop: async (input: CreateShopInput): Promise<Shop> => {
    if (!supabase) {
      throw new Error("Supabase client is not initialized.");
    }

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      throw new Error("User must be authenticated to create a shop.");
    }

    // The slug is generated server-side from the shop name. A paid plan and
    // the 7-day trial are also created server-side by database triggers.
    const args = {
      p_name: input.name?.trim() || "",
      p_owner_name: input.owner_name?.trim() || null,
      p_phone: input.phone?.trim() || null,
      p_email: input.email?.trim() || userData.user.email || null,
      p_address: input.address?.trim() || null,
      p_city: input.city?.trim() || null,
      p_country: input.country?.trim() || "Algeria",
      p_currency: input.currency?.trim() || "DZD",
      p_timezone: input.timezone?.trim() || "Africa/Algiers",
      p_business_type: input.business_type?.trim() || "Barber Shop",
      p_logo_url: input.logo_url?.trim() || null,
    };

    // A concurrent owner with the same shop name can race on the slug index.
    // The owner unique index is handled inside the RPC; retry the rare slug
    // collision so the owner never sees a raw 23505 error.
    let lastError: { message?: string; code?: string } | null = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const { data, error } = await supabase.rpc("create_shop_for_owner", args);

      if (!error) {
        let created = data as Shop;
        const aboutText = input.about_text?.trim();
        if (created?.id && aboutText) {
          const { data: updated, error: updateError } = await supabase
            .from("shops")
            .update({ about_text: aboutText, updated_at: new Date().toISOString() })
            .eq("id", created.id)
            .eq("owner_id", userData.user.id)
            .select()
            .single();
          if (updateError) throw new Error(updateError.message || "Failed to save shop about text.");
          if (updated) created = updated as Shop;
        }
        clearShopCache();
        return created;
      }

      lastError = error;
      if (error.code !== "23505") break;
    }

    console.error("Failed to create shop in Supabase:", lastError);
    throw new Error(lastError?.message || "Failed to create shop.");
  },

  /**
   * Updates a shop owned by the current authenticated user.
   * Prevents modifying owner_id or id.
   */
  updateShop: async (shopId: string, updates: UpdateShopInput): Promise<Shop> => {
    if (!supabase) {
      throw new Error("Supabase client is not initialized.");
    }

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      throw new Error("User must be authenticated to update a shop.");
    }

    const ownerId = userData.user.id;

    const sanitizedPayload: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (typeof updates.name === "string") {
      sanitizedPayload.name = updates.name.trim();
    }
    if (typeof updates.slug === "string") {
      sanitizedPayload.slug = slugifyShopName(updates.slug);
    }
    if (typeof updates.phone === "string") {
      sanitizedPayload.phone = updates.phone.trim() || null;
    }
    if (typeof updates.email === "string") {
      sanitizedPayload.email = updates.email.trim() || null;
    }
    if (typeof updates.address === "string") {
      sanitizedPayload.address = updates.address.trim() || null;
    }
    if (typeof updates.city === "string") {
      sanitizedPayload.city = updates.city.trim() || null;
    }
    if (typeof updates.country === "string") {
      sanitizedPayload.country = updates.country.trim() || null;
    }
    if (updates.logo_url === null) {
      sanitizedPayload.logo_url = null;
    } else if (typeof updates.logo_url === "string") {
      sanitizedPayload.logo_url = updates.logo_url.trim() || null;
    }
    if (typeof updates.about_text === "string") {
      sanitizedPayload.about_text = updates.about_text.trim();
    }
    if (typeof updates.currency === "string") {
      sanitizedPayload.currency = updates.currency.trim();
    }
    if (typeof updates.timezone === "string") {
      sanitizedPayload.timezone = updates.timezone.trim();
    }
    if (typeof updates.business_type === "string") {
      sanitizedPayload.business_type = updates.business_type.trim();
    }
    if (updates.business_hours && typeof updates.business_hours === "object") {
      sanitizedPayload.business_hours = updates.business_hours;
    }
    if (typeof updates.slot_interval === "number") {
      sanitizedPayload.slot_interval = updates.slot_interval;
    }
    if (typeof updates.tax_rate === "number") {
      sanitizedPayload.tax_rate = updates.tax_rate;
    }
    if (typeof updates.monthly_revenue_goal === "number") {
      sanitizedPayload.monthly_revenue_goal = updates.monthly_revenue_goal;
    }

    let { data, error } = await supabase
      .from("shops")
      .update(sanitizedPayload)
      .eq("id", shopId)
      .eq("owner_id", ownerId)
      .select()
      .single();

    if (error && error.message && error.message.toLowerCase().includes("business_type")) {
      delete sanitizedPayload.business_type;
      const retryResult = await supabase
        .from("shops")
        .update(sanitizedPayload)
        .eq("id", shopId)
        .eq("owner_id", ownerId)
        .select()
        .single();
      data = retryResult.data;
      error = retryResult.error;
    }

    if (error) {
      console.error("Failed to update shop in Supabase:", error);
      throw new Error(error.message || "Failed to update shop.");
    }

    return data as Shop;
  },

  /**
   * Deletes a shop owned by the current authenticated user.
   */
  deleteShop: async (shopId: string): Promise<boolean> => {
    if (!supabase) {
      throw new Error("Supabase client is not initialized.");
    }

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      throw new Error("User must be authenticated to delete a shop.");
    }

    const ownerId = userData.user.id;

    const { error } = await supabase
      .from("shops")
      .delete()
      .eq("id", shopId)
      .eq("owner_id", ownerId);

    if (error) {
      console.error("Failed to delete shop in Supabase:", error);
      throw new Error(error.message || "Failed to delete shop.");
    }

    clearShopCache();
    return true;
  },

  /**
   * Realtime subscription to shop changes for the current owner
   */
  subscribeToShop: (ownerId: string, onUpdate: (shop: Shop) => void) => {
    if (!supabase || !ownerId) return () => {};

    const channel = supabase.channel(`shop-owner-${ownerId}-${Date.now()}`);
    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "shops",
        filter: `owner_id=eq.${ownerId}`,
      },
      (payload) => {
        if (payload.new && Object.keys(payload.new).length > 0) {
          onUpdate(payload.new as Shop);
        }
      }
    );
    channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  },
};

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
  business_type?: string | null;
  currency: string;
  timezone: string;
  business_hours?: BusinessHours;
  slot_interval?: number;
  tax_rate?: number;
  monthly_revenue_goal?: number;
  created_at?: string;
  updated_at?: string;
}

export interface CreateShopInput {
  name: string;
  slug?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  country?: string;
  logo_url?: string;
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
  logo_url?: string;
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
   * Generates a unique slug for a given shop name using a SECURITY DEFINER
   * function, because RLS only lets an owner see their own shop.
   */
  generateUniqueSlug: async (name: string): Promise<string> => {
    const fallback = slugifyShopName(name);
    const { data, error } = await supabase.rpc("generate_unique_shop_slug", {
      p_name: name,
    });

    if (error) {
      console.warn("Could not generate a unique slug, using local fallback:", error.message);
      return fallback;
    }

    return (data as string) || fallback;
  },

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
   * Creates a new shop for the authenticated user.
   * Derives owner_id directly from the authenticated session (cannot be forged by the client).
   */
  createShop: async (input: CreateShopInput): Promise<Shop> => {
    if (!supabase) {
      throw new Error("Supabase client is not initialized.");
    }

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      throw new Error("User must be authenticated to create a shop.");
    }

    const ownerId = userData.user.id;

    // Check if user already owns a shop
    const existingShop = await shopsService.getCurrentShop(ownerId);
    if (existingShop) {
      return existingShop;
    }

    // Determine a unique slug. The DB function can see all shops (RLS would
    // otherwise hide other tenants' slugs).
    let finalSlug = input.slug?.trim()
      ? slugifyShopName(input.slug)
      : await shopsService.generateUniqueSlug(input.name);

    const payload: Record<string, any> = {
      owner_id: ownerId,
      name: input.name.trim(),
      phone: input.phone?.trim() || null,
      email: input.email?.trim() || userData.user.email || null,
      address: input.address?.trim() || null,
      city: input.city?.trim() || null,
      country: input.country?.trim() || "Algeria",
      logo_url: input.logo_url?.trim() || null,
      currency: input.currency?.trim() || "DZD",
      timezone: input.timezone?.trim() || "Africa/Algiers",
      business_hours: input.business_hours ?? DEFAULT_BUSINESS_HOURS,
      slot_interval: Number(input.slot_interval || 30),
      tax_rate: Number(input.tax_rate ?? 19),
      monthly_revenue_goal: Number(input.monthly_revenue_goal || 0),
      business_type: input.business_type?.trim() || "Barber Shop",
    };

    // Handle races on the slug/owner unique indexes instead of surfacing a
    // raw 23505 error to the onboarding screen.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const { data, error } = await supabase
        .from("shops")
        .insert([{ ...payload, slug: finalSlug }])
        .select()
        .single();

      if (!error) {
        clearShopCache();
        return data as Shop;
      }

      if (error.code === "23505" && error.message.includes("shops_owner_unique_idx")) {
        const existing = await shopsService.getCurrentShop(ownerId);
        if (existing) return existing;
      }

      if (error.code === "23505") {
        finalSlug = await shopsService.generateUniqueSlug(`${input.name} ${attempt + 2}`);
        continue;
      }

      console.error("Failed to create shop in Supabase:", error);
      throw new Error(error.message || "Failed to create shop.");
    }

    throw new Error("Could not create a unique shop address. Please try a different name.");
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
    if (typeof updates.logo_url === "string") {
      sanitizedPayload.logo_url = updates.logo_url.trim() || null;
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

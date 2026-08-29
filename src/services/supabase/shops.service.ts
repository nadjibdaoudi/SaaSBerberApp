import { supabase } from "../../lib/supabase";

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
   * Generates a unique slug for a given shop name by testing against existing records
   */
  generateUniqueSlug: async (name: string): Promise<string> => {
    const baseSlug = slugifyShopName(name);
    if (!supabase) return baseSlug;

    let candidate = baseSlug;
    let counter = 1;
    let isUnique = false;

    while (!isUnique && counter <= 50) {
      const { data } = await supabase
        .from("shops")
        .select("id")
        .eq("slug", candidate)
        .maybeSingle();

      if (!data) {
        isUnique = true;
      } else {
        counter += 1;
        candidate = `${baseSlug}-${counter}`;
      }
    }

    return candidate;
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

    // Determine unique slug
    const finalSlug = input.slug?.trim()
      ? slugifyShopName(input.slug)
      : await shopsService.generateUniqueSlug(input.name);

    const payload: Record<string, any> = {
      owner_id: ownerId,
      name: input.name.trim(),
      slug: finalSlug,
      phone: input.phone?.trim() || null,
      email: input.email?.trim() || userData.user.email || null,
      address: input.address?.trim() || null,
      city: input.city?.trim() || null,
      country: input.country?.trim() || "Algeria",
      logo_url: input.logo_url?.trim() || null,
      currency: input.currency?.trim() || "DZD",
      timezone: input.timezone?.trim() || "Africa/Algiers",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (input.business_type) {
      payload.business_type = input.business_type.trim();
    }

    let { data, error } = await supabase
      .from("shops")
      .insert([payload])
      .select()
      .single();

    // Fallback if business_type column is not yet present on remote DB instance
    if (error && error.message && error.message.toLowerCase().includes("business_type")) {
      delete payload.business_type;
      const retryResult = await supabase
        .from("shops")
        .insert([payload])
        .select()
        .single();
      data = retryResult.data;
      error = retryResult.error;
    }

    if (error) {
      console.error("Failed to create shop in Supabase:", error);
      throw new Error(error.message || "Failed to create shop.");
    }

    return data as Shop;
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

    return true;
  },

  /**
   * Realtime subscription to shop changes for the current owner
   */
  subscribeToShop: (ownerId: string, onUpdate: (shop: Shop) => void) => {
    if (!supabase || !ownerId) return () => {};

    const channel = supabase
      .channel(`shop-owner-${ownerId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "shops",
          filter: `owner_id=eq.${ownerId}`,
        },
        (payload) => {
          if (payload.new) {
            onUpdate(payload.new as Shop);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  },
};

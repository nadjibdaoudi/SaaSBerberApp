import { supabase } from "../../lib/supabase";
import { Shop, shopsService } from "./shops.service";

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ProfileWithShop extends Profile {
  shop: Shop | null;
}

export interface ProfileUpdateInput {
  full_name?: string;
  avatar_url?: string;
}

export const profilesService = {
  /**
   * Retrieves the profile and associated shop for the currently authenticated user.
   */
  getProfileWithShop: async (userId?: string): Promise<ProfileWithShop | null> => {
    const profile = await profilesService.getProfile(userId);
    if (!profile) return null;

    const shop = await shopsService.getCurrentShop(profile.id);
    return {
      ...profile,
      shop,
    };
  },

  /**
   * Retrieves the profile for the currently authenticated user.
   * Uses supabase.auth.getUser() and queries public.profiles table by user.id.
   */
  getProfile: async (userId?: string): Promise<Profile | null> => {
    if (!supabase) {
      console.warn("Supabase client is not initialized.");
      return null;
    }

    try {
      let targetId = userId;

      if (!targetId) {
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError || !userData.user) {
          return null;
        }
        targetId = userData.user.id;
      }

      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", targetId)
        .single();

      if (error) {
        // If profile doesn't exist yet, attempt to self-heal/bootstrap profile from user session metadata
        if (error.code === "PGRST116") {
          const { data: authUser } = await supabase.auth.getUser();
          if (authUser?.user && authUser.user.id === targetId) {
            return await profilesService.ensureProfile(authUser.user);
          }
        }
        console.warn("Error fetching profile from Supabase:", error.message);
        return null;
      }

      return data as Profile;
    } catch (err: any) {
      console.error("Unexpected error in getProfile:", err);
      return null;
    }
  },

  /**
   * Updates full_name and/or avatar_url for the authenticated user.
   * Strictly enforces that the profile ID cannot be altered by the client.
   */
  updateProfile: async (updates: ProfileUpdateInput): Promise<Profile | null> => {
    if (!supabase) {
      throw new Error("Supabase client is not initialized.");
    }

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      throw new Error("User must be authenticated to update profile.");
    }

    const userId = userData.user.id;

    // Filter only allowed fields to guarantee client cannot alter id, email or created_at directly
    const sanitizedPayload: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (typeof updates.full_name === "string") {
      sanitizedPayload.full_name = updates.full_name.trim();
    }

    if (typeof updates.avatar_url === "string") {
      sanitizedPayload.avatar_url = updates.avatar_url.trim();
    }

    const { data, error } = await supabase
      .from("profiles")
      .update(sanitizedPayload)
      .eq("id", userId)
      .select()
      .single();

    if (error) {
      // If row doesn't exist yet in the database, insert it
      if (error.code === "PGRST116") {
        const { data: inserted, error: insertError } = await supabase
          .from("profiles")
          .insert([
            {
              id: userId,
              email: userData.user.email ?? null,
              full_name: updates.full_name ?? "",
              avatar_url: updates.avatar_url ?? "",
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ])
          .select()
          .single();

        if (insertError) {
          throw new Error(insertError.message);
        }
        return inserted as Profile;
      }
      throw new Error(error.message);
    }

    return data as Profile;
  },

  /**
   * Helper to ensure a profile record exists for an authenticated user.
   */
  ensureProfile: async (user: { id: string; email?: string | null; user_metadata?: Record<string, any> }): Promise<Profile | null> => {
    if (!supabase || !user?.id) return null;

    try {
      const metadata = user.user_metadata || {};
      const fullName = metadata.full_name || metadata.name || "";
      const avatarUrl = metadata.avatar_url || metadata.picture || "";

      const { data, error } = await supabase
        .from("profiles")
        .upsert(
          {
            id: user.id,
            email: user.email || null,
            full_name: fullName,
            avatar_url: avatarUrl,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "id" }
        )
        .select()
        .single();

      if (error) {
        console.warn("Could not ensure profile:", error.message);
        return null;
      }

      return data as Profile;
    } catch (err: any) {
      console.warn("Unexpected error in ensureProfile:", err);
      return null;
    }
  },

  /**
   * Subscribes to real-time changes to the current user's profile.
   */
  subscribeToProfile: (userId: string, onUpdate: (profile: Profile) => void) => {
    if (!supabase || !userId) return () => {};

    const channel = supabase.channel(`profile-${userId}-${Date.now()}`);
    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "profiles",
        filter: `id=eq.${userId}`,
      },
      (payload) => {
        if (payload.new && Object.keys(payload.new).length > 0) {
          onUpdate(payload.new as Profile);
        }
      }
    );
    channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  },
};

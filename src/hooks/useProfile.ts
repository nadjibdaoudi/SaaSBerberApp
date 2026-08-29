import { useState, useEffect, useCallback } from "react";
import { supabase } from "../lib/supabase";
import { profilesService, Profile, ProfileUpdateInput } from "../services/supabase/profiles.service";

export function useProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  const fetchProfile = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData?.user) {
        setProfile(null);
        setUserId(null);
        setLoading(false);
        return;
      }

      const currentUserId = userData.user.id;
      setUserId(currentUserId);

      const userProfile = await profilesService.getProfile(currentUserId);

      if (userProfile) {
        setProfile(userProfile);
      } else {
        // Fallback placeholder profile from session user metadata if DB record is pending
        const meta = userData.user.user_metadata || {};
        setProfile({
          id: currentUserId,
          email: userData.user.email ?? null,
          full_name: meta.full_name || meta.name || userData.user.email?.split("@")[0] || "User",
          avatar_url: meta.avatar_url || meta.picture || null,
          created_at: userData.user.created_at,
          updated_at: new Date().toISOString(),
        });
      }
    } catch (err: any) {
      console.error("useProfile fetch error:", err);
      setError(err.message || "Failed to load profile");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();

    if (!supabase) return;

    // Listen for auth state changes
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "TOKEN_REFRESHED") {
        fetchProfile();
      } else if (event === "SIGNED_OUT") {
        setProfile(null);
        setUserId(null);
        setLoading(false);
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [fetchProfile]);

  // Subscribe to real-time changes if userId is present
  useEffect(() => {
    if (!userId) return;

    const unsubscribe = profilesService.subscribeToProfile(userId, (updatedProfile) => {
      setProfile((prev) => ({ ...prev, ...updatedProfile }));
    });

    return () => {
      unsubscribe();
    };
  }, [userId]);

  const updateProfile = useCallback(
    async (input: ProfileUpdateInput): Promise<boolean> => {
      try {
        setUpdating(true);
        setError(null);

        const updated = await profilesService.updateProfile(input);
        if (updated) {
          setProfile(updated);
          return true;
        }
        return false;
      } catch (err: any) {
        console.error("useProfile update error:", err);
        setError(err.message || "Failed to update profile");
        return false;
      } finally {
        setUpdating(false);
      }
    },
    []
  );

  return {
    profile,
    loading,
    updating,
    error,
    userId,
    fetchProfile,
    updateProfile,
  };
}

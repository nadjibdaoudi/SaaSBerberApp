import { useState, useEffect, useCallback } from "react";
import { supabase } from "../lib/supabase";
import { shopsService, Shop, CreateShopInput, UpdateShopInput } from "../services/supabase/shops.service";

export function useShop() {
  const [shop, setShop] = useState<Shop | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ownerId, setOwnerId] = useState<string | null>(null);

  const fetchShop = useCallback(async (): Promise<Shop | null> => {
    if (!supabase) {
      setLoading(false);
      return null;
    }

    try {
      setLoading(true);
      setError(null);

      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData?.user) {
        setShop(null);
        setOwnerId(null);
        setLoading(false);
        return null;
      }

      const currentOwnerId = userData.user.id;
      setOwnerId(currentOwnerId);

      const currentShop = await shopsService.getCurrentShop(currentOwnerId);
      setShop(currentShop);
      return currentShop;
    } catch (err: any) {
      console.error("useShop fetch error:", err);
      setError(err.message || "Failed to load shop");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchShop();

    if (!supabase) return;

    // Listen for auth state changes
    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "TOKEN_REFRESHED") {
        fetchShop();
      } else if (event === "SIGNED_OUT") {
        setShop(null);
        setOwnerId(null);
        setLoading(false);
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [fetchShop]);

  // Subscribe to real-time changes to the current owner's shop
  useEffect(() => {
    if (!ownerId) return;

    const unsubscribe = shopsService.subscribeToShop(ownerId, (updatedShop) => {
      setShop(updatedShop);
    });

    return () => {
      unsubscribe();
    };
  }, [ownerId]);

  const createShop = useCallback(
    async (input: CreateShopInput): Promise<Shop> => {
      try {
        setSaving(true);
        setError(null);

        const newShop = await shopsService.createShop(input);
        setShop(newShop);
        return newShop;
      } catch (err: any) {
        console.error("useShop create error:", err);
        const errMsg = err.message || "Failed to create shop";
        setError(errMsg);
        throw new Error(errMsg);
      } finally {
        setSaving(false);
      }
    },
    []
  );

  const updateShop = useCallback(
    async (updates: UpdateShopInput): Promise<Shop> => {
      if (!shop) {
        throw new Error("No active shop found to update");
      }

      try {
        setSaving(true);
        setError(null);

        const updated = await shopsService.updateShop(shop.id, updates);
        setShop(updated);
        return updated;
      } catch (err: any) {
        console.error("useShop update error:", err);
        const errMsg = err.message || "Failed to update shop";
        setError(errMsg);
        throw new Error(errMsg);
      } finally {
        setSaving(false);
      }
    },
    [shop]
  );

  const deleteShop = useCallback(async (): Promise<boolean> => {
    if (!shop) {
      throw new Error("No active shop found to delete");
    }

    try {
      setSaving(true);
      setError(null);

      const success = await shopsService.deleteShop(shop.id);
      if (success) {
        setShop(null);
      }
      return success;
    } catch (err: any) {
      console.error("useShop delete error:", err);
      const errMsg = err.message || "Failed to delete shop";
      setError(errMsg);
      throw new Error(errMsg);
    } finally {
      setSaving(false);
    }
  }, [shop]);

  return {
    shop,
    hasShop: !!shop,
    loading,
    saving,
    error,
    ownerId,
    fetchShop,
    createShop,
    updateShop,
    deleteShop,
  };
}

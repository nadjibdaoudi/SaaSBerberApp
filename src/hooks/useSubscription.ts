import { useState, useEffect, useCallback } from "react";
import { subscriptionsService, SubscriptionInfo } from "../services/supabase/subscriptions.service";
import { useShop } from "./useShop";

export function useSubscription() {
  const { shop } = useShop();
  const [subscriptionInfo, setSubscriptionInfo] = useState<SubscriptionInfo>(
    subscriptionsService.getSubscriptionInfo(null)
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSubscription = useCallback(async () => {
    if (!shop?.id) {
      setSubscriptionInfo(subscriptionsService.getSubscriptionInfo(null));
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const info = await subscriptionsService.getCurrentSubscription(shop.id);
      setSubscriptionInfo(info);
    } catch (err: any) {
      console.error("useSubscription error:", err);
      setError(err.message || "Failed to load subscription info");
    } finally {
      setLoading(false);
    }
  }, [shop?.id]);

  useEffect(() => {
    fetchSubscription();
  }, [fetchSubscription]);

  return {
    ...subscriptionInfo,
    loading,
    error,
    refetch: fetchSubscription,
  };
}

import { supabase } from "../../lib/supabase";

export type PlanType = "trial" | "six_months" | "yearly";
export type StatusType = "trialing" | "active" | "expired" | "cancelled" | "none";

export interface Subscription {
  id: string;
  shop_id: string;
  plan: PlanType;
  status: StatusType;
  start_date: string;
  end_date: string;
  trial_used: boolean;
  payment_provider?: string;
  payment_reference?: string;
  created_at?: string;
  updated_at?: string;
}

export interface SubscriptionInfo {
  subscription: Subscription | null;
  plan: PlanType | "none";
  status: StatusType;
  start_date: string | null;
  end_date: string | null;
  days_remaining: number;
  is_active: boolean;
  is_trial: boolean;
  is_expired: boolean;
}

export const subscriptionsService = {
  /**
   * Calculates the effective subscription status and details
   */
  getSubscriptionInfo: (sub: Subscription | null): SubscriptionInfo => {
    if (!sub) {
      return {
        subscription: null,
        plan: "none",
        status: "none",
        start_date: null,
        end_date: null,
        days_remaining: 0,
        is_active: false,
        is_trial: false,
        is_expired: true,
      };
    }

    const now = new Date();
    const endDate = new Date(sub.end_date);
    const startDate = new Date(sub.start_date);
    
    // Calculate days remaining (0 if expired)
    const diffTime = endDate.getTime() - now.getTime();
    const daysRemaining = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));

    // Effective status
    let effectiveStatus = sub.status;
    if ((sub.status === "trialing" || sub.status === "active") && endDate <= now) {
      effectiveStatus = "expired";
    }

    const isActive = effectiveStatus === "active" || effectiveStatus === "trialing";
    const isTrial = effectiveStatus === "trialing";
    const isExpired = effectiveStatus === "expired" || effectiveStatus === "cancelled";

    return {
      subscription: sub,
      plan: sub.plan,
      status: effectiveStatus,
      start_date: startDate.toISOString(),
      end_date: endDate.toISOString(),
      days_remaining: daysRemaining,
      is_active: isActive,
      is_trial: isTrial,
      is_expired: isExpired,
    };
  },

  /**
   * Helper that just answers "does this shop have an active subscription?"
   */
  hasActiveSubscription: (sub: Subscription | null): boolean => {
    const info = subscriptionsService.getSubscriptionInfo(sub);
    return info.is_active;
  },

  /**
   * Retrieves the current subscription for a given shop
   */
  getCurrentSubscription: async (shopId: string): Promise<SubscriptionInfo> => {
    if (!supabase || !shopId) {
      return subscriptionsService.getSubscriptionInfo(null);
    }

    try {
      // Get the most recent relevant subscription
      // Ordering by created_at DESC to get the latest in case of multiple
      const { data, error } = await supabase
        .from("subscriptions")
        .select("*")
        .eq("shop_id", shopId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        console.error("Error retrieving subscription:", error);
        return subscriptionsService.getSubscriptionInfo(null);
      }

      return subscriptionsService.getSubscriptionInfo(data as Subscription);
    } catch (err) {
      console.error("Unexpected error in getCurrentSubscription:", err);
      return subscriptionsService.getSubscriptionInfo(null);
    }
  },
};

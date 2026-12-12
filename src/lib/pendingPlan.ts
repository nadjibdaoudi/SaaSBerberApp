import type { PlanType } from "../services/supabase/subscriptions.service";

const STORAGE_KEY = "barberhub_pending_plan";

export type SignupPlan = PlanType;

/**
 * Remembers the plan picked on the pricing page (or in the signup form) until
 * the owner has a shop. Layout then sends the upgrade request automatically.
 */
export function setPendingPlan(plan: SignupPlan): void {
  if (typeof window === "undefined") return;
  try {
    if (plan === "trial") {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, plan);
    }
  } catch {
    // Private mode / storage disabled: signup still works, just without a plan request.
  }
}

export function getPendingPlan(): SignupPlan | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    if (value === "trial" || value === "six_months" || value === "yearly") {
      return value;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearPendingPlan(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

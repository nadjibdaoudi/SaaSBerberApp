import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import {
  CheckCircle2,
  Circle,
  Clock,
  Image as ImageIcon,
  Scissors,
  Store,
  Users,
  ArrowRight,
  Sparkles,
  ShieldCheck,
  CalendarClock,
  AlertTriangle,
} from "lucide-react";
import { useShopContext } from "../../contexts/ShopContext";
import { useSubscription } from "../../hooks/useSubscription";
import {
  ONBOARDING_STEPS,
  type OnboardingStep,
} from "../../services/supabase/onboarding.service";
import { useI18n } from "../../i18n";

interface SetupChecklistProps {
  onNavigate?: (page: string) => void;
}

const STEP_META: Record<
  OnboardingStep,
  { label: string; description: string; icon: typeof Store }
> = {
  business: {
    label: "Business details",
    description: "Shop name, owner and contact information.",
    icon: Store,
  },
  hours: {
    label: "Opening hours",
    description: "The hours that drive public booking slots.",
    icon: Clock,
  },
  services: {
    label: "Services & prices",
    description: "What clients can book and what it costs.",
    icon: Scissors,
  },
  team: {
    label: "Barbers & staff",
    description: "The people who take appointments.",
    icon: Users,
  },
  logo: {
    label: "Shop logo",
    description: "A logo for the dashboard and public page.",
    icon: ImageIcon,
  },
};

/**
 * Dashboard card that shows the owner which onboarding steps are still open
 * and links back into the resumable setup wizard. It stays hidden once the
 * shop has completed onboarding, so established shops are unaffected.
 */
export function SetupChecklist({ onNavigate }: SetupChecklistProps) {
  const { shop } = useShopContext();
  const { t } = useI18n();

  const { completed, skipped, remaining, resolvedCount } = useMemo(() => {
    const completedSet = new Set(shop?.onboarding_completed_steps ?? []);
    const skippedSet = new Set(shop?.onboarding_skipped_steps ?? []);
    const open = ONBOARDING_STEPS.filter(
      (step) => !completedSet.has(step) && !skippedSet.has(step)
    );
    return {
      completed: completedSet,
      skipped: skippedSet,
      remaining: open,
      resolvedCount: ONBOARDING_STEPS.length - open.length,
    };
  }, [shop?.onboarding_completed_steps, shop?.onboarding_skipped_steps]);

  if (!shop) return null;
  if (shop.onboarding_completed_at && remaining.length === 0) return null;

  const total = ONBOARDING_STEPS.length;
  const percent = Math.round((resolvedCount / total) * 100);

  return (
    <Card className="border-l-4 border-l-primary">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary" />
              {t("Finish setting up your shop")}
            </CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              {remaining.length === 0
                ? t("Everything is filled in. Open the review step to finish.")
                : remaining.length === 1
                  ? t("{count} step left. You can complete them now or resume later.", { count: remaining.length })
                  : t("{count} steps left. You can complete them now or resume later.", { count: remaining.length })}
            </p>
          </div>
          <Badge variant="secondary">
            {t("{done}/{total} done", { done: resolvedCount, total })}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>

        <ul className="space-y-2">
          {ONBOARDING_STEPS.map((step) => {
            const meta = STEP_META[step];
            const Icon = meta.icon;
            const isDone = completed.has(step);
            const isSkipped = skipped.has(step);
            return (
              <li
                key={step}
                className="flex items-start gap-3 rounded-lg border border-border/60 px-3 py-2"
              >
                <span className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{t(meta.label)}</p>
                  <p className="text-xs text-muted-foreground">{t(meta.description)}</p>
                </div>
                <span className="mt-0.5 flex items-center gap-1 text-xs font-medium">
                  {isDone ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span className="text-emerald-600">{t("Done")}</span>
                    </>
                  ) : isSkipped ? (
                    <span className="text-muted-foreground">{t("Skipped")}</span>
                  ) : (
                    <>
                      <Circle className="h-4 w-4 text-muted-foreground" />
                      <span className="text-muted-foreground">{t("To do")}</span>
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>

        <Button onClick={() => onNavigate?.("setup")} className="w-full sm:w-auto">
          {remaining.length === 0 ? t("Review setup") : t("Continue setup")}
          <ArrowRight className="w-4 h-4 ml-2" />
        </Button>
      </CardContent>
    </Card>
  );
}

/**
 * Compact subscription / trial summary for the dashboard. Payment activation
 * stays manual, so this only reports the state and links to the plan screen.
 */
export function SubscriptionStatusCard({ onNavigate }: SetupChecklistProps) {
  const subscription = useSubscription();
  const { t } = useI18n();

  if (subscription.loading && !subscription.subscription) {
    return null;
  }

  const planLabel =
    subscription.plan === "trial"
      ? t("7-Day Free Trial")
      : subscription.plan === "six_months"
        ? t("6-Month Plan")
        : subscription.plan === "yearly"
          ? t("Annual Plan")
          : t("No plan");

  const expired = subscription.is_expired;
  const endingSoon = subscription.is_active && subscription.days_remaining <= 7;

  return (
    <Card
      className={`border-l-4 ${
        expired ? "border-l-red-500" : subscription.is_trial ? "border-l-blue-500" : "border-l-emerald-500"
      }`}
    >
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-primary" />
              {t("Subscription")}
            </CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              {subscription.is_trial && subscription.is_active
                ? t("You are on the free trial. Activate a plan to keep every feature.")
                : expired
                  ? t("Your plan has expired. Choose a plan to restore full access.")
                  : t("Your shop plan and billing status.")}
            </p>
          </div>
          <Badge
            variant={expired ? "destructive" : subscription.is_active ? "secondary" : "outline"}
          >
            {expired ? t("Expired") : subscription.is_trial ? t("Trial") : t(subscription.status)}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{t("Plan")}</p>
            <p className="text-sm font-semibold text-foreground">{planLabel}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{t("Days left")}</p>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <CalendarClock className="w-4 h-4 text-muted-foreground" />
              {expired ? 0 : subscription.days_remaining}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{t("Ends")}</p>
            <p className="text-sm font-semibold text-foreground">
              {subscription.end_date
                ? new Date(subscription.end_date).toLocaleDateString()
                : "—"}
            </p>
          </div>
        </div>

        {endingSoon && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span>
              {subscription.days_remaining === 1
                ? t("{days} day left. Plans are activated after the payment is confirmed.", {
                    days: subscription.days_remaining,
                  })
                : t("{days} days left. Plans are activated after the payment is confirmed.", {
                    days: subscription.days_remaining,
                  })}
            </span>
          </div>
        )}

        <Button
          variant={expired ? "default" : "outline"}
          onClick={() => onNavigate?.("subscription")}
          className="w-full sm:w-auto"
        >
          {expired ? t("Choose a plan") : t("Manage subscription")}
          <ArrowRight className="w-4 h-4 ml-2" />
        </Button>
      </CardContent>
    </Card>
  );
}

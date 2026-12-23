import { useEffect, useState } from "react";
import { useSubscription } from "../../hooks/useSubscription";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Modal } from "./ui/modal";
import { Sparkles, Zap, Star, Check, AlertCircle, Clock, CalendarDays, Send, XCircle, Loader2 } from "lucide-react";
import {
  subscriptionsService,
  type RequestedPlan,
  type SubscriptionRequest,
} from "../../services/supabase/subscriptions.service";
import { useShopContext } from "../../contexts/ShopContext";
import { useToast } from "../../hooks/useToast";
import { ToastContainer } from "../../components/ToastContainer";
import { useI18n } from "../../i18n";

const planLabel = (
  plan: RequestedPlan,
  t: (key: string, vars?: Record<string, string | number>) => string
) => (plan === "six_months" ? t("6-Month Plan") : t("Annual Plan"));

const planPrice = (plan: RequestedPlan) => (plan === "six_months" ? "$99" : "$189");

export function Subscription() {
  const { plan, status, start_date, end_date, days_remaining, is_active, is_trial, is_expired, loading } = useSubscription();
  const { shop } = useShopContext();
  const { toasts, showToast, removeToast } = useToast();
  const { t } = useI18n();
  const [pendingRequest, setPendingRequest] = useState<SubscriptionRequest | null>(null);
  const [requestedPlan, setRequestedPlan] = useState<RequestedPlan | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!shop?.id) {
      setPendingRequest(null);
      return;
    }

    let active = true;
    subscriptionsService
      .getPendingRequest(shop.id)
      .then((request) => {
        if (active) setPendingRequest(request);
      })
      .catch((error: any) => {
        console.error("Failed to load plan request:", error);
        if (active) showToast(error.message || t("Could not load your plan request"), "error");
      });

    return () => {
      active = false;
    };
  }, [shop?.id, showToast, t]);

  const handleRequestPlan = async () => {
    if (!requestedPlan || requesting) return;

    try {
      setRequesting(true);
      await subscriptionsService.requestPlan(requestedPlan);
      if (shop?.id) {
        const request = await subscriptionsService.getPendingRequest(shop.id);
        setPendingRequest(request);
      }
      setRequestedPlan(null);
      showToast(t("Request sent. We will contact you to complete the payment."), "success");
    } catch (error: any) {
      console.error("Failed to request plan:", error);
      showToast(error.message || t("Could not send the plan request"), "error");
    } finally {
      setRequesting(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!pendingRequest || cancelling) return;

    try {
      setCancelling(true);
      await subscriptionsService.cancelRequest(pendingRequest.id);
      setPendingRequest(null);
      showToast(t("Plan request cancelled"), "success");
    } catch (error: any) {
      console.error("Failed to cancel plan request:", error);
      showToast(error.message || t("Could not cancel the plan request"), "error");
    } finally {
      setCancelling(false);
    }
  };

  const availablePlans = [
    {
      name: "Free Trial",
      price: "0",
      period: "7 Days",
      description: "Perfect to get started",
      features: [
        "Full Feature Access",
        "Unlimited Appointments",
        "Staff Management",
        "Basic Reports"
      ],
      cta: "Current Plan",
      popular: false,
      icon: Sparkles,
      gradient: "from-emerald-500/10 to-teal-500/10",
      buttonVariant: "outline" as const,
      isCurrent: plan === "trial",
    },
    {
      name: "6-Month Plan",
      price: "99",
      period: "per 6 months",
      description: "Best for growing shops",
      features: [
        "Everything in Free Trial",
        "Advanced Inventory Management",
        "Staff Performance Tracking",
        "SMS Notifications"
      ],
      cta: "Upgrade Plan",
      popular: false,
      icon: Zap,
      gradient: "from-emerald-600/10 to-green-600/10",
      buttonVariant: "default" as const,
      isCurrent: plan === "six_months",
    },
    {
      name: "Annual Plan",
      price: "189",
      period: "per year",
      description: "Maximum value & features",
      features: [
        "Everything in 6-Month Plan",
        "Advanced Analytics Dashboard",
        "Multi-Branch Support",
        "Save $9 per year"
      ],
      cta: "Upgrade Plan",
      popular: true,
      icon: Star,
      gradient: "from-emerald-500 to-teal-500",
      buttonVariant: "default" as const,
      isCurrent: plan === "yearly",
    }
  ];

  const formatDate = (dateString: string | null) => {
    if (!dateString) return t("N/A");
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  };

  const getStatusBadge = () => {
    if (is_trial && !is_expired) {
      return <Badge className="bg-blue-500 hover:bg-blue-600">{t("Free Trial Active")}</Badge>;
    }
    if (is_active && !is_expired) {
      return <Badge className="bg-emerald-500 hover:bg-emerald-600">{t("Active")}</Badge>;
    }
    if (is_expired) {
      return <Badge variant="destructive">{t("Expired")}</Badge>;
    }
    return <Badge variant="secondary">{t("Unknown")}</Badge>;
  };

  const getPlanName = () => {
    if (plan === "trial") return t("7-Day Free Trial");
    if (plan === "six_months") return t("6 Months");
    if (plan === "yearly") return t("1 Year");
    return t("None");
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t("Subscription & Billing")}</h1>
        <p className="text-muted-foreground mt-1">
          {t("Manage your plan and billing details for your shop.")}
        </p>
      </div>

      {loading ? (
        <Card className="animate-pulse">
          <CardHeader>
            <div className="h-6 w-1/4 bg-muted rounded mb-2"></div>
            <div className="h-4 w-1/3 bg-muted rounded"></div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="h-4 w-full bg-muted rounded"></div>
            <div className="h-4 w-full bg-muted rounded"></div>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className={`border-l-4 ${is_expired ? 'border-l-red-500' : is_trial ? 'border-l-blue-500' : 'border-l-emerald-500'}`}>
            <CardHeader className="pb-4 border-b">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-xl flex items-center gap-2">
                    {t("Current Plan: {plan}", { plan: getPlanName() })}
                  </CardTitle>
                  <CardDescription className="mt-1">
                    {t("Your subscription overview and status.")}
                  </CardDescription>
                </div>
                <div>{getStatusBadge()}</div>
              </div>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <div className="space-y-1">
                  <p className="text-sm font-medium text-muted-foreground">{t("Status")}</p>
                  <p className="font-semibold capitalize">{t(status)}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-muted-foreground">{t("Start Date")}</p>
                  <p className="font-semibold flex items-center gap-1.5">
                    <CalendarDays className="w-4 h-4 text-muted-foreground" />
                    {formatDate(start_date)}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-muted-foreground">{t("End Date")}</p>
                  <p className="font-semibold flex items-center gap-1.5">
                    <CalendarDays className="w-4 h-4 text-muted-foreground" />
                    {formatDate(end_date)}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-muted-foreground">{t("Days Remaining")}</p>
                  <p className="font-semibold flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-muted-foreground" />
                    {days_remaining === 1
                      ? t("{days} day", { days: days_remaining })
                      : t("{days} days", { days: days_remaining })}
                  </p>
                </div>
              </div>

              {is_expired && (
                <div className="mt-6 flex items-center gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <div className="text-sm font-medium">
                    {t("Your subscription has expired. Please upgrade your plan to continue using the platform.")}
                  </div>
                </div>
              )}

              {pendingRequest && (
                <div className="mt-6 flex flex-col gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <Clock className="w-5 h-5 flex-shrink-0" />
                    <div className="text-sm">
                      <p className="font-semibold">
                        {t("{plan} requested", { plan: planLabel(pendingRequest.requested_plan, t) })}
                      </p>
                      <p className="text-amber-700/80 dark:text-amber-400/80">
                        {t(
                          "Sent {date}. Your current plan stays in place until the payment is confirmed.",
                          { date: new Date(pendingRequest.created_at).toLocaleDateString() }
                        )}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleCancelRequest()}
                    disabled={cancelling}
                  >
                    {cancelling ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <XCircle className="w-4 h-4 mr-2" />
                    )}
                    {t("Cancel Request")}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="mt-8">
            <h2 className="text-xl font-bold mb-6">{t("Available Plans")}</h2>
            <div className="grid md:grid-cols-3 gap-6">
              {availablePlans.map((availablePlan, index) => {
                const Icon = availablePlan.icon;
                const isCurrent = availablePlan.isCurrent;
                
                return (
                  <Card
                    key={index}
                    className={`relative overflow-hidden transition-all duration-300 ${
                      availablePlan.popular
                        ? "border-emerald-500/50 shadow-lg shadow-emerald-500/10"
                        : "hover:border-emerald-500/30"
                    } ${isCurrent ? "ring-2 ring-primary ring-offset-2" : ""}`}
                  >
                    {availablePlan.popular && (
                      <div className="absolute top-0 right-0 left-0">
                        <div className="bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-[10px] font-bold py-1 px-4 text-center tracking-wider">
                          <Star className="w-3 h-3 inline mr-1 fill-current" />
                          {t("MOST POPULAR")}
                        </div>
                      </div>
                    )}
                    <CardHeader className={availablePlan.popular ? "pt-10" : "pt-6"}>
                      <div
                        className={`w-12 h-12 rounded-xl bg-gradient-to-br ${availablePlan.gradient} flex items-center justify-center mb-4`}
                      >
                        <Icon
                          className={`w-6 h-6 ${
                            availablePlan.popular ? "text-emerald-400" : "text-emerald-600"
                          }`}
                        />
                      </div>
                      <h3 className="text-xl font-bold mb-1">{t(availablePlan.name)}</h3>
                      <p className="text-muted-foreground text-sm mb-4">{t(availablePlan.description)}</p>
                      <div className="mb-6">
                        <div className="flex items-baseline gap-1">
                          <span className="text-4xl font-bold bg-gradient-to-r from-emerald-600 to-teal-600 bg-clip-text text-transparent">
                            ${availablePlan.price}
                          </span>
                          <span className="text-muted-foreground text-sm">
                            {t(availablePlan.period)}
                          </span>
                        </div>
                      </div>
                      <Button
                        variant={isCurrent ? "outline" : availablePlan.buttonVariant}
                        className={`w-full ${
                          availablePlan.popular && !isCurrent
                            ? "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700"
                            : ""
                        }`}
                        disabled={
                          isCurrent ||
                          availablePlan.price === "0" ||
                          !!pendingRequest ||
                          requesting
                        }
                        onClick={() => {
                          if (!isCurrent && availablePlan.price !== "0") {
                            setRequestedPlan(
                              availablePlan.name === "6-Month Plan" ? "six_months" : "yearly"
                            );
                          }
                        }}
                      >
                        {isCurrent
                          ? t("Current Plan")
                          : availablePlan.price === "0"
                            ? t("Trial Unavailable")
                            : pendingRequest
                              ? t("Request Pending")
                              : t(availablePlan.cta)}
                      </Button>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {availablePlan.features.map((feature, idx) => (
                        <div key={idx} className="flex items-start gap-3">
                          <div
                            className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${
                              availablePlan.popular
                                ? "bg-emerald-500/20 text-emerald-500"
                                : "bg-emerald-500/10 text-emerald-600"
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </div>
                          <span className="text-sm text-foreground/80">{t(feature)}</span>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </>
      )}

      <Modal
        isOpen={!!requestedPlan}
        onClose={() => {
          if (!requesting) setRequestedPlan(null);
        }}
        title={t("Request a plan")}
        description={t("Payment is arranged with our team before the plan is activated.")}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setRequestedPlan(null)}
              disabled={requesting}
            >
              {t("Cancel")}
            </Button>
            <Button onClick={() => void handleRequestPlan()} disabled={requesting}>
              {requesting ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Send className="w-4 h-4 mr-2" />
              )}
              {t("Send Request")}
            </Button>
          </>
        }
      >
        {requestedPlan && (
          <div className="space-y-4">
            <div className="rounded-xl border p-4">
              <div className="flex items-center justify-between">
                <span className="font-semibold">{planLabel(requestedPlan, t)}</span>
                <span className="font-bold">{planPrice(requestedPlan)}</span>
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                {requestedPlan === "six_months"
                  ? t("6 months of access, starting after payment.")
                  : t("12 months of access, starting after payment.")}
              </p>
            </div>
            <ol className="list-decimal list-inside space-y-2 text-sm text-muted-foreground">
              <li>{t("Send the request from here.")}</li>
              <li>{t("We contact you to arrange the payment.")}</li>
              <li>{t("The plan starts as soon as the payment is confirmed.")}</li>
            </ol>
            <p className="text-xs text-muted-foreground">
              {t("Your current plan is not changed by sending a request.")}
            </p>
          </div>
        )}
      </Modal>

      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </div>
  );
}

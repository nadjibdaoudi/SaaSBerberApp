import { Check, Sparkles, Star, Zap } from "lucide-react";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader } from "./ui/card";
import { Badge } from "./ui/badge";
import { setPendingPlan, type SignupPlan } from "../../lib/pendingPlan";
import { useI18n } from "../../i18n";

interface PricingProps {
  onNavigate?: (page: string) => void;
}

export function Pricing({ onNavigate }: PricingProps) {
  const { t } = useI18n();
  const plans = [
    {
      name: t("Free Trial"),
      price: "0",
      period: t("7 Days"),
      description: t("Perfect to get started"),
      features: [
        t("Full Feature Access"),
        t("Unlimited Appointments"),
        t("Staff Management"),
        t("Inventory Tracking"),
        t("Basic Reports"),
        t("Email Support"),
        t("No Credit Card Required")
      ],
      cta: t("Start Free Trial"),
      plan: "trial" as SignupPlan,
      popular: false,
      icon: Sparkles,
      gradient: "from-emerald-500/10 to-teal-500/10",
      buttonVariant: "outline" as const
    },
    {
      name: t("6-Month Plan"),
      price: "99",
      period: t("per 6 months"),
      description: t("Best for growing shops"),
      features: [
        t("Everything in Free Trial"),
        t("Unlimited Appointments"),
        t("Advanced Inventory Management"),
        t("Staff Performance Tracking"),
        t("Reports & Analytics"),
        t("Priority Support"),
        t("Custom Branding"),
        t("SMS Notifications")
      ],
      cta: t("Choose Plan"),
      plan: "six_months" as SignupPlan,
      popular: false,
      icon: Zap,
      gradient: "from-emerald-600/10 to-green-600/10",
      buttonVariant: "default" as const
    },
    {
      name: t("Annual Plan"),
      price: "189",
      period: t("per year"),
      description: t("Maximum value & features"),
      features: [
        t("Everything in 6-Month Plan"),
        t("Advanced Analytics Dashboard"),
        t("Multi-Branch Support"),
        t("Premium 24/7 Support"),
        t("API Access"),
        t("White Label Options"),
        t("Custom Integrations"),
        t("Dedicated Account Manager"),
        t("Save $9 per year")
      ],
      cta: t("Choose Plan"),
      plan: "yearly" as SignupPlan,
      popular: true,
      icon: Star,
      gradient: "from-emerald-500 to-teal-500",
      buttonVariant: "default" as const
    }
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-emerald-950/5 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Top Navigation */}
        <div className="flex justify-between items-center mb-8">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-teal-500 rounded-xl flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold">Barber Hub</span>
          </div>
          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={() => onNavigate?.("login")}
            >
              {t("Sign In")}
            </Button>
            <Button
              className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700"
              onClick={() => onNavigate?.("register")}
            >
              {t("Get Started")}
            </Button>
          </div>
        </div>

        {/* Header */}
        <div className="text-center mb-16 pt-12">
          <Badge className="mb-4 bg-emerald-500/10 text-emerald-600 border-emerald-500/20 px-4 py-1.5">
            <Sparkles className="w-3.5 h-3.5 mr-1.5" />
            {t("Pricing Plans")}
          </Badge>
          <h1 className="text-5xl font-bold mb-4 bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            {t("Choose Your Perfect Plan")}
          </h1>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            {t("Start with a free trial, no credit card required. Upgrade anytime to unlock premium features.")}
          </p>
        </div>

        {/* Pricing Cards */}
        <div className="grid md:grid-cols-3 gap-8 mb-16">
          {plans.map((plan, index) => {
            const Icon = plan.icon;
            return (
              <Card
                key={index}
                className={`relative overflow-hidden transition-all duration-300 hover:shadow-2xl ${
                  plan.popular
                    ? "border-emerald-500/50 shadow-xl shadow-emerald-500/10 scale-105 md:scale-110"
                    : "hover:border-emerald-500/30 hover:scale-105"
                }`}
              >
                {/* Popular Badge */}
                {plan.popular && (
                  <div className="absolute top-0 right-0 left-0">
                    <div className="bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-semibold py-2 px-4 text-center">
                      <Star className="w-3.5 h-3.5 inline mr-1 fill-current" />
                      {t("MOST POPULAR")}
                    </div>
                  </div>
                )}

                <CardHeader className={plan.popular ? "pt-14" : "pt-6"}>
                  {/* Icon */}
                  <div
                    className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${plan.gradient} flex items-center justify-center mb-4 ${
                      plan.popular ? "shadow-lg shadow-emerald-500/30" : ""
                    }`}
                  >
                    <Icon
                      className={`w-7 h-7 ${
                        plan.popular ? "text-emerald-400" : "text-emerald-600"
                      }`}
                    />
                  </div>

                  {/* Plan Name */}
                  <h3 className="text-2xl font-bold mb-2">{plan.name}</h3>
                  <p className="text-muted-foreground text-sm mb-4">{plan.description}</p>

                  {/* Price */}
                  <div className="mb-6">
                    <div className="flex items-baseline gap-2">
                      <span className="text-5xl font-bold bg-gradient-to-r from-emerald-600 to-teal-600 bg-clip-text text-transparent">
                        ${plan.price}
                      </span>
                      <span className="text-muted-foreground text-sm">
                        {plan.period}
                      </span>
                    </div>
                  </div>

                  {/* CTA Button */}
                  <Button
                    variant={plan.buttonVariant}
                    className={`w-full mb-6 ${
                      plan.popular
                        ? "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-lg shadow-emerald-500/30"
                        : ""
                    }`}
                    size="lg"
                    onClick={() => {
                      setPendingPlan(plan.plan);
                      onNavigate?.("register");
                    }}
                  >
                    {plan.cta}
                  </Button>
                </CardHeader>

                <CardContent className="space-y-3">
                  {/* Features List */}
                  {plan.features.map((feature, idx) => (
                    <div key={idx} className="flex items-start gap-3">
                      <div
                        className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${
                          plan.popular
                            ? "bg-emerald-500/20 text-emerald-500"
                            : "bg-emerald-500/10 text-emerald-600"
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-sm text-foreground/80">{feature}</span>
                    </div>
                  ))}
                </CardContent>

                {/* Decorative gradient */}
                {plan.popular && (
                  <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-gradient-to-br from-emerald-500/20 to-teal-500/20 rounded-full blur-3xl" />
                )}
              </Card>
            );
          })}
        </div>

        {/* FAQ Section */}
        <div className="text-center max-w-3xl mx-auto">
          <h2 className="text-2xl font-bold mb-4">{t("Questions?")}</h2>
          <p className="text-muted-foreground mb-6">
            {t("Our team is here to help you choose the right plan for your barbershop.")}
          </p>
          <div className="flex gap-4 justify-center">
            <Button variant="outline" size="lg">
              {t("Contact Sales")}
            </Button>
            <Button
              variant="default"
              size="lg"
              className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700"
            >
              {t("View Full Comparison")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

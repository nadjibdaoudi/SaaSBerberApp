import { useState } from "react";
import {
  Scissors,
  Star,
  Mail,
  Phone,
  HelpCircle,
  Shield,
  CheckCircle2,
  X,
  Loader2,
  MessageSquare,
  Lock,
  UserPlus,
  Store,
  Building2,
  MapPin
} from "lucide-react";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { supabase } from "../../lib/supabase";
import {
  clearPendingPlan,
  getPendingPlan,
  setPendingPlan,
  type SignupPlan,
} from "../../lib/pendingPlan";
import { clearShopDraft, saveShopDraft } from "../../lib/onboardingDraft";
import { shopsService } from "../../services/supabase/shops.service";
import { useI18n } from "../../i18n";

const SIGNUP_PLANS: { value: SignupPlan; label: string; price: string }[] = [
  { value: "trial", label: "Free Trial", price: "7 days" },
  { value: "six_months", label: "6 Months", price: "$99" },
  { value: "yearly", label: "1 Year", price: "$189" },
];

interface LoginProps {
  onNavigate?: (page: string) => void;
  initialMode?: "signin" | "signup";
}

export function Login({ onNavigate, initialMode = "signin" }: LoginProps) {
  const { t } = useI18n();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">(initialMode);
  const [loadingProvider, setLoadingProvider] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [activeLegalModal, setActiveLegalModal] = useState<"terms" | "privacy" | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [shopName, setShopName] = useState("");
  const [shopPhone, setShopPhone] = useState("");
  const [shopCity, setShopCity] = useState("");
  const [shopAddress, setShopAddress] = useState("");
  const [shopCurrency, setShopCurrency] = useState("DZD");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [signupPlan, setSignupPlan] = useState<SignupPlan>(
    () => getPendingPlan() ?? "trial"
  );

  const chooseSignupPlan = (plan: SignupPlan) => {
    setSignupPlan(plan);
    if (plan === "trial") clearPendingPlan();
    else setPendingPlan(plan);
  };

  const handleOAuthSignIn = async (providerName: "Google" | "Facebook") => {
    setErrorMsg(null);

    if (!supabase) {
      console.error("Supabase client is not initialized.");
      setErrorMsg(
        t("Authentication service is temporarily unavailable. Please check your connection.")
      );
      return;
    }

    let provider: "google" | "facebook" = "google";
    if (providerName === "Facebook") provider = "facebook";

    try {
      setLoadingProvider(providerName);
      if (mode === "signup") {
        chooseSignupPlan(signupPlan);
      }
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: window.location.origin,
        },
      });

      if (error) {
        throw error;
      }
    } catch (error: any) {
      console.error(`Supabase OAuth error for ${providerName}:`, error);
      setErrorMsg(
        error?.message
          ? t("{provider} sign-in failed: {message}", {
              provider: providerName,
              message: error.message,
            })
          : t("{provider} sign-in failed. Please try again.", {
              provider: providerName,
            })
      );
      setLoadingProvider(null);
    }
  };

  const handleEmailAuth = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    setEmailNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setErrorMsg(t("Please enter a valid email address."));
      return;
    }
    if (mode === "forgot") {
      try {
        setEmailBusy(true);
        const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
        setEmailNotice(
          t("If this email is registered, a reset link is on its way. Check your inbox and spam folder.")
        );
      } catch (error: any) {
        setErrorMsg(error?.message || t("Could not send the reset email."));
      } finally {
        setEmailBusy(false);
      }
      return;
    }

    if (password.length < 6) {
      setErrorMsg(t("The password must be at least 6 characters long."));
      return;
    }

    try {
      setEmailBusy(true);

      if (mode === "signup") {
        const ownerName = fullName.trim() || trimmedEmail.split("@")[0];

        if (ownerName.length < 2) {
          setErrorMsg(t("Please enter your full name."));
          return;
        }
        if (shopName.trim().length < 2) {
          setErrorMsg(t("Please enter your shop name."));
          return;
        }
        if (shopPhone.replace(/\D/g, "").length < 6) {
          setErrorMsg(t("Please enter a valid shop phone number."));
          return;
        }
        if (shopCity.trim().length < 2) {
          setErrorMsg(t("Please enter your city."));
          return;
        }

        chooseSignupPlan(signupPlan);

        const draft = {
          shopName: shopName.trim(),
          ownerName,
          phone: shopPhone.trim(),
          city: shopCity.trim(),
          address: shopAddress.trim(),
          currency: shopCurrency,
          country: "Algeria",
          businessType: "Barber Shop",
          email: trimmedEmail.toLowerCase(),
        };

        // Keep the shop details until the shop exists. With email confirmation
        // enabled the session only appears after the owner confirms the link,
        // so the draft (and the auth metadata below) is what lets Layout create
        // the shop automatically on the first confirmed sign-in.
        saveShopDraft(draft);

        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              full_name: ownerName,
              shop_name: draft.shopName,
              shop_owner_name: ownerName,
              shop_phone: draft.phone,
              shop_city: draft.city,
              shop_address: draft.address,
              shop_currency: draft.currency,
              shop_country: draft.country,
              shop_business_type: draft.businessType,
            },
          },
        });
        if (error) throw error;

        // When "Confirm email" is disabled in Supabase, a session is returned
        // immediately: create the shop now. The RPC is idempotent, so a retry
        // from Layout or the setup screen can never create a second shop.
        if (data.session) {
          try {
            await shopsService.createShop({
              name: draft.shopName,
              owner_name: ownerName,
              phone: draft.phone,
              email: trimmedEmail,
              address: draft.address,
              city: draft.city,
              country: draft.country,
              currency: draft.currency,
              business_type: draft.businessType,
            });
            clearShopDraft();
          } catch (shopError: any) {
            console.error("Automatic shop creation failed:", shopError);
            setEmailNotice(
              t("Your account is ready, but we could not create the shop automatically. Open the setup screen to retry.")
            );
          }
          return;
        }

        // When "Confirm email" is enabled, the user must confirm before signing
        // in. The shop is created automatically after the confirmed sign-in.
        setEmailNotice(
          t("Account created. Check your inbox for a confirmation link. Your shop will be created automatically after you confirm and sign in.")
        );
        setPassword("");
        setMode("signin");
        if (onNavigate) onNavigate("login");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) throw error;
        // The auth listener in Layout switches to the dashboard.
      }
    } catch (error: any) {
      console.error("Supabase email auth error:", error);
      const message: string = error?.message || t("Authentication failed.");
      if (message.toLowerCase().includes("email not confirmed")) {
        setErrorMsg(
          t("Your email is not confirmed yet. Open the confirmation link we sent you, then sign in.")
        );
      } else if (message.toLowerCase().includes("invalid login credentials")) {
        setErrorMsg(t("Incorrect email or password."));
      } else {
        setErrorMsg(message);
      }
    } finally {
      setEmailBusy(false);
    }
  };

  const testimonials = [
    {
      quote: t(
        "Excellent experience. The platform makes managing my appointments and staff schedules much easier."
      ),
      author: "Karim Benali",
      role: t("Barbershop Owner"),
      rating: 5,
    },
    {
      quote: t(
        "Simple, fast and professional. Everything I need for daily operations is organized in one place."
      ),
      author: "Samir Rahmani",
      role: t("Studio Founder & Master Barber"),
      rating: 5,
    },
    {
      quote: t(
        "The transition was seamless. It has significantly reduced no-shows and simplified our client management."
      ),
      author: "Yassine Meziani",
      role: t("Barber Salon Director"),
      rating: 5,
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-950 via-slate-900 to-teal-950 text-white flex flex-col justify-between p-4 sm:p-6 md:p-10 relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-emerald-500/15 rounded-full blur-3xl" />
        <div className="absolute top-1/2 -right-32 w-96 h-96 bg-teal-500/15 rounded-full blur-3xl" />
        <div className="absolute -bottom-32 left-1/3 w-96 h-96 bg-emerald-600/10 rounded-full blur-3xl" />
      </div>

      {/* Top Navigation Bar */}
      <header className="relative z-10 max-w-6xl w-full mx-auto flex items-center justify-between py-2">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-gradient-to-br from-emerald-500 to-teal-500 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-500/30">
            <Scissors className="w-6 h-6 text-white" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-white block leading-tight">
              Barber Hub
            </span>
            <span className="text-xs text-emerald-300/70 font-medium">
              {t("Management Platform")}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsContactOpen(true)}
            className="text-emerald-200/80 hover:text-white hover:bg-emerald-500/10 gap-1.5"
          >
            <HelpCircle className="w-4 h-4 text-emerald-400" />
            <span>{t("Contact Us")}</span>
          </Button>
        </div>
      </header>

      {/* Main Authentication & Social Proof Area */}
      <main className="relative z-10 max-w-6xl w-full mx-auto my-auto py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          
          {/* Left Column: Sign In / Sign Up Card */}
          <div className="lg:col-span-5 w-full max-w-md mx-auto lg:max-w-none">
            <Card className="border-emerald-500/20 bg-slate-900/75 backdrop-blur-xl shadow-2xl rounded-2xl overflow-hidden">
              <div className="p-6 sm:p-8 space-y-6">
                
                {/* Header */}
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-medium">
                    {mode === "signin" ? (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>{t("Secure Sign In")}</span>
                      </>
                    ) : mode === "signup" ? (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>{t("New Business Account")}</span>
                      </>
                    ) : (
                      <>
                        <Mail className="w-3.5 h-3.5" />
                        <span>{t("Password Recovery")}</span>
                      </>
                    )}
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                    {mode === "signin"
                      ? t("Welcome to Barber Hub")
                      : mode === "signup"
                        ? t("Create Your Account")
                        : t("Reset your password")}
                  </h1>
                  <p className="text-sm text-emerald-200/70">
                    {mode === "signin"
                      ? t("Sign in to manage your appointments, staff, and barbershop operations.")
                      : mode === "signup"
                        ? t("Sign up with your preferred provider to set up your business profile.")
                        : t("Enter the email linked to your account and we will send you a secure reset link.")}
                  </p>
                </div>

                {/* Error message alert */}
                {errorMsg && (
                  <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-200 text-sm flex items-start gap-2.5 animate-in fade-in duration-200">
                    <span className="w-2 h-2 rounded-full bg-red-400 mt-1.5 flex-shrink-0" />
                    <span className="flex-1">{errorMsg}</span>
                  </div>
                )}

                {/* Social Sign-In Buttons */}
                {mode !== "forgot" && (
                <div className="space-y-3 pt-2">
                  
                  {/* Google */}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!!loadingProvider}
                    onClick={() => handleOAuthSignIn("Google")}
                    className="w-full h-12 bg-slate-800/60 hover:bg-slate-800 border-emerald-500/25 hover:border-emerald-500/50 text-white font-medium shadow-sm transition-all flex items-center justify-center gap-3 rounded-xl"
                  >
                    {loadingProvider === "Google" ? (
                      <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
                    ) : (
                      <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24">
                        <path
                          fill="#EA4335"
                          d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.8 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.3 8.9 5 12 5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.3 14.8c-.2-.7-.4-1.5-.4-2.3 0-.8.1-1.6.4-2.3L1.6 7.4C.6 9.4 0 11.6 0 14s.6 4.6 1.6 6.6l3.7-2.8z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.3-6.7-5.2L1.6 16C3.5 19.8 7.4 23 12 23z"
                        />
                      </svg>
                    )}
                    <span>{t("Continue with Google")}</span>
                  </Button>

                  {/* Facebook */}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!!loadingProvider}
                    onClick={() => handleOAuthSignIn("Facebook")}
                    className="w-full h-12 bg-slate-800/60 hover:bg-slate-800 border-emerald-500/25 hover:border-emerald-500/50 text-white font-medium shadow-sm transition-all flex items-center justify-center gap-3 rounded-xl"
                  >
                    {loadingProvider === "Facebook" ? (
                      <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
                    ) : (
                      <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24">
                        <path
                          fill="#1877F2"
                          d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.09 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.25h3.33l-.53 3.49h-2.8V24C19.61 23.09 24 18.1 24 12.07z"
                        />
                      </svg>
                    )}
                    <span>{t("Continue with Facebook")}</span>
                  </Button>
                </div>
                )}

                {/* Email / password fallback */}
                {mode !== "forgot" && (
                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center" aria-hidden="true">
                    <div className="w-full border-t border-emerald-500/15" />
                  </div>
                  <div className="relative flex justify-center">
                    <span className="bg-slate-900 px-3 text-[11px] uppercase tracking-wider text-emerald-200/50">
                      {t("or use email")}
                    </span>
                  </div>
                </div>
                )}

                <form onSubmit={handleEmailAuth} className="space-y-3">
                  {mode === "signup" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="full-name" className="text-xs font-semibold text-emerald-100">
                        {t("Full name")}
                      </Label>
                      <Input
                        id="full-name"
                        type="text"
                        autoComplete="name"
                        placeholder={t("e.g. Karim Benali")}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="bg-slate-800/70 border-emerald-500/25 focus:border-emerald-400 text-white placeholder:text-slate-500 rounded-xl"
                      />
                    </div>
                  )}

                  {mode === "signup" && (
                    <div className="space-y-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-100">
                        <Store className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{t("Business details")}</span>
                        <span className="ml-auto text-[10px] font-normal text-emerald-200/50">
                          {t("Your shop is created automatically")}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="shop-name" className="text-xs font-semibold text-emerald-100">
                          {t("Shop name")}
                        </Label>
                        <div className="relative">
                          <Store className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400/60" />
                          <Input
                            id="shop-name"
                            type="text"
                            placeholder={t("e.g. Royal Fade Studio")}
                            value={shopName}
                            onChange={(e) => setShopName(e.target.value)}
                            className="pl-9 bg-slate-800/70 border-emerald-500/25 focus:border-emerald-400 text-white placeholder:text-slate-500 rounded-xl"
                            required
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label htmlFor="shop-phone" className="text-xs font-semibold text-emerald-100">
                            {t("Shop phone")}
                          </Label>
                          <div className="relative">
                            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400/60" />
                            <Input
                              id="shop-phone"
                              type="tel"
                              placeholder="+213 555 123 456"
                              value={shopPhone}
                              onChange={(e) => setShopPhone(e.target.value)}
                              className="pl-9 bg-slate-800/70 border-emerald-500/25 focus:border-emerald-400 text-white placeholder:text-slate-500 rounded-xl"
                              required
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="shop-city" className="text-xs font-semibold text-emerald-100">
                            {t("City")}
                          </Label>
                          <div className="relative">
                            <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400/60" />
                            <Input
                              id="shop-city"
                              type="text"
                              placeholder={t("e.g. Algiers")}
                              value={shopCity}
                              onChange={(e) => setShopCity(e.target.value)}
                              className="pl-9 bg-slate-800/70 border-emerald-500/25 focus:border-emerald-400 text-white placeholder:text-slate-500 rounded-xl"
                              required
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label htmlFor="shop-currency" className="text-xs font-semibold text-emerald-100">
                            {t("Currency")}
                          </Label>
                          <select
                            id="shop-currency"
                            value={shopCurrency}
                            onChange={(e) => setShopCurrency(e.target.value)}
                            className="w-full h-10 px-3 bg-slate-800/70 border border-emerald-500/25 focus:border-emerald-400 text-white rounded-xl text-sm focus:outline-none transition-colors"
                          >
                            <option value="DZD" className="bg-slate-900 text-white">{t("DZD — Algerian dinar")}</option>
                            <option value="EUR" className="bg-slate-900 text-white">{t("EUR — Euro")}</option>
                            <option value="USD" className="bg-slate-900 text-white">{t("USD — US dollar")}</option>
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="shop-address" className="text-xs font-semibold text-emerald-100 flex items-center justify-between">
                            <span>{t("Address")}</span>
                            <span className="text-[10px] font-normal text-emerald-200/50">{t("Optional")}</span>
                          </Label>
                          <div className="relative">
                            <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400/60" />
                            <Input
                              id="shop-address"
                              type="text"
                              placeholder={t("e.g. 12 Boulevard Didouche Mourad")}
                              value={shopAddress}
                              onChange={(e) => setShopAddress(e.target.value)}
                              className="pl-9 bg-slate-800/70 border-emerald-500/25 focus:border-emerald-400 text-white placeholder:text-slate-500 rounded-xl"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {mode === "signup" && (
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-emerald-100">
                        {t("Choose your plan")}
                      </Label>
                      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t("Subscription plan")}>
                        {SIGNUP_PLANS.map((plan) => {
                          const selected = signupPlan === plan.value;
                          return (
                            <button
                              key={plan.value}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => chooseSignupPlan(plan.value)}
                              className={`rounded-xl border px-2 py-2 text-left transition-colors ${
                                selected
                                  ? "border-emerald-400 bg-emerald-500/15 text-white"
                                  : "border-emerald-500/20 bg-slate-800/50 text-emerald-100/80 hover:border-emerald-500/40"
                              }`}
                            >
                              <span className="block text-[11px] font-semibold">{t(plan.label)}</span>
                              <span className="block text-[10px] text-emerald-200/60 mt-0.5">
                                {t(plan.price)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[10px] text-emerald-200/50">
                        {signupPlan === "trial"
                          ? t("Includes full access for 7 days, no card required.")
                          : t("We activate paid plans after confirming the payment with you.")}
                      </p>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="email" className="text-xs font-semibold text-emerald-100">
                      {t("Email")}
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="bg-slate-800/70 border-emerald-500/25 focus:border-emerald-400 text-white placeholder:text-slate-500 rounded-xl"
                      required
                    />
                  </div>

                  {mode !== "forgot" && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="password" className="text-xs font-semibold text-emerald-100">
                          {t("Password")}
                        </Label>
                        {mode === "signin" && (
                          <button
                            type="button"
                            onClick={() => {
                              setErrorMsg(null);
                              setEmailNotice(null);
                              setMode("forgot");
                            }}
                            className="text-[11px] text-emerald-400 hover:text-emerald-300 underline underline-offset-2 transition-colors"
                          >
                            {t("Forgot password?")}
                          </button>
                        )}
                      </div>
                      <Input
                        id="password"
                        type="password"
                        autoComplete={mode === "signup" ? "new-password" : "current-password"}
                        placeholder={t("At least 6 characters")}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="bg-slate-800/70 border-emerald-500/25 focus:border-emerald-400 text-white placeholder:text-slate-500 rounded-xl"
                        required
                        minLength={6}
                      />
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={emailBusy}
                    className="w-full h-12 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold rounded-xl shadow-lg shadow-emerald-500/20"
                  >
                    {emailBusy ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : mode === "forgot" ? (
                      t("Send reset link")
                    ) : mode === "signin" ? (
                      t("Sign in with email")
                    ) : (
                      t("Create account")
                    )}
                  </Button>
                </form>

                {emailNotice && (
                  <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-100 text-sm">
                    {emailNotice}
                  </div>
                )}

                {/* Toggle Sign In / Create Account */}
                <div className="pt-2 text-center text-xs text-emerald-200/70 border-t border-emerald-500/15">
                  {mode === "signin" ? (
                    <p>
                      {t("Don't have an account?")}{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg(null);
                          setMode("signup");
                          if (onNavigate) onNavigate("register");
                        }}
                        className="text-emerald-400 hover:text-emerald-300 font-semibold underline underline-offset-2 transition-colors ml-1"
                      >
                        {t("Create Account")}
                      </button>
                    </p>
                  ) : mode === "signup" ? (
                    <p>
                      {t("Already have an account?")}{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg(null);
                          setMode("signin");
                          if (onNavigate) onNavigate("login");
                        }}
                        className="text-emerald-400 hover:text-emerald-300 font-semibold underline underline-offset-2 transition-colors ml-1"
                      >
                        {t("Sign In")}
                      </button>
                    </p>
                  ) : (
                    <p>
                      {t("Remembered your password?")}{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg(null);
                          setEmailNotice(null);
                          setMode("signin");
                          if (onNavigate) onNavigate("login");
                        }}
                        className="text-emerald-400 hover:text-emerald-300 font-semibold underline underline-offset-2 transition-colors ml-1"
                      >
                        {t("Back to Sign In")}
                      </button>
                    </p>
                  )}
                </div>

                {/* Trust and security badges */}
                <div className="flex items-center justify-center gap-4 text-xs text-emerald-300/60">
                  <span className="flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5 text-emerald-400" />
                    {t("Encrypted Auth")}
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    {t("Instant Setup")}
                  </span>
                </div>

                {/* Legal note */}
                <p className="text-xs text-center text-emerald-200/50 pt-1 leading-relaxed">
                  {t("By continuing, you agree to our")}{" "}
                  <button
                    type="button"
                    onClick={() => setActiveLegalModal("terms")}
                    className="text-emerald-400 hover:text-emerald-300 underline underline-offset-2 transition-colors"
                  >
                    {t("Terms of Service")}
                  </button>{" "}
                  {t("and")}{" "}
                  <button
                    type="button"
                    onClick={() => setActiveLegalModal("privacy")}
                    className="text-emerald-400 hover:text-emerald-300 underline underline-offset-2 transition-colors"
                  >
                    {t("Privacy Policy")}
                  </button>
                  .
                </p>

              </div>
            </Card>
          </div>

          {/* Right Column: Customer Reviews / Testimonials */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-semibold uppercase tracking-wider">
                <Star className="w-3.5 h-3.5 fill-emerald-400 text-emerald-400" />
                <span>{t("Verified Feedback")}</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {t("Built for Barbers & Salon Professionals")}
              </h2>
              <p className="text-sm text-emerald-200/70 max-w-xl">
                {t("See how shop owners and master barbers streamline their business with Barber Hub.")}
              </p>
            </div>

            {/* Testimonials List */}
            <div className="grid gap-4 sm:gap-4">
              {testimonials.map((testimonial, idx) => (
                <Card
                  key={idx}
                  className="border-emerald-500/20 bg-slate-900/50 backdrop-blur-md rounded-xl p-5 hover:border-emerald-500/40 transition-colors"
                >
                  <CardContent className="p-0 space-y-3">
                    {/* Star Rating */}
                    <div className="flex items-center gap-1">
                      {Array.from({ length: testimonial.rating }).map((_, i) => (
                        <Star
                          key={i}
                          className="w-4 h-4 fill-emerald-400 text-emerald-400"
                        />
                      ))}
                    </div>

                    {/* Quote */}
                    <p className="text-sm text-emerald-100/90 leading-relaxed italic">
                      "{testimonial.quote}"
                    </p>

                    {/* Author info */}
                    <div className="flex items-center justify-between pt-1 border-t border-emerald-500/10">
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {testimonial.author}
                        </p>
                        <p className="text-xs text-emerald-300/70">
                          {testimonial.role}
                        </p>
                      </div>
                      <div className="w-8 h-8 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-xs font-bold text-emerald-300">
                        {testimonial.author.charAt(0)}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Quick Contact Prompt */}
            <div className="flex items-center justify-between p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/20">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/15 flex items-center justify-center text-emerald-300">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-medium text-white">{t("Need help getting started?")}</p>
                  <p className="text-xs text-emerald-200/60">{t("Our support team is available to assist you.")}</p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsContactOpen(true)}
                className="bg-transparent border-emerald-500/30 text-emerald-200 hover:bg-emerald-500/20 hover:text-white text-xs h-8"
              >
                {t("Contact Us")}
              </Button>
            </div>

          </div>

        </div>
      </main>

      {/* Footer / Legal Links */}
      <footer className="relative z-10 max-w-6xl w-full mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 py-4 text-xs text-emerald-200/40 border-t border-emerald-500/10">
        <p>{t("© {year} Barber Hub. All rights reserved.", { year: new Date().getFullYear() })}</p>
        <div className="flex items-center gap-6">
          <button
            onClick={() => setActiveLegalModal("terms")}
            className="hover:text-emerald-300 transition-colors"
          >
            {t("Terms of Service")}
          </button>
          <button
            onClick={() => setActiveLegalModal("privacy")}
            className="hover:text-emerald-300 transition-colors"
          >
            {t("Privacy Policy")}
          </button>
          <button
            onClick={() => setIsContactOpen(true)}
            className="hover:text-emerald-300 transition-colors"
          >
            {t("Contact Support")}
          </button>
        </div>
      </footer>

      {/* Contact Us Modal */}
      {isContactOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-slate-900 border border-emerald-500/30 rounded-2xl p-6 shadow-2xl relative space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-emerald-500/20">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/15 flex items-center justify-center text-emerald-400">
                  <Mail className="w-4 h-4" />
                </div>
                <h3 className="text-lg font-bold text-white">{t("Contact Us")}</h3>
              </div>
              <button
                onClick={() => setIsContactOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-emerald-200/60 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-emerald-200/80 leading-relaxed">
              {t("Have questions about Barber Hub, enterprise features, or need assistance? Reach out directly to our team:")}
            </p>

            <div className="space-y-3">
              <a
                href="mailto:support@barberhub.com"
                className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-800/60 hover:bg-slate-800 border border-emerald-500/20 transition-all text-sm group"
              >
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400 group-hover:bg-emerald-500/20">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-semibold text-white">{t("Email Support")}</p>
                  <p className="text-xs text-emerald-300/80">support@barberhub.com</p>
                </div>
              </a>

              <div className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-800/60 border border-emerald-500/20 text-sm">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                  <Phone className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-semibold text-white">{t("Direct Support Line")}</p>
                  <p className="text-xs text-emerald-300/80">{t("+1 (800) 555-0199 (Mon - Fri)")}</p>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <Button
                type="button"
                onClick={() => setIsContactOpen(false)}
                className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl"
              >
                {t("Close")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Legal Modal (Terms / Privacy) */}
      {activeLegalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-lg bg-slate-900 border border-emerald-500/30 rounded-2xl p-6 shadow-2xl relative space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-emerald-500/20 flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/15 flex items-center justify-center text-emerald-400">
                  <Shield className="w-4 h-4" />
                </div>
                <h3 className="text-lg font-bold text-white capitalize">
                  {activeLegalModal === "terms" ? t("Terms of Service") : t("Privacy Policy")}
                </h3>
              </div>
              <button
                onClick={() => setActiveLegalModal(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-emerald-200/60 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto pr-1 text-sm text-emerald-200/80 space-y-3 flex-1">
              {activeLegalModal === "terms" ? (
                <>
                  <p>
                    {t("Welcome to Barber Hub. By accessing or using our barbershop management platform, you agree to be bound by these Terms of Service.")}
                  </p>
                  <h4 className="font-semibold text-white pt-2">{t("1. Use of Service")}</h4>
                  <p>
                    {t("Barber Hub provides scheduling, point-of-sale, customer management, and analytics software for barbershops and salons. You agree to use the service in compliance with all applicable laws and regulations.")}
                  </p>
                  <h4 className="font-semibold text-white pt-2">{t("2. User Accounts & Security")}</h4>
                  <p>
                    {t("You are responsible for maintaining the security of your authentication credentials. Barber Hub utilizes industry-standard OAuth providers for account authentication.")}
                  </p>
                  <h4 className="font-semibold text-white pt-2">{t("3. Subscription & Billing")}</h4>
                  <p>
                    {t("Shop accounts are managed under shop-level subscription parameters. All features and data retention comply with our service level agreement.")}
                  </p>
                </>
              ) : (
                <>
                  <p>
                    {t("Your privacy is critically important to us. This Privacy Policy explains how Barber Hub collects, uses, and protects your information.")}
                  </p>
                  <h4 className="font-semibold text-white pt-2">{t("1. Information We Collect")}</h4>
                  <p>
                    {t("When you sign in via OAuth (Google or Facebook), we receive basic profile information (such as your name and email address) to authenticate your identity.")}
                  </p>
                  <h4 className="font-semibold text-white pt-2">{t("2. Data Security & Storage")}</h4>
                  <p>
                    {t("All business data, appointments, and client records are stored securely in encrypted cloud databases protected by Row-Level Security (RLS).")}
                  </p>
                  <h4 className="font-semibold text-white pt-2">{t("3. No Data Selling")}</h4>
                  <p>
                    {t("We do not sell, rent, or monetize your personal or shop data with third parties.")}
                  </p>
                </>
              )}
            </div>

            <div className="pt-2 flex-shrink-0">
              <Button
                type="button"
                onClick={() => setActiveLegalModal(null)}
                className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl"
              >
                {t("I Understand")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

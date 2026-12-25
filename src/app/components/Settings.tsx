import { useState, useEffect } from "react";
import { useProfile } from "../../hooks/useProfile";
import { useShopContext } from "../../contexts/ShopContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./ui/tabs";
import { supabase } from "../../lib/supabase";
import {
  User,
  Mail,
  Calendar,
  Clock,
  ShieldCheck,
  Camera,
  Save,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Loader2,
  KeyRound,
  Store,
  MapPin,
  Phone,
  Building2,
  Globe,
  Scissors,
  Hash,
  Percent,
  ExternalLink,
  Copy,
  Check,
  Link2,
  Images,
} from "lucide-react";
import {
  DEFAULT_BUSINESS_HOURS,
  type BusinessHours,
} from "../../services/supabase/shops.service";
import { useI18n } from "../../i18n";
import { ShopLogoManager } from "../../components/ShopLogoManager";
import { StyleLooksManager } from "../../components/StyleLooksManager";
import {
  buildArwahBookingUrl,
  copyTextToClipboard,
} from "../../lib/bookingLinks";

interface SettingsProps {
  onNavigate?: (page: string) => void;
}

const WEEK_DAYS = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 0, label: "Sun" },
];

function buildBusinessHours(
  open: string,
  close: string,
  closedDays: number[]
): BusinessHours {
  const hours: BusinessHours = {};
  for (let day = 0; day < 7; day += 1) {
    hours[String(day)] = {
      open,
      close,
      closed: closedDays.includes(day),
    };
  }
  return hours;
}

export function Settings({ onNavigate }: SettingsProps) {
  const { profile, loading: profileLoading, updating: profileUpdating, error: profileError, updateProfile, fetchProfile } = useProfile();
  const { shop, loading: shopLoading, saving: shopSaving, error: shopError, updateShop, createShop, fetchShop } = useShopContext();
  const { t, lang, setLang } = useI18n();

  // Profile Form State
  const [fullName, setFullName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [profileSaveSuccess, setProfileSaveSuccess] = useState(false);
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);

  // Shop Form State
  const [shopName, setShopName] = useState("");
  const [shopSlug, setShopSlug] = useState("");
  const [shopPhone, setShopPhone] = useState("");
  const [shopEmail, setShopEmail] = useState("");
  const [shopAddress, setShopAddress] = useState("");
  const [shopCity, setShopCity] = useState("");
  const [shopCountry, setShopCountry] = useState("");
  const [shopCurrency, setShopCurrency] = useState("DZD");
  const [shopTimezone, setShopTimezone] = useState("Africa/Algiers");
  const [shopMonthlyGoal, setShopMonthlyGoal] = useState("0");
  const [shopLogoUrl, setShopLogoUrl] = useState("");
  const [shopAboutText, setShopAboutText] = useState("");
  const [shopOpenTime, setShopOpenTime] = useState("09:00");
  const [shopCloseTime, setShopCloseTime] = useState("19:00");
  const [shopSlotInterval, setShopSlotInterval] = useState("15");
  const [shopTaxRate, setShopTaxRate] = useState("19");
  const [shopClosedDays, setShopClosedDays] = useState<number[]>([]);
  const [shopSaveSuccess, setShopSaveSuccess] = useState(false);
  const [shopSaveError, setShopSaveError] = useState<string | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [bookingLinkCopied, setBookingLinkCopied] = useState(false);

  const [isSigningOut, setIsSigningOut] = useState(false);

  const savedSlug = (shop?.slug || "").trim();
  const bookingUrl = buildArwahBookingUrl(savedSlug);
  const bookingSlugHasUnsavedChanges = Boolean(savedSlug) && shopSlug.trim() !== savedSlug;

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || "");
      setAvatarUrl(profile.avatar_url || "");
    }
  }, [profile]);

  const applyShopToForm = (source: typeof shop) => {
    if (!source) return;
    setShopName(source.name || "");
    setShopSlug(source.slug || "");
    setShopPhone(source.phone || "");
    setShopEmail(source.email || "");
    setShopAddress(source.address || "");
    setShopCity(source.city || "");
    setShopCountry(source.country || "Algeria");
    setShopCurrency(source.currency || "DZD");
    setShopTimezone(source.timezone || "Africa/Algiers");
    setShopMonthlyGoal(String(source.monthly_revenue_goal ?? 0));
    setShopLogoUrl(source.logo_url || "");
    setShopAboutText(source.about_text || "");

    const hours = source.business_hours ?? DEFAULT_BUSINESS_HOURS;
    const days = Object.entries(hours);
    const firstOpenDay = days.find(([, day]) => !day.closed)?.[1];
    setShopOpenTime(firstOpenDay?.open || "09:00");
    setShopCloseTime(firstOpenDay?.close || "19:00");
    setShopSlotInterval(String(source.slot_interval ?? 15));
    setShopTaxRate(String(source.tax_rate ?? 19));
    setShopClosedDays(
      days
        .filter(([, day]) => day.closed)
        .map(([day]) => Number(day))
        .filter((day) => Number.isFinite(day))
    );
  };

  // Load the form when the shop changes, but do not overwrite unsaved edits
  // when a logo upload updates the same shop row in place.
  useEffect(() => {
    applyShopToForm(shop);
  }, [shop?.id]);

  useEffect(() => {
    if (shop) setShopLogoUrl(shop.logo_url || "");
  }, [shop?.logo_url]);

  const toggleClosedDay = (day: number) => {
    setShopClosedDays((previous) =>
      previous.includes(day)
        ? previous.filter((value) => value !== day)
        : [...previous, day]
    );
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaveSuccess(false);
    setProfileSaveError(null);

    try {
      const success = await updateProfile({
        full_name: fullName,
        avatar_url: avatarUrl,
      });

      if (success) {
        setProfileSaveSuccess(true);
        setTimeout(() => setProfileSaveSuccess(false), 4000);
      } else {
        setProfileSaveError(t("Unable to save profile updates. Please try again."));
      }
    } catch (err: any) {
      setProfileSaveError(err.message || t("Failed to update profile"));
    }
  };

  const handleShopSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShopSaveSuccess(false);
    setShopSaveError(null);

    if (!shopName.trim()) {
      setShopSaveError(t("Shop name is required."));
      return;
    }

    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
    const slotInterval = Number(shopSlotInterval);
    const taxRate = Number(shopTaxRate);

    if (!timePattern.test(shopOpenTime) || !timePattern.test(shopCloseTime)) {
      setShopSaveError(t("Opening and closing times must use HH:MM."));
      return;
    }
    if (shopOpenTime >= shopCloseTime) {
      setShopSaveError(t("Closing time must be after the opening time."));
      return;
    }
    if (!Number.isFinite(slotInterval) || slotInterval < 5 || slotInterval > 240) {
      setShopSaveError(t("Booking spacing must be between 5 and 240 minutes."));
      return;
    }
    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
      setShopSaveError(t("VAT rate must be between 0 and 100."));
      return;
    }
    const logoValue = shopLogoUrl.trim();
    if (logoValue && !/^https?:\/\//i.test(logoValue)) {
      setShopSaveError(t("Logo URL must start with http:// or https://"));
      return;
    }
    if (shopAboutText.trim().length > 1000) {
      setShopSaveError(t("About Us text must be 1000 characters or fewer."));
      return;
    }

    try {
      const payload = {
        name: shopName.trim(),
        slug: shopSlug.trim() || undefined,
        phone: shopPhone.trim() || undefined,
        email: shopEmail.trim() || undefined,
        address: shopAddress.trim() || undefined,
        city: shopCity.trim() || undefined,
        country: shopCountry.trim() || undefined,
        currency: shopCurrency.trim() || "DZD",
        timezone: shopTimezone.trim() || "Africa/Algiers",
        business_hours: buildBusinessHours(shopOpenTime, shopCloseTime, shopClosedDays),
        slot_interval: slotInterval,
        tax_rate: taxRate,
        monthly_revenue_goal: Number(shopMonthlyGoal || 0),
        logo_url: logoValue || null,
        about_text: shopAboutText.trim(),
      };

      if (shop) {
        await updateShop(payload);
      } else {
        await createShop(payload);
      }

      setShopSaveSuccess(true);
      setTimeout(() => setShopSaveSuccess(false), 4000);
      await fetchShop();
    } catch (err: any) {
      setShopSaveError(err.message || t("Failed to save shop settings"));
    }
  };

  const handleSaveShopLogo = async (value: string | null) => {
    await updateShop({ logo_url: value });
  };

  const handleCopyBookingLink = async () => {
    if (!bookingUrl) return;
    try {
      await copyTextToClipboard(bookingUrl);
      setBookingLinkCopied(true);
      setTimeout(() => setBookingLinkCopied(false), 2500);
    } catch {
      setBookingLinkCopied(false);
    }
  };

  const handleResetShop = async () => {
    setShopSaveError(null);
    setShopSaveSuccess(false);
    const fresh = await fetchShop();
    applyShopToForm(fresh ?? shop);
  };

  const handleSignOut = async () => {
    try {
      setIsSigningOut(true);
      if (supabase) {
        await supabase.auth.signOut();
      }
      onNavigate?.("login");
    } catch (err) {
      console.error("Sign out error:", err);
      onNavigate?.("login");
    } finally {
      setIsSigningOut(false);
    }
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return t("N/A");
    try {
      return new Date(dateStr).toLocaleString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return dateStr;
    }
  };

  const getInitials = (name?: string | null) => {
    if (!name) return "U";
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  if (profileLoading && !profile && shopLoading && !shop) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-muted-foreground text-sm">{t("Loading workspace and profile data...")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("Settings & Workspace")}</h1>
          <p className="text-muted-foreground mt-1">
            {t("Manage your personal profile and configure your multi-tenant barber shop business.")}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={handleSignOut}
            disabled={isSigningOut}
            className="text-red-500 hover:text-red-600 hover:bg-red-500/10 border-red-500/20"
          >
            {isSigningOut ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <LogOut className="w-4 h-4 mr-2" />
            )}
            {t("Sign Out")}
          </Button>
        </div>
      </div>

      <Card className="shadow-sm">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold">{t("Interface Language")}</p>
              <p className="text-xs text-muted-foreground">
                {t("Choose the language used across your dashboard.")}
              </p>
            </div>
          </div>
          <div
            className="inline-flex rounded-xl border border-border bg-muted/40 p-1"
            role="group"
            aria-label={t("Interface Language")}
          >
            <button
              type="button"
              onClick={() => setLang("en")}
              aria-pressed={lang === "en"}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
                lang === "en"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLang("ar")}
              aria-pressed={lang === "ar"}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
                lang === "ar"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              العربية
            </button>
          </div>
        </CardContent>
      </Card>

      {!shop && !shopLoading && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <div className="text-sm font-medium">
            {t("No shop is linked to this account yet. Enter your shop details below and save to create it.")}
          </div>
        </div>
      )}

      <Tabs defaultValue="shop" className="space-y-6">
        <TabsList className="grid grid-cols-3 max-w-xl">
          <TabsTrigger value="shop" className="flex items-center gap-2">
            <Store className="w-4 h-4" />
            {t("Shop Details")}
          </TabsTrigger>
          <TabsTrigger value="gallery" className="flex items-center gap-2">
            <Images className="w-4 h-4" />
            {t("Style Gallery")}
          </TabsTrigger>
          <TabsTrigger value="profile" className="flex items-center gap-2">
            <User className="w-4 h-4" />
            {t("Profile")}
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Shop Settings */}
        <TabsContent value="shop" className="space-y-6">
          {shopSaveSuccess && (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 animate-in fade-in">
              <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
              <div className="text-sm font-medium">
                {t("Shop business details updated successfully in Supabase!")}
              </div>
            </div>
          )}

          {(shopSaveError || shopError) && (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <div className="text-sm font-medium">{shopSaveError || shopError}</div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Shop Quick Overview */}
            <Card className="md:col-span-1 shadow-sm">
              <CardHeader className="text-center pb-2">
                <CardTitle className="text-lg">{t("Shop Overview")}</CardTitle>
                <CardDescription>{t("Tenant details")}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col items-center text-center space-y-4 pt-2">
                <div className="w-24 h-24 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-sm overflow-hidden">
                  {shopLogoUrl ? (
                    <img
                      key={shopLogoUrl}
                      src={shopLogoUrl}
                      alt={shopName || t("Shop Logo")}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = "none";
                      }}
                    />
                  ) : (
                    <Scissors className="w-10 h-10" />
                  )}
                </div>

                <div className="space-y-1">
                  <h3 className="font-semibold text-lg">{shopName || shop?.name || t("My Barber Shop")}</h3>
                  <p className="text-xs text-muted-foreground font-mono bg-muted/60 px-2 py-0.5 rounded">
                    /{shopSlug || shop?.slug || "shop"}
                  </p>
                  <div className="pt-2 flex justify-center gap-2">
                    <Badge variant="secondary" className="text-xs font-normal">
                      <ShieldCheck className="w-3 h-3 mr-1 text-emerald-500" />
                      {t("Isolated Tenant")}
                    </Badge>
                  </div>
                </div>

                <div className="w-full border-t pt-4 space-y-2 text-xs text-left text-muted-foreground">
                  <div className="flex items-center justify-between">
                    <span>{t("Currency")}</span>
                    <strong className="text-foreground font-mono">{shop?.currency || "DZD"}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>{t("Timezone")}</span>
                    <span className="text-foreground">{shop?.timezone || "Africa/Algiers"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>{t("Created")}</span>
                    <span className="text-foreground">{formatDate(shop?.created_at).split(",")[0]}</span>
                  </div>
                </div>

                {bookingUrl && (
                  <div className="w-full border-t pt-4 space-y-2.5 text-left">
                    <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                      <Link2 className="w-4 h-4 text-primary" />
                      {t("Public booking link")}
                    </div>
                    <p
                      id="shop-booking-link-url"
                      className="rounded-lg bg-muted/60 px-2.5 py-2 text-[11px] font-mono text-muted-foreground break-all"
                    >
                      {bookingUrl}
                    </p>
                    <Button asChild size="sm" className="w-full">
                      <a
                        id="shop-booking-link-button"
                        href={bookingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="w-4 h-4" />
                        {t("Open booking website")}
                      </a>
                    </Button>
                    <Button
                      id="copy-booking-link-button"
                      type="button"
                      size="sm"
                      variant="outline"
                      className="w-full"
                      onClick={handleCopyBookingLink}
                    >
                      {bookingLinkCopied ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-500" />
                          {t("Booking link copied")}
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          {t("Copy booking link")}
                        </>
                      )}
                    </Button>
                    {bookingSlugHasUnsavedChanges && (
                      <p className="text-[11px] leading-snug text-amber-600 dark:text-amber-400">
                        {t("Save your changes to update the public booking link.")}
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Shop Edit Form */}
            <Card className="md:col-span-2 shadow-sm">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Store className="w-5 h-5 text-primary" />
                  <CardTitle>{t("Edit Shop Information")}</CardTitle>
                </div>
                <CardDescription>
                  {t("Modify your barber shop business location, contact info, and public slug.")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleShopSubmit} className="space-y-4">
                  <ShopLogoManager
                    logoUrl={shopLogoUrl}
                    onLogoChange={setShopLogoUrl}
                    onSaveLogo={handleSaveShopLogo}
                    shopId={shop?.id}
                    disabled={shopSaving}
                    onBusyChange={setLogoBusy}
                  />

                  <div className="space-y-1.5">
                    <Label htmlFor="shop-about-text-input">{t("About Us text")}</Label>
                    <Textarea
                      id="shop-about-text-input"
                      value={shopAboutText}
                      onChange={(e) => setShopAboutText(e.target.value)}
                      rows={4}
                      maxLength={1000}
                      placeholder={t("Shown in the About us section on your Arwah booking site. Leave empty to use the default text.")}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] text-muted-foreground">
                        {t("Shown in the About us section on your Arwah booking site. Leave empty to use the default text.")}
                      </p>
                      <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                        {shopAboutText.trim().length}/1000
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="shop-name-input">{t("Shop Name *")}</Label>
                      <div className="relative">
                        <Store className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          id="shop-name-input"
                          type="text"
                          value={shopName}
                          onChange={(e) => setShopName(e.target.value)}
                          className="pl-9"
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="shop-slug-input">{t("Shop Slug (Unique URL)")}</Label>
                      <div className="relative">
                        <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          id="shop-slug-input"
                          type="text"
                          value={shopSlug}
                          onChange={(e) => setShopSlug(e.target.value)}
                          className="pl-9 font-mono text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="shop-phone-input">{t("Phone Number")}</Label>
                      <div className="relative">
                        <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          id="shop-phone-input"
                          type="tel"
                          value={shopPhone}
                          onChange={(e) => setShopPhone(e.target.value)}
                          className="pl-9"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="shop-email-input">{t("Business Email")}</Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          id="shop-email-input"
                          type="email"
                          value={shopEmail}
                          onChange={(e) => setShopEmail(e.target.value)}
                          className="pl-9"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="shop-address-input">{t("Street Address")}</Label>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="shop-address-input"
                        type="text"
                        value={shopAddress}
                        onChange={(e) => setShopAddress(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="shop-city-input">{t("City")}</Label>
                      <div className="relative">
                        <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          id="shop-city-input"
                          type="text"
                          value={shopCity}
                          onChange={(e) => setShopCity(e.target.value)}
                          className="pl-9"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="shop-country-input">{t("Country")}</Label>
                      <div className="relative">
                        <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          id="shop-country-input"
                          type="text"
                          value={shopCountry}
                          onChange={(e) => setShopCountry(e.target.value)}
                          className="pl-9"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="shop-currency-input">{t("Currency Code")}</Label>
                      <Input
                        id="shop-currency-input"
                        type="text"
                        value={shopCurrency}
                        onChange={(e) => setShopCurrency(e.target.value)}
                        className="font-mono"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="shop-timezone-input">{t("Timezone")}</Label>
                      <Input
                        id="shop-timezone-input"
                        type="text"
                        value={shopTimezone}
                        onChange={(e) => setShopTimezone(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="pt-4 mt-2 border-t space-y-4">
                    <div>
                      <h4 className="text-sm font-semibold flex items-center gap-2">
                        <Clock className="w-4 h-4 text-muted-foreground" />
                        {t("Booking hours, slots & VAT")}
                      </h4>
                      <p className="text-xs text-muted-foreground mt-1">
                        {t("These hours control the times customers can book on your public website. Every appointment keeps its exact service duration; the spacing below is only the minimum gap between bookings.")}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="shop-open-time">{t("Opening time")}</Label>
                        <Input
                          id="shop-open-time"
                          type="time"
                          value={shopOpenTime}
                          onChange={(e) => setShopOpenTime(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="shop-close-time">{t("Closing time")}</Label>
                        <Input
                          id="shop-close-time"
                          type="time"
                          value={shopCloseTime}
                          onChange={(e) => setShopCloseTime(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="shop-slot-interval">{t("Booking spacing (min)")}</Label>
                        <Input
                          id="shop-slot-interval"
                          type="number"
                          min={5}
                          max={240}
                          step={5}
                          value={shopSlotInterval}
                          onChange={(e) => setShopSlotInterval(e.target.value)}
                          required
                        />
                        <p className="text-[11px] text-muted-foreground leading-snug">
                          {t("Minimum gap only. A 45-min service is offered at 09:00, 09:45, 10:30… so no extra 15 minutes are reserved.")}
                        </p>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="shop-tax-rate" className="flex items-center gap-1.5">
                          <Percent className="w-3.5 h-3.5 text-muted-foreground" />
                          {t("VAT rate (%)")}
                        </Label>
                        <Input
                          id="shop-tax-rate"
                          type="number"
                          min={0}
                          max={100}
                          step={0.5}
                          value={shopTaxRate}
                          onChange={(e) => setShopTaxRate(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>{t("Closed days")}</Label>
                      <div className="flex flex-wrap gap-2">
                        {WEEK_DAYS.map((day) => {
                          const isClosed = shopClosedDays.includes(day.value);
                          return (
                            <button
                              key={day.value}
                              type="button"
                              aria-pressed={isClosed}
                              onClick={() => toggleClosedDay(day.value)}
                              className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                                isClosed
                                  ? "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400"
                                  : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
                              }`}
                            >
                              {t(day.label)}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {t("Closed days are hidden from the public booking calendar.")}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 flex items-center justify-end gap-3 border-t">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleResetShop}
                      disabled={shopSaving || logoBusy}
                    >
                      {t("Reset")}
                    </Button>
                    <Button type="submit" disabled={shopSaving || logoBusy} className="min-w-[130px]">
                      {shopSaving ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          {t("Saving...")}
                        </>
                      ) : (
                        <>
                          <Save className="w-4 h-4 mr-2" />
                          {t("Save Shop")}
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 2: Style Gallery */}
        <TabsContent value="gallery" className="space-y-6">
          <StyleLooksManager shopId={shop?.id} />
        </TabsContent>

        {/* Tab 3: Profile Settings */}
        <TabsContent value="profile" className="space-y-6">
          {profileSaveSuccess && (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 animate-in fade-in">
              <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
              <div className="text-sm font-medium">
                {t("Profile updated successfully in Supabase!")}
              </div>
            </div>
          )}

          {(profileSaveError || profileError) && (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <div className="text-sm font-medium">{profileSaveError || profileError}</div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="md:col-span-1 shadow-sm">
              <CardHeader className="text-center pb-2">
                <CardTitle className="text-lg">{t("Profile Overview")}</CardTitle>
                <CardDescription>{t("Your personal identity")}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col items-center text-center space-y-4 pt-2">
                <div className="w-28 h-28 rounded-full overflow-hidden bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center text-primary-foreground shadow-lg ring-4 ring-background border border-primary/20">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={fullName || t("User Avatar")}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = "none";
                      }}
                    />
                  ) : (
                    <span className="text-3xl font-bold tracking-wider">
                      {getInitials(fullName || profile?.full_name)}
                    </span>
                  )}
                </div>

                <div className="space-y-1">
                  <h3 className="font-semibold text-lg">
                    {fullName || profile?.full_name || t("Anonymous User")}
                  </h3>
                  <p className="text-xs text-muted-foreground break-all">
                    {profile?.email || t("No email linked")}
                  </p>
                  <div className="pt-2 flex justify-center gap-2">
                    <Badge variant="secondary" className="text-xs font-normal">
                      <ShieldCheck className="w-3 h-3 mr-1 text-emerald-500" />
                      {t("Shop Owner")}
                    </Badge>
                  </div>
                </div>

                <div className="w-full border-t pt-4 space-y-2 text-xs text-left text-muted-foreground">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      {t("Joined")}
                    </span>
                    <span className="font-medium text-foreground">
                      {formatDate(profile?.created_at).split(",")[0]}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      {t("Updated")}
                    </span>
                    <span className="font-medium text-foreground">
                      {formatDate(profile?.updated_at).split(",")[0]}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="md:col-span-2 shadow-sm">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <User className="w-5 h-5 text-primary" />
                  <CardTitle>{t("Personal Details")}</CardTitle>
                </div>
                <CardDescription>
                  {t("Update your owner profile name and avatar image.")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleProfileSubmit} className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="full_name_input">{t("Full Name")}</Label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="full_name_input"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="pl-9"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="avatar_url_input">{t("Avatar Image URL")}</Label>
                    <div className="relative">
                      <Camera className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="avatar_url_input"
                        type="url"
                        value={avatarUrl}
                        onChange={(e) => setAvatarUrl(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-muted-foreground">{t("Email Address (Read-only)")}</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        type="email"
                        value={profile?.email || ""}
                        disabled
                        className="pl-9 bg-muted/50 cursor-not-allowed opacity-80"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-muted-foreground">{t("User ID (auth.uid)")}</Label>
                    <div className="relative">
                      <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        type="text"
                        value={profile?.id || ""}
                        disabled
                        className="pl-9 bg-muted/50 cursor-not-allowed font-mono text-xs opacity-75"
                      />
                    </div>
                  </div>

                  <div className="pt-3 flex items-center justify-end gap-3 border-t">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => fetchProfile()}
                      disabled={profileUpdating}
                    >
                      {t("Reset")}
                    </Button>
                    <Button type="submit" disabled={profileUpdating} className="min-w-[130px]">
                      {profileUpdating ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          {t("Saving...")}
                        </>
                      ) : (
                        <>
                          <Save className="w-4 h-4 mr-2" />
                          {t("Save Changes")}
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

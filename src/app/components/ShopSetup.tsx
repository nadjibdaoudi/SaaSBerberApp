import { useEffect, useMemo, useState } from "react";
import { useShopContext } from "../../contexts/ShopContext";
import { useProfile } from "../../hooks/useProfile";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import {
  Store,
  MapPin,
  Phone,
  Building2,
  Scissors,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  User,
  Check,
  Clock,
  Users,
  Image as ImageIcon,
  Plus,
  Trash2,
  Percent,
  Timer,
  Wallet,
  Tag,
} from "lucide-react";
import {
  DEFAULT_BUSINESS_HOURS,
  type BusinessHours,
} from "../../services/supabase/shops.service";
import { servicesService } from "../../services/supabase/services.service";
import { employeesService } from "../../services/supabase/employees.service";
import {
  ONBOARDING_STEPS,
  onboardingService,
  type OnboardingStep,
} from "../../services/supabase/onboarding.service";
import { clearShopDraft, getShopDraft } from "../../lib/onboardingDraft";
import { useI18n } from "../../i18n";

interface ShopSetupProps {
  onCompleted?: () => void;
  onCancel?: () => void;
  initialError?: string | null;
}

type StepId = OnboardingStep | "review";

interface StepDefinition {
  id: StepId;
  title: string;
  short: string;
  optional: boolean;
}

const STEPS: StepDefinition[] = [
  { id: "business", title: "Business details", short: "Business", optional: false },
  { id: "hours", title: "Opening hours", short: "Hours", optional: true },
  { id: "services", title: "Services & prices", short: "Services", optional: true },
  { id: "team", title: "Barbers & staff", short: "Team", optional: true },
  { id: "logo", title: "Shop logo", short: "Logo", optional: true },
  { id: "review", title: "Open your dashboard", short: "Done", optional: false },
];

const WEEK_DAYS = [
  { key: "1", label: "Monday" },
  { key: "2", label: "Tuesday" },
  { key: "3", label: "Wednesday" },
  { key: "4", label: "Thursday" },
  { key: "5", label: "Friday" },
  { key: "6", label: "Saturday" },
  { key: "0", label: "Sunday" },
];

const CURRENCIES = ["DZD", "EUR", "USD", "MAD", "TND", "GBP"];

interface ServiceDraft {
  key: string;
  name: string;
  price: string;
  duration: string;
}

interface StaffDraft {
  key: string;
  name: string;
  phone: string;
  role: "stylist" | "manager" | "receptionist";
}

const SERVICE_PRESETS = [
  { name: "Haircut", price: "0", duration: "30" },
  { name: "Beard trim", price: "0", duration: "15" },
  { name: "Haircut + beard", price: "0", duration: "45" },
  { name: "Kids cut", price: "0", duration: "20" },
];

function newKey(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function cloneHours(source?: BusinessHours | null): BusinessHours {
  const base = source && Object.keys(source).length > 0 ? source : DEFAULT_BUSINESS_HOURS;
  const next: BusinessHours = {};
  for (let day = 0; day < 7; day += 1) {
    const key = String(day);
    const value = base[key] || DEFAULT_BUSINESS_HOURS[key];
    next[key] = {
      open: value?.open || "09:00",
      close: value?.close || "19:00",
      closed: Boolean(value?.closed),
    };
  }
  return next;
}

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

export function ShopSetup({ onCompleted, onCancel, initialError }: ShopSetupProps) {
  const { t } = useI18n();
  const { profile, updateProfile } = useProfile();
  const { shop, createShop, updateShop, fetchShop, saving: shopSaving } = useShopContext();

  const [stepIndex, setStepIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Business details
  const [businessName, setBusinessName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [currency, setCurrency] = useState("DZD");
  const [businessType, setBusinessType] = useState("Barber Shop");

  // Opening hours
  const [hours, setHours] = useState<BusinessHours>(() => cloneHours(null));
  const [slotInterval, setSlotInterval] = useState(15);
  const [taxRate, setTaxRate] = useState(19);

  // Services and team are only written when the owner saves the step, so a
  // partially completed wizard never leaves half-created rows behind.
  const [services, setServices] = useState<ServiceDraft[]>([]);
  const [staff, setStaff] = useState<StaffDraft[]>([]);
  const [servicesCount, setServicesCount] = useState(0);
  const [employeesCount, setEmployeesCount] = useState(0);

  // Logo
  const [logoUrl, setLogoUrl] = useState("");

  const completedSteps = useMemo(
    () => new Set(shop?.onboarding_completed_steps ?? []),
    [shop?.onboarding_completed_steps]
  );
  const skippedSteps = useMemo(
    () => new Set(shop?.onboarding_skipped_steps ?? []),
    [shop?.onboarding_skipped_steps]
  );

  // Initialise from the shop, then fall back to the signup draft / profile.
  useEffect(() => {
    if (!shop) return;
    setBusinessName(shop.name || "");
    setPhone(shop.phone || "");
    setCity(shop.city || "");
    setAddress(shop.address || "");
    setCurrency(shop.currency || "DZD");
    setBusinessType(shop.business_type || "Barber Shop");
    setHours(cloneHours(shop.business_hours));
    setSlotInterval(Number(shop.slot_interval || 15));
    setTaxRate(Number(shop.tax_rate ?? 19));
    setLogoUrl(shop.logo_url || "");
  }, [shop?.id]);

  useEffect(() => {
    if (shop) return;
    const draft = getShopDraft(profile?.email);
    if (draft) {
      setBusinessName(draft.shopName);
      setOwnerName(draft.ownerName || profile?.full_name || "");
      setPhone(draft.phone);
      setCity(draft.city);
      setAddress(draft.address);
      setCurrency(draft.currency || "DZD");
      setBusinessType(draft.businessType || "Barber Shop");
    } else if (profile?.full_name) {
      setOwnerName(profile.full_name);
    }
  }, [shop?.id, profile?.email]);

  useEffect(() => {
    if (!ownerName && profile?.full_name) setOwnerName(profile.full_name);
  }, [profile?.full_name, ownerName]);

  useEffect(() => {
    if (!shop?.id) return;
    let active = true;
    Promise.all([servicesService.getServices(), employeesService.getEmployees()])
      .then(([serviceRows, employeeRows]) => {
        if (!active) return;
        setServicesCount(serviceRows.length);
        setEmployeesCount(employeeRows.length);
      })
      .catch(() => {
        // Counts only affect the progress display; the wizard still works.
      });
    return () => {
      active = false;
    };
  }, [shop?.id]);

  const isStepResolved = (id: StepId): boolean => {
    if (id === "review") return false;
    if (id === "business") return Boolean(shop?.name && shop?.phone && shop?.city) || completedSteps.has("business");
    if (id === "services") return servicesCount > 0 || completedSteps.has("services");
    if (id === "team") return employeesCount > 0 || completedSteps.has("team");
    if (id === "logo") return Boolean(shop?.logo_url) || completedSteps.has("logo");
    return completedSteps.has("hours");
  };

  const resolvedCount = STEPS.filter(
    (step) => step.id !== "review" && (isStepResolved(step.id) || skippedSteps.has(step.id as OnboardingStep))
  ).length;

  const step = STEPS[stepIndex];
  const busy = saving || shopSaving;

  const goToStep = (index: number) => {
    if (!shop && index > 0) return;
    setError(null);
    setNotice(null);
    setStepIndex(index);
  };

  const refresh = async () => {
    await fetchShop();
    if (!shop?.id) return;
    try {
      const [serviceRows, employeeRows] = await Promise.all([
        servicesService.getServices(),
        employeesService.getEmployees(),
      ]);
      setServicesCount(serviceRows.length);
      setEmployeesCount(employeeRows.length);
    } catch {
      // Ignore count refresh errors.
    }
  };

  const handleBusiness = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (businessName.trim().length < 2) {
      setError(t("Shop name is required."));
      return;
    }
    if (ownerName.trim().length < 2) {
      setError(t("Your name is required."));
      return;
    }
    if (digits(phone).length < 6) {
      setError(t("Enter a valid phone number."));
      return;
    }
    if (city.trim().length < 2) {
      setError(t("City is required."));
      return;
    }

    setSaving(true);
    try {
      if (ownerName.trim() !== (profile?.full_name || "")) {
        await updateProfile({ full_name: ownerName.trim() });
      }

      if (shop) {
        await updateShop({
          name: businessName.trim(),
          phone: phone.trim(),
          city: city.trim(),
          address: address.trim(),
          currency,
          business_type: businessType,
        });
      } else {
        await createShop({
          name: businessName.trim(),
          owner_name: ownerName.trim(),
          phone: phone.trim(),
          email: profile?.email || undefined,
          city: city.trim(),
          address: address.trim(),
          currency,
          country: "Algeria",
          business_type: businessType,
        });
      }

      await onboardingService.markStep("business", "completed");
      clearShopDraft();
      await refresh();
      setNotice(t("Business details saved."));
      setStepIndex(1);
    } catch (err: any) {
      setError(err?.message || t("Could not save your business details."));
    } finally {
      setSaving(false);
    }
  };

  const handleHours = async () => {
    setError(null);
    setNotice(null);

    for (const day of WEEK_DAYS) {
      const value = hours[day.key];
      if (value && !value.closed && value.open >= value.close) {
        setError(
          t("Closing time must be after opening time on {day}.", {
            day: t(day.label),
          })
        );
        return;
      }
    }

    setSaving(true);
    try {
      await updateShop({
        business_hours: hours,
        slot_interval: slotInterval,
        tax_rate: taxRate,
      });
      await onboardingService.markStep("hours", "completed");
      await refresh();
      setNotice(t("Opening hours saved."));
      setStepIndex(2);
    } catch (err: any) {
      setError(err?.message || t("Could not save your opening hours."));
    } finally {
      setSaving(false);
    }
  };

  const skipStep = async (stepId: OnboardingStep) => {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await onboardingService.markStep(stepId, "skipped");
      await refresh();
      setStepIndex((current) => Math.min(current + 1, STEPS.length - 1));
    } catch (err: any) {
      setError(err?.message || t("Could not save your setup progress."));
    } finally {
      setSaving(false);
    }
  };

  const handleServices = async () => {
    setError(null);
    setNotice(null);

    const valid = services.filter((row) => row.name.trim().length > 0);
    if (valid.length === 0) {
      await skipStep("services");
      return;
    }
    for (const row of valid) {
      if (Number(row.price) < 0 || Number.isNaN(Number(row.price))) {
        setError(t("Service prices must be zero or greater."));
        return;
      }
      if (!Number.isFinite(Number(row.duration)) || Number(row.duration) <= 0) {
        setError(t("Service duration must be greater than zero."));
        return;
      }
    }

    setSaving(true);
    try {
      let remaining = [...services];
      for (const row of valid) {
        await servicesService.addService({
          name: row.name.trim(),
          description: "",
          price: Number(row.price) || 0,
          duration: Math.max(5, Math.round(Number(row.duration))),
          category: "Hair",
          employeeIds: [],
          active: true,
        });
        remaining = remaining.filter((item) => item.key !== row.key);
        setServices(remaining);
      }
      await onboardingService.markStep("services", "completed");
      await refresh();
      setNotice(t("Services saved."));
      setStepIndex(3);
    } catch (err: any) {
      setError(err?.message || t("Could not save your services. The saved rows will not be duplicated on retry."));
    } finally {
      setSaving(false);
    }
  };

  const handleTeam = async () => {
    setError(null);
    setNotice(null);

    const valid = staff.filter((row) => row.name.trim().length > 0);
    if (valid.length === 0) {
      await skipStep("team");
      return;
    }

    setSaving(true);
    try {
      let remaining = [...staff];
      for (const row of valid) {
        await employeesService.addEmployee({
          name: row.name.trim(),
          email: "",
          phone: row.phone.trim(),
          role: row.role,
          status: "active",
          serviceIds: [],
          specialties: [],
          hireDate: new Date(),
          appointmentsCount: 0,
          rating: 5,
          baseSalary: 0,
          commissionRateServices: 0,
          commissionRateProducts: 0,
        });
        remaining = remaining.filter((item) => item.key !== row.key);
        setStaff(remaining);
      }
      await onboardingService.markStep("team", "completed");
      await refresh();
      setNotice(t("Team saved."));
      setStepIndex(4);
    } catch (err: any) {
      setError(err?.message || t("Could not save your team. The saved rows will not be duplicated on retry."));
    } finally {
      setSaving(false);
    }
  };

  const handleLogo = async () => {
    setError(null);
    setNotice(null);

    const value = logoUrl.trim();
    if (!value) {
      await skipStep("logo");
      return;
    }
    if (!/^https?:\/\//i.test(value)) {
      setError(t("Logo URL must start with http:// or https://"));
      return;
    }

    setSaving(true);
    try {
      await updateShop({ logo_url: value });
      await onboardingService.markStep("logo", "completed");
      await refresh();
      setNotice(t("Logo saved."));
      setStepIndex(5);
    } catch (err: any) {
      setError(err?.message || t("Could not save your logo."));
    } finally {
      setSaving(false);
    }
  };

  const handleFinish = async () => {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await onboardingService.finishSetup();
      await refresh();
      onCompleted?.();
    } catch (err: any) {
      setError(err?.message || t("Could not finish the setup."));
    } finally {
      setSaving(false);
    }
  };

  const addServicePreset = (preset: { name: string; price: string; duration: string }) => {
    setServices((current) => [...current, { key: newKey(), ...preset }]);
  };

  const renderStepIndicator = () => (
    <div className="rounded-2xl border border-emerald-500/20 bg-slate-900/60 p-3 backdrop-blur-md">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {STEPS.map((item, index) => {
          const done = item.id !== "review" && (isStepResolved(item.id) || skippedSteps.has(item.id as OnboardingStep));
          const active = index === stepIndex;
          const reachable = shop || index === 0;
          return (
            <button
              key={item.id}
              type="button"
              disabled={!reachable}
              onClick={() => goToStep(index)}
              className={`flex flex-col items-center gap-1.5 rounded-xl px-1 py-2 text-[11px] font-medium transition-colors ${
                active
                  ? "bg-emerald-500/15 text-white"
                  : done
                    ? "text-emerald-300 hover:bg-emerald-500/10"
                    : "text-slate-400 hover:bg-slate-800/60"
              } ${reachable ? "" : "cursor-not-allowed opacity-50"}`}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold ${
                  active
                    ? "border-emerald-400 bg-emerald-500 text-slate-950"
                    : done
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : "border-slate-700 bg-slate-800 text-slate-400"
                }`}
              >
                {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </span>
              <span className="truncate">{t(item.short)}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all"
          style={{ width: `${(resolvedCount / ONBOARDING_STEPS.length) * 100}%` }}
        />
      </div>
    </div>
  );

  const renderBusiness = () => (
    <form onSubmit={handleBusiness} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="setup-shop-name" className="text-xs font-semibold text-emerald-100">
            {t("Shop name")} <span className="text-red-400">*</span>
          </Label>
          <div className="relative">
            <Store className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400/60" />
            <Input
              id="setup-shop-name"
              value={businessName}
              onChange={(event) => setBusinessName(event.target.value)}
              placeholder={t("e.g. Royal Fade Studio")}
              className="rounded-xl border-emerald-500/25 bg-slate-800/70 pl-9 text-white placeholder:text-slate-500 focus:border-emerald-400"
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="setup-owner-name" className="text-xs font-semibold text-emerald-100">
            {t("Owner name")} <span className="text-red-400">*</span>
          </Label>
          <div className="relative">
            <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400/60" />
            <Input
              id="setup-owner-name"
              value={ownerName}
              onChange={(event) => setOwnerName(event.target.value)}
              placeholder={t("e.g. Karim Benali")}
              className="rounded-xl border-emerald-500/25 bg-slate-800/70 pl-9 text-white placeholder:text-slate-500 focus:border-emerald-400"
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="setup-phone" className="text-xs font-semibold text-emerald-100">
            {t("Phone")} <span className="text-red-400">*</span>
          </Label>
          <div className="relative">
            <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400/60" />
            <Input
              id="setup-phone"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+213 555 123 456"
              className="rounded-xl border-emerald-500/25 bg-slate-800/70 pl-9 text-white placeholder:text-slate-500 focus:border-emerald-400"
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="setup-city" className="text-xs font-semibold text-emerald-100">
            {t("City")} <span className="text-red-400">*</span>
          </Label>
          <div className="relative">
            <Building2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400/60" />
            <Input
              id="setup-city"
              value={city}
              onChange={(event) => setCity(event.target.value)}
              placeholder={t("e.g. Algiers")}
              className="rounded-xl border-emerald-500/25 bg-slate-800/70 pl-9 text-white placeholder:text-slate-500 focus:border-emerald-400"
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="setup-address" className="text-xs font-semibold text-emerald-100">
            {t("Address")} <span className="text-[10px] font-normal text-emerald-200/50">{t("Optional")}</span>
          </Label>
          <div className="relative">
            <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400/60" />
            <Input
              id="setup-address"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder={t("e.g. 12 Boulevard Didouche Mourad")}
              className="rounded-xl border-emerald-500/25 bg-slate-800/70 pl-9 text-white placeholder:text-slate-500 focus:border-emerald-400"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="setup-currency" className="text-xs font-semibold text-emerald-100">
            {t("Currency")}
          </Label>
          <div className="relative">
            <Wallet className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400/60" />
            <select
              id="setup-currency"
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
              className="w-full rounded-xl border border-emerald-500/25 bg-slate-800/70 py-2 pl-9 pr-3 text-sm text-white transition-colors focus:border-emerald-400 focus:outline-none"
            >
              {CURRENCIES.map((code) => (
                <option key={code} value={code} className="bg-slate-900 text-white">
                  {code}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
        {onCancel && shop ? (
          <Button type="button" variant="ghost" onClick={onCancel} className="text-emerald-200/70 hover:bg-emerald-500/10 hover:text-white">
            {t("Save & exit")}
          </Button>
        ) : (
          <span />
        )}
        <Button
          type="submit"
          disabled={busy}
          className="h-11 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-6 font-semibold text-white shadow-lg shadow-emerald-600/20 hover:from-emerald-500 hover:to-teal-500"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : shop ? (
            t("Save & continue")
          ) : (
            t("Create shop & continue")
          )}
          {!busy && <ArrowRight className="ml-2 h-4 w-4" />}
        </Button>
      </div>
    </form>
  );

  const renderHours = () => (
    <div className="space-y-4">
      <div className="space-y-2">
        {WEEK_DAYS.map((day) => {
          const value = hours[day.key] || { open: "09:00", close: "19:00", closed: false };
          return (
            <div key={day.key} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-800/40 px-3 py-2">
              <span className="w-20 text-xs font-semibold text-emerald-100">{t(day.label)}</span>
              <Input
                type="time"
                value={value.open}
                disabled={value.closed}
                onChange={(event) =>
                  setHours((current) => ({
                    ...current,
                    [day.key]: { ...value, open: event.target.value },
                  }))
                }
                className="h-9 w-28 rounded-lg border-emerald-500/25 bg-slate-900/70 text-white disabled:opacity-40"
              />
              <span className="text-xs text-emerald-200/50">{t("to")}</span>
              <Input
                type="time"
                value={value.close}
                disabled={value.closed}
                onChange={(event) =>
                  setHours((current) => ({
                    ...current,
                    [day.key]: { ...value, close: event.target.value },
                  }))
                }
                className="h-9 w-28 rounded-lg border-emerald-500/25 bg-slate-900/70 text-white disabled:opacity-40"
              />
              <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs text-emerald-200/70">
                <input
                  type="checkbox"
                  checked={value.closed}
                  onChange={(event) =>
                    setHours((current) => ({
                      ...current,
                      [day.key]: { ...value, closed: event.target.checked },
                    }))
                  }
                  className="h-4 w-4 accent-emerald-500"
                />
                {t("Closed")}
              </label>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="setup-slot" className="text-xs font-semibold text-emerald-100">
            {t("Booking spacing (minutes)")}
          </Label>
          <div className="relative">
            <Timer className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400/60" />
            <Input
              id="setup-slot"
              type="number"
              min={5}
              max={240}
              value={slotInterval}
              onChange={(event) => setSlotInterval(Number(event.target.value) || 15)}
              className="rounded-xl border-emerald-500/25 bg-slate-800/70 pl-9 text-white focus:border-emerald-400"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="setup-tax" className="text-xs font-semibold text-emerald-100">
            {t("VAT rate (%)")}
          </Label>
          <div className="relative">
            <Percent className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400/60" />
            <Input
              id="setup-tax"
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={taxRate}
              onChange={(event) => setTaxRate(Number(event.target.value) || 0)}
              className="rounded-xl border-emerald-500/25 bg-slate-800/70 pl-9 text-white focus:border-emerald-400"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
        <Button type="button" variant="ghost" onClick={() => skipStep("hours")} disabled={busy} className="text-emerald-200/70 hover:bg-emerald-500/10 hover:text-white">
          {t("Skip for now")}
        </Button>
        <Button
          type="button"
          onClick={handleHours}
          disabled={busy}
          className="h-11 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-6 font-semibold text-white shadow-lg shadow-emerald-600/20 hover:from-emerald-500 hover:to-teal-500"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t("Save & continue")}
          {!busy && <ArrowRight className="ml-2 h-4 w-4" />}
        </Button>
      </div>
    </div>
  );

  const renderServices = () => (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {SERVICE_PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            onClick={() => addServicePreset(preset)}
            className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200 transition-colors hover:bg-emerald-500/20"
          >
            <Plus className="mr-1 inline h-3 w-3" />
            {t(preset.name)} · {preset.duration} {t("min")}
          </button>
        ))}
      </div>

      {services.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-700 bg-slate-800/30 px-4 py-8 text-center text-sm text-emerald-200/60">
          {t("Add the services you offer, or skip this step and add them later.")}
        </div>
      ) : (
        <div className="space-y-2">
          {services.map((row) => (
            <div key={row.key} className="grid grid-cols-1 gap-2 rounded-xl border border-slate-700/70 bg-slate-800/40 p-3 sm:grid-cols-[1fr_110px_110px_auto]">
              <Input
                value={row.name}
                onChange={(event) =>
                  setServices((current) => current.map((item) => (item.key === row.key ? { ...item, name: event.target.value } : item)))
                }
                placeholder={t("Service name")}
                className="h-9 rounded-lg border-emerald-500/25 bg-slate-900/70 text-white"
              />
              <Input
                type="number"
                min={0}
                value={row.price}
                onChange={(event) =>
                  setServices((current) => current.map((item) => (item.key === row.key ? { ...item, price: event.target.value } : item)))
                }
                placeholder={t("Price ({currency})", { currency })}
                className="h-9 rounded-lg border-emerald-500/25 bg-slate-900/70 text-white"
              />
              <Input
                type="number"
                min={5}
                value={row.duration}
                onChange={(event) =>
                  setServices((current) => current.map((item) => (item.key === row.key ? { ...item, duration: event.target.value } : item)))
                }
                placeholder={t("Minutes")}
                className="h-9 rounded-lg border-emerald-500/25 bg-slate-900/70 text-white"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setServices((current) => current.filter((item) => item.key !== row.key))}
                className="h-9 text-red-300 hover:bg-red-500/10 hover:text-red-200"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <Button
        type="button"
        variant="outline"
        onClick={() => setServices((current) => [...current, { key: newKey(), name: "", price: "0", duration: "30" }])}
        className="border-emerald-500/30 bg-transparent text-emerald-200 hover:bg-emerald-500/10 hover:text-white"
      >
        <Plus className="mr-2 h-4 w-4" />
        {t("Add a custom service")}
      </Button>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
        <Button type="button" variant="ghost" onClick={() => skipStep("services")} disabled={busy} className="text-emerald-200/70 hover:bg-emerald-500/10 hover:text-white">
          {t("Skip for now")}
        </Button>
        <Button
          type="button"
          onClick={handleServices}
          disabled={busy}
          className="h-11 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-6 font-semibold text-white shadow-lg shadow-emerald-600/20 hover:from-emerald-500 hover:to-teal-500"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t("Save & continue")}
          {!busy && <ArrowRight className="ml-2 h-4 w-4" />}
        </Button>
      </div>
    </div>
  );

  const renderTeam = () => (
    <div className="space-y-4">
      {staff.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-700 bg-slate-800/30 px-4 py-8 text-center text-sm text-emerald-200/60">
          {t("Add the barbers or staff who work with you, or skip this step and add them later.")}
        </div>
      ) : (
        <div className="space-y-2">
          {staff.map((row) => (
            <div key={row.key} className="grid grid-cols-1 gap-2 rounded-xl border border-slate-700/70 bg-slate-800/40 p-3 sm:grid-cols-[1fr_1fr_150px_auto]">
              <Input
                value={row.name}
                onChange={(event) =>
                  setStaff((current) => current.map((item) => (item.key === row.key ? { ...item, name: event.target.value } : item)))
                }
                placeholder={t("Name")}
                className="h-9 rounded-lg border-emerald-500/25 bg-slate-900/70 text-white"
              />
              <Input
                value={row.phone}
                onChange={(event) =>
                  setStaff((current) => current.map((item) => (item.key === row.key ? { ...item, phone: event.target.value } : item)))
                }
                placeholder={t("Phone (optional)")}
                className="h-9 rounded-lg border-emerald-500/25 bg-slate-900/70 text-white"
              />
              <select
                value={row.role}
                onChange={(event) =>
                  setStaff((current) =>
                    current.map((item) =>
                      item.key === row.key ? { ...item, role: event.target.value as StaffDraft["role"] } : item
                    )
                  )
                }
                className="h-9 rounded-lg border border-emerald-500/25 bg-slate-900/70 px-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
              >
                <option value="stylist" className="bg-slate-900 text-white">{t("Barber / stylist")}</option>
                <option value="manager" className="bg-slate-900 text-white">{t("Manager")}</option>
                <option value="receptionist" className="bg-slate-900 text-white">{t("Receptionist")}</option>
              </select>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setStaff((current) => current.filter((item) => item.key !== row.key))}
                className="h-9 text-red-300 hover:bg-red-500/10 hover:text-red-200"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <Button
        type="button"
        variant="outline"
        onClick={() => setStaff((current) => [...current, { key: newKey(), name: "", phone: "", role: "stylist" }])}
        className="border-emerald-500/30 bg-transparent text-emerald-200 hover:bg-emerald-500/10 hover:text-white"
      >
        <Plus className="mr-2 h-4 w-4" />
        {t("Add a team member")}
      </Button>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
        <Button type="button" variant="ghost" onClick={() => skipStep("team")} disabled={busy} className="text-emerald-200/70 hover:bg-emerald-500/10 hover:text-white">
          {t("Skip for now")}
        </Button>
        <Button
          type="button"
          onClick={handleTeam}
          disabled={busy}
          className="h-11 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-6 font-semibold text-white shadow-lg shadow-emerald-600/20 hover:from-emerald-500 hover:to-teal-500"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t("Save & continue")}
          {!busy && <ArrowRight className="ml-2 h-4 w-4" />}
        </Button>
      </div>
    </div>
  );

  const renderLogo = () => (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-emerald-200/70">
        <ImageIcon className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-400" />
        <p>
          {t("Logo uploads are not enabled yet. Paste a public image URL, or skip this step and add a logo later from Settings.")}
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="setup-logo" className="text-xs font-semibold text-emerald-100">
          {t("Logo URL")} <span className="text-[10px] font-normal text-emerald-200/50">{t("Optional")}</span>
        </Label>
        <Input
          id="setup-logo"
          value={logoUrl}
          onChange={(event) => setLogoUrl(event.target.value)}
          placeholder="https://example.com/logo.png"
          className="rounded-xl border-emerald-500/25 bg-slate-800/70 text-white placeholder:text-slate-500 focus:border-emerald-400"
        />
      </div>

      {logoUrl.trim() && /^https?:\/\//i.test(logoUrl.trim()) ? (
        <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-2xl border border-emerald-500/20 bg-slate-800/60">
          <img src={logoUrl.trim()} alt={t("Shop logo preview")} className="h-full w-full object-cover" />
        </div>
      ) : null}

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
        <Button type="button" variant="ghost" onClick={() => skipStep("logo")} disabled={busy} className="text-emerald-200/70 hover:bg-emerald-500/10 hover:text-white">
          {t("Skip for now")}
        </Button>
        <Button
          type="button"
          onClick={handleLogo}
          disabled={busy}
          className="h-11 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-6 font-semibold text-white shadow-lg shadow-emerald-600/20 hover:from-emerald-500 hover:to-teal-500"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t("Save & continue")}
          {!busy && <ArrowRight className="ml-2 h-4 w-4" />}
        </Button>
      </div>
    </div>
  );

  const renderReview = () => (
    <div className="space-y-4">
      <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">
              {t("{shop} is ready", {
                shop: shop?.name || businessName || t("Your shop"),
              })}
            </p>
            <p className="text-xs text-emerald-200/60">
              {t("You can change any of these details later from Settings.")}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-700/70 bg-slate-800/40 p-3">
          <p className="text-[11px] uppercase tracking-wide text-emerald-200/50">{t("Owner")}</p>
          <p className="mt-1 text-sm font-medium text-white">{ownerName || profile?.full_name || "—"}</p>
        </div>
        <div className="rounded-xl border border-slate-700/70 bg-slate-800/40 p-3">
          <p className="text-[11px] uppercase tracking-wide text-emerald-200/50">{t("Contact")}</p>
          <p className="mt-1 text-sm font-medium text-white">{phone || "—"} · {city || "—"}</p>
        </div>
        <div className="rounded-xl border border-slate-700/70 bg-slate-800/40 p-3">
          <p className="text-[11px] uppercase tracking-wide text-emerald-200/50">{t("Services")}</p>
          <p className="mt-1 text-sm font-medium text-white">{t("{count} saved", { count: servicesCount })}</p>
        </div>
        <div className="rounded-xl border border-slate-700/70 bg-slate-800/40 p-3">
          <p className="text-[11px] uppercase tracking-wide text-emerald-200/50">{t("Team")}</p>
          <p className="mt-1 text-sm font-medium text-white">{t("{count} saved", { count: employeesCount })}</p>
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel} className="text-emerald-200/70 hover:bg-emerald-500/10 hover:text-white">
            {t("Back to dashboard")}
          </Button>
        ) : (
          <span />
        )}
        <Button
          type="button"
          onClick={handleFinish}
          disabled={busy}
          className="h-11 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-6 font-semibold text-white shadow-lg shadow-emerald-600/20 hover:from-emerald-500 hover:to-teal-500"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t("Finish setup & open dashboard")}
          {!busy && <ArrowRight className="ml-2 h-4 w-4" />}
        </Button>
      </div>
    </div>
  );

  const renderStep = () => {
    switch (step.id) {
      case "business":
        return renderBusiness();
      case "hours":
        return renderHours();
      case "services":
        return renderServices();
      case "team":
        return renderTeam();
      case "logo":
        return renderLogo();
      case "review":
        return renderReview();
      default:
        return null;
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 px-4 py-6 text-white sm:px-6 sm:py-10">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-teal-500/10 blur-3xl" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-3xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{t("Secure multi-tenant workspace")}</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {shop ? t("Finish setting up your shop") : t("Create your shop")}
            </h1>
            <p className="mt-1 max-w-xl text-sm text-emerald-200/70">
              {step.optional
                ? t("Step {current} of {total} · {title} (optional)", {
                    current: stepIndex + 1,
                    total: STEPS.length,
                    title: t(step.title),
                  })
                : t("Step {current} of {total} · {title}", {
                    current: stepIndex + 1,
                    total: STEPS.length,
                    title: t(step.title),
                  })}
            </p>
          </div>
          {shop ? (
            <Badge variant="outline" className="hidden border-emerald-500/30 bg-emerald-500/10 text-emerald-300 sm:inline-flex">
              <CheckCircle2 className="mr-1 h-3 w-3" />
              {t("{count}/5 steps", { count: resolvedCount })}
            </Badge>
          ) : null}
        </div>

        {renderStepIndicator()}

        {(error || initialError) && (
          <div className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/15 p-4 text-red-200">
            <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-400" />
            <div className="text-sm font-medium">{error || initialError}</div>
          </div>
        )}

        {notice && (
          <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/15 p-4 text-emerald-100">
            <CheckCircle2 className="mt-0.5 h-5 w-5 flex-shrink-0 text-emerald-400" />
            <div className="text-sm font-medium">{notice}</div>
          </div>
        )}

        <Card className="overflow-hidden rounded-2xl border-emerald-500/20 bg-slate-900/80 shadow-2xl backdrop-blur-xl">
          <CardHeader className="border-b border-emerald-500/15 pb-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-white">
                {step.id === "business" ? <Store className="h-5 w-5 text-emerald-400" /> : null}
                {step.id === "hours" ? <Clock className="h-5 w-5 text-emerald-400" /> : null}
                {step.id === "services" ? <Scissors className="h-5 w-5 text-emerald-400" /> : null}
                {step.id === "team" ? <Users className="h-5 w-5 text-emerald-400" /> : null}
                {step.id === "logo" ? <ImageIcon className="h-5 w-5 text-emerald-400" /> : null}
                {step.id === "review" ? <Sparkles className="h-5 w-5 text-emerald-400" /> : null}
                <CardTitle className="text-base text-white sm:text-lg">{t(step.title)}</CardTitle>
              </div>
              {step.optional ? (
                <Badge variant="outline" className="border-slate-600 bg-slate-800/60 text-[10px] text-slate-300">
                  {t("Optional")}
                </Badge>
              ) : null}
            </div>
            <CardDescription className="text-xs text-emerald-200/60">
              {step.id === "business"
                ? t("The name, owner and contact details clients will see.")
                : step.id === "hours"
                  ? t("These hours drive the public booking slots.")
                  : step.id === "services"
                    ? t("Prices and durations are stored in your shop catalog.")
                    : step.id === "team"
                      ? t("Add the barbers and employees who take appointments.")
                      : step.id === "logo"
                        ? t("Give the dashboard and public page a recognizable logo.")
                        : t("Review the setup and open your dashboard.")}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">{renderStep()}</CardContent>
        </Card>

        {stepIndex > 0 ? (
          <div className="flex justify-start">
            <Button
              type="button"
              variant="ghost"
              onClick={() => goToStep(stepIndex - 1)}
              className="text-emerald-200/70 hover:bg-emerald-500/10 hover:text-white"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              {t("Back")}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

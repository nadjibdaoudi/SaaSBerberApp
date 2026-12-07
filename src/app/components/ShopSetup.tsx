import { useState, useEffect } from "react";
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
  Loader2,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  User,
  Check,
  Layers
} from "lucide-react";

interface ShopSetupProps {
  onCompleted?: () => void;
}

export function ShopSetup({ onCompleted }: ShopSetupProps) {
  const { profile, updateProfile } = useProfile();
  const { createShop, saving: shopSaving, error: shopError } = useShopContext();

  // Form State
  const [yourName, setYourName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [city, setCity] = useState("");
  const [businessAddress, setBusinessAddress] = useState("");
  const [businessType, setBusinessType] = useState("Barber Shop");

  const [loading, setLoading] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  // Initialize yourName from profile when available
  useEffect(() => {
    if (profile?.full_name && !yourName) {
      setYourName(profile.full_name);
    }
  }, [profile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError(null);

    // Validation for required fields
    if (!yourName.trim()) {
      setCustomError("Your name is required.");
      return;
    }
    if (!businessName.trim()) {
      setCustomError("Business name is required.");
      return;
    }
    if (!phoneNumber.trim()) {
      setCustomError("Phone number is required.");
      return;
    }
    if (!city.trim()) {
      setCustomError("City is required.");
      return;
    }

    try {
      setLoading(true);

      // 1. Update the user profile with their name
      if (yourName.trim() !== profile?.full_name) {
        await updateProfile({ full_name: yourName.trim() });
      }

      // 2. Create the business/shop entity
      await createShop({
        name: businessName.trim(),
        phone: phoneNumber.trim(),
        city: city.trim(),
        address: businessAddress.trim() || undefined,
        business_type: businessType,
        country: "Algeria",
        currency: "DZD",
        timezone: "Africa/Algiers",
      });

      // 3. Mark as success and transition
      setIsSuccess(true);

      setTimeout(() => {
        if (onCompleted) {
          onCompleted();
        }
      }, 1400);
    } catch (err: any) {
      console.error("Onboarding submission error:", err);
      setCustomError(err.message || "Failed to create business profile. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Success Confirmation View
  if (isSuccess) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 flex flex-col items-center justify-center p-4 md:p-8 text-white relative">
        <div className="w-full max-w-md bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-8 shadow-2xl backdrop-blur-xl text-center space-y-6 animate-in zoom-in-95 duration-200">
          <div className="w-16 h-16 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto border border-emerald-500/30 shadow-lg shadow-emerald-500/20">
            <CheckCircle2 className="w-10 h-10 animate-bounce" />
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-bold tracking-tight text-white">
              Your account has been created successfully.
            </h2>
            <p className="text-sm text-emerald-200/70">
              Welcome aboard! Preparing your business dashboard...
            </p>
          </div>

          <div className="flex items-center justify-center gap-2 text-xs text-emerald-400 font-medium">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Redirecting to Dashboard...</span>
          </div>

          <Button
            type="button"
            onClick={() => onCompleted?.()}
            className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl shadow-lg"
          >
            Go to Dashboard Now
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white flex flex-col items-center justify-center p-4 md:p-8 relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-xl space-y-6">
        
        {/* Step Progress Indicator */}
        <div className="bg-slate-900/60 border border-emerald-500/20 rounded-2xl p-4 backdrop-blur-md">
          <div className="grid grid-cols-3 gap-2 text-center text-xs font-medium">
            
            {/* Step 1: Account */}
            <div className="flex flex-col items-center gap-1.5 text-emerald-400">
              <div className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                <Check className="w-4 h-4" />
              </div>
              <span className="font-semibold">1. Account</span>
            </div>

            {/* Step 2: Business (Active) */}
            <div className="flex flex-col items-center gap-1.5 text-white">
              <div className="w-7 h-7 rounded-full bg-emerald-500 text-slate-950 font-bold flex items-center justify-center shadow-md shadow-emerald-500/30">
                2
              </div>
              <span className="font-bold text-emerald-300">2. Business</span>
            </div>

            {/* Step 3: Complete */}
            <div className="flex flex-col items-center gap-1.5 text-slate-400">
              <div className="w-7 h-7 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400">
                3
              </div>
              <span>3. Complete</span>
            </div>

          </div>
        </div>

        {/* Header Titles */}
        <div className="text-center space-y-2">
          <div className="inline-flex p-3 bg-emerald-500/15 text-emerald-400 rounded-2xl mb-1 border border-emerald-500/30 shadow-lg shadow-emerald-500/15">
            <Scissors className="w-7 h-7" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Create your business profile
          </h1>
          <p className="text-sm text-emerald-200/70 max-w-md mx-auto">
            Tell us a little about your business to get started.
          </p>
        </div>

        {/* Error notification banner */}
        {(customError || shopError) && (
          <div className="flex items-center gap-3 p-4 rounded-xl bg-red-500/15 border border-red-500/30 text-red-200 animate-in fade-in">
            <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-400" />
            <div className="text-sm font-medium">{customError || shopError}</div>
          </div>
        )}

        {/* Form Card */}
        <Card className="border-emerald-500/20 bg-slate-900/80 backdrop-blur-xl shadow-2xl rounded-2xl overflow-hidden">
          <CardHeader className="pb-4 border-b border-emerald-500/15">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-white">
                <Store className="w-5 h-5 text-emerald-400" />
                <CardTitle className="text-base sm:text-lg text-white">Business Information</CardTitle>
              </div>
              <Badge variant="outline" className="text-xs border-emerald-500/30 text-emerald-300 bg-emerald-500/10">
                <ShieldCheck className="w-3 h-3 mr-1 text-emerald-400" />
                Secured Workspace
              </Badge>
            </div>
            <CardDescription className="text-xs text-emerald-200/60">
              Fill in your contact and establishment details to initialize your shop dashboard.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              
              {/* Row 1: Your Name (Required) & Business Name (Required) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                
                {/* 1. Owner / Account Name */}
                <div className="space-y-1.5">
                  <Label htmlFor="your-name" className="text-xs font-semibold text-emerald-100">
                    Your Name <span className="text-red-400">*</span>
                  </Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400/60" />
                    <Input
                      id="your-name"
                      type="text"
                      placeholder="e.g. Karim Benali"
                      value={yourName}
                      onChange={(e) => setYourName(e.target.value)}
                      className="pl-9 bg-slate-800/70 border-emerald-500/25 focus:border-emerald-400 text-white placeholder:text-slate-500 rounded-xl"
                      required
                    />
                  </div>
                </div>

                {/* 2. Business Name */}
                <div className="space-y-1.5">
                  <Label htmlFor="business-name" className="text-xs font-semibold text-emerald-100">
                    Business Name <span className="text-red-400">*</span>
                  </Label>
                  <div className="relative">
                    <Store className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400/60" />
                    <Input
                      id="business-name"
                      type="text"
                      placeholder="e.g. Royal Fade Studio"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      className="pl-9 bg-slate-800/70 border-emerald-500/25 focus:border-emerald-400 text-white placeholder:text-slate-500 rounded-xl"
                      required
                    />
                  </div>
                </div>

              </div>

              {/* Row 2: Phone Number (Required) & City (Required) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                
                {/* 3. Phone Number */}
                <div className="space-y-1.5">
                  <Label htmlFor="phone-number" className="text-xs font-semibold text-emerald-100">
                    Phone Number <span className="text-red-400">*</span>
                  </Label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400/60" />
                    <Input
                      id="phone-number"
                      type="tel"
                      placeholder="e.g. +213 555 123 456"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      className="pl-9 bg-slate-800/70 border-emerald-500/25 focus:border-emerald-400 text-white placeholder:text-slate-500 rounded-xl"
                      required
                    />
                  </div>
                </div>

                {/* 4. City */}
                <div className="space-y-1.5">
                  <Label htmlFor="city" className="text-xs font-semibold text-emerald-100">
                    City <span className="text-red-400">*</span>
                  </Label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400/60" />
                    <Input
                      id="city"
                      type="text"
                      placeholder="e.g. Algiers"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="pl-9 bg-slate-800/70 border-emerald-500/25 focus:border-emerald-400 text-white placeholder:text-slate-500 rounded-xl"
                      required
                    />
                  </div>
                </div>

              </div>

              {/* Row 3: Business Address (Optional) */}
              <div className="space-y-1.5">
                <Label htmlFor="business-address" className="text-xs font-semibold text-emerald-100 flex items-center justify-between">
                  <span>Business Address</span>
                  <span className="text-slate-400 text-[11px] font-normal">Optional</span>
                </Label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400/60" />
                  <Input
                    id="business-address"
                    type="text"
                    placeholder="e.g. 12 Boulevard Didouche Mourad"
                    value={businessAddress}
                    onChange={(e) => setBusinessAddress(e.target.value)}
                    className="pl-9 bg-slate-800/70 border-emerald-500/25 focus:border-emerald-400 text-white placeholder:text-slate-500 rounded-xl"
                  />
                </div>
              </div>

              {/* Row 4: Business Type (Optional) */}
              <div className="space-y-1.5">
                <Label htmlFor="business-type" className="text-xs font-semibold text-emerald-100 flex items-center justify-between">
                  <span>Business Type</span>
                  <span className="text-slate-400 text-[11px] font-normal">Optional</span>
                </Label>
                <div className="relative">
                  <Layers className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400/60 pointer-events-none" />
                  <select
                    id="business-type"
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-slate-800/70 border border-emerald-500/25 focus:border-emerald-400 text-white rounded-xl text-sm focus:outline-none transition-colors"
                  >
                    <option value="Barber Shop" className="bg-slate-900 text-white">Barber Shop</option>
                    <option value="Hair Salon" className="bg-slate-900 text-white">Hair Salon</option>
                    <option value="Beauty Salon" className="bg-slate-900 text-white">Beauty Salon</option>
                    <option value="Other" className="bg-slate-900 text-white">Other</option>
                  </select>
                </div>
              </div>

              {/* Submit Action Button */}
              <div className="pt-3">
                <Button
                  type="submit"
                  disabled={loading || shopSaving}
                  className="w-full h-12 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-semibold rounded-xl shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 group transition-all"
                >
                  {loading || shopSaving ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin text-emerald-200" />
                      <span>Creating Profile & Workspace...</span>
                    </>
                  ) : (
                    <>
                      <span>Complete Setup & Open Dashboard</span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </>
                  )}
                </Button>
              </div>

            </form>
          </CardContent>
        </Card>

        {/* Security & Tenant note */}
        <p className="text-center text-xs text-emerald-300/60">
          Your shop is secured with PostgreSQL Row-Level Security (RLS) linked to your verified account.
        </p>
      </div>
    </div>
  );
}

import { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Image as ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "../app/components/ui/button";
import { Input } from "../app/components/ui/input";
import { Label } from "../app/components/ui/label";
import { useI18n } from "../i18n";
import {
  SHOP_LOGO_ACCEPT,
  deleteShopLogoFile,
  formatLogoFileSize,
  getShopLogoPathFromUrl,
  uploadShopLogo,
  validateShopLogoFile,
} from "../services/supabase/storage.service";

interface ShopLogoManagerProps {
  logoUrl: string;
  onLogoChange: (value: string) => void;
  onSaveLogo: (value: string | null) => Promise<void>;
  shopId?: string | null;
  disabled?: boolean;
  variant?: "default" | "onboarding";
  onBusyChange?: (busy: boolean) => void;
}

interface Notice {
  tone: "success" | "warning";
  message: string;
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

export function ShopLogoManager({
  logoUrl,
  onLogoChange,
  onSaveLogo,
  shopId,
  disabled = false,
  variant = "default",
  onBusyChange,
}: ShopLogoManagerProps) {
  const { t } = useI18n();
  const onboarding = variant === "onboarding";
  const reactId = useId();
  const inputId = `shop-logo-url-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedPreviewUrl, setSelectedPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);

  useEffect(() => {
    return () => {
      if (selectedPreviewUrl) URL.revokeObjectURL(selectedPreviewUrl);
    };
  }, [selectedPreviewUrl]);

  useEffect(() => {
    setPreviewFailed(false);
  }, [selectedPreviewUrl, logoUrl]);

  const trimmedLogoUrl = logoUrl.trim();
  const savedPreviewUrl = isHttpUrl(trimmedLogoUrl) ? trimmedLogoUrl : "";
  const previewSrc = selectedPreviewUrl || savedPreviewUrl;
  const busy = uploading || removing;
  const controlsDisabled = disabled || busy;

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  const uploadDisabled = controlsDisabled || !selectedFile || !shopId;
  const canRemoveSavedLogo = Boolean(trimmedLogoUrl) && !selectedFile;

  const clearSelectedFile = () => {
    setSelectedFile(null);
    setSelectedPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null;
    setError(null);
    setNotice(null);

    if (!file) {
      clearSelectedFile();
      return;
    }

    const validationError = validateShopLogoFile(file);
    if (validationError) {
      setSelectedFile(null);
      setSelectedPreviewUrl(null);
      event.target.value = "";
      setError(validationError);
      return;
    }

    setSelectedFile(file);
    setSelectedPreviewUrl(URL.createObjectURL(file));
  };

  const handleUpload = async () => {
    setError(null);
    setNotice(null);

    if (!selectedFile) {
      setError("Select a logo image first.");
      return;
    }
    if (!shopId) {
      setError("No shop is linked yet. Save your shop details before uploading a logo.");
      return;
    }

    const previousPath = getShopLogoPathFromUrl(trimmedLogoUrl);
    setUploading(true);

    try {
      const uploaded = await uploadShopLogo(selectedFile, shopId);
      try {
        await onSaveLogo(uploaded.publicUrl);
      } catch (saveError) {
        // Do not leave an orphan file behind if the shop record could not be updated.
        try {
          await deleteShopLogoFile(uploaded.path);
        } catch (cleanupError) {
          console.error("Could not clean up uploaded logo after save failure:", cleanupError);
        }
        throw saveError;
      }

      onLogoChange(uploaded.publicUrl);
      clearSelectedFile();
      setNotice({ tone: "success", message: "Logo uploaded successfully." });

      if (previousPath && previousPath !== uploaded.path) {
        try {
          await deleteShopLogoFile(previousPath);
        } catch (deleteError) {
          console.error("Could not delete previous logo file:", deleteError);
          setNotice({
            tone: "warning",
            message: "The new logo was saved, but the previous file could not be deleted from storage.",
          });
        }
      }
    } catch (err: any) {
      setError(
        err?.message || t("Could not upload the logo. Please try again.")
      );
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async () => {
    setError(null);
    setNotice(null);

    if (!trimmedLogoUrl) {
      clearSelectedFile();
      return;
    }

    const storedPath = getShopLogoPathFromUrl(trimmedLogoUrl);
    setRemoving(true);

    try {
      await onSaveLogo(null);
      onLogoChange("");
      clearSelectedFile();

      if (storedPath) {
        try {
          await deleteShopLogoFile(storedPath);
        } catch (deleteError) {
          console.error("Could not delete logo file from storage:", deleteError);
          setNotice({
            tone: "warning",
            message: "The logo was removed from your shop, but its stored file could not be deleted.",
          });
          return;
        }
      }

      setNotice({ tone: "success", message: "Logo removed." });
    } catch (err: any) {
      setError(err?.message || t("Could not remove the logo. Please try again."));
    } finally {
      setRemoving(false);
    }
  };

  const primaryButtonClass = onboarding
    ? "rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 font-semibold text-white hover:from-emerald-500 hover:to-teal-500"
    : "";
  const secondaryButtonClass = onboarding
    ? "rounded-xl border-emerald-500/30 bg-transparent text-emerald-100 hover:bg-emerald-500/10 hover:text-white"
    : "";
  const dangerButtonClass = onboarding
    ? "rounded-xl border-red-400/30 bg-red-500/10 text-red-200 hover:bg-red-500/20 hover:text-red-100"
    : "rounded-lg border-red-500/30 bg-red-500/10 text-red-600 hover:bg-red-500/15 dark:text-red-400";
  const inputClass = onboarding
    ? "rounded-xl border-emerald-500/25 bg-slate-800/70 text-white placeholder:text-slate-500 focus:border-emerald-400"
    : "";

  return (
    <div
      className={
        onboarding
          ? "space-y-3 rounded-2xl border border-emerald-500/20 bg-slate-800/40 p-4"
          : "space-y-4 rounded-xl border border-border bg-muted/30 p-4"
      }
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div
          className={
            onboarding
              ? "flex h-24 w-24 flex-shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-emerald-500/20 bg-slate-900/70 text-emerald-300"
              : "flex h-24 w-24 flex-shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-primary/20 bg-primary/10 text-primary"
          }
        >
          {previewSrc && !previewFailed ? (
            <img
              src={previewSrc}
              alt={t("Shop logo preview")}
              className="h-full w-full object-cover"
              onError={() => setPreviewFailed(true)}
            />
          ) : (
            <ImageIcon className="h-9 w-9" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className={onboarding ? "text-sm font-semibold text-emerald-100" : "text-sm font-semibold text-foreground"}>
              {t("Shop logo")}
            </p>
            <p className={onboarding ? "mt-1 text-xs text-emerald-200/60" : "mt-1 text-xs text-muted-foreground"}>
              {t("Upload a square image for best results. It will appear in the dashboard and on the public booking page.")}
            </p>
            <p className={onboarding ? "mt-1 text-[11px] text-emerald-200/50" : "mt-1 text-[11px] text-muted-foreground"}>
              {t("PNG, JPG, or WebP. Maximum 2 MB.")}
            </p>
          </div>

          {selectedFile ? (
            <p className={onboarding ? "truncate text-xs text-emerald-200/80" : "truncate text-xs text-muted-foreground"}>
              {t("Selected: {name} ({size})", {
                name: selectedFile.name,
                size: formatLogoFileSize(selectedFile.size),
              })}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant={onboarding ? "outline" : "outline"}
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={controlsDisabled || !shopId}
              className={secondaryButtonClass}
            >
              <Upload className="h-4 w-4" />
              {t(trimmedLogoUrl ? "Choose another image" : "Choose image")}
            </Button>
            <input
              ref={fileInputRef}
              id={`${inputId}-file`}
              type="file"
              accept={SHOP_LOGO_ACCEPT}
              onChange={handleFileChange}
              className="hidden"
            />

            {selectedFile ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleUpload}
                  disabled={uploadDisabled}
                  className={primaryButtonClass}
                >
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  {uploading ? t("Uploading...") : t("Upload logo")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    clearSelectedFile();
                    setError(null);
                  }}
                  disabled={controlsDisabled}
                  className={secondaryButtonClass}
                >
                  {t("Cancel")}
                </Button>
              </>
            ) : null}

            {canRemoveSavedLogo ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRemove}
                disabled={controlsDisabled || !shopId}
                className={dangerButtonClass}
              >
                {removing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                {removing ? t("Removing...") : t("Remove logo")}
              </Button>
            ) : null}
          </div>

          {!shopId ? (
            <p className={onboarding ? "text-xs text-amber-200/80" : "text-xs text-amber-700 dark:text-amber-400"}>
              {t("Logo upload is available after your shop is created.")}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label
          htmlFor={inputId}
          className={onboarding ? "text-xs font-semibold text-emerald-100" : "text-xs font-medium"}
        >
          {t("Or paste a public image URL")}
        </Label>
        <Input
          id={inputId}
          type="text"
          inputMode="url"
          value={logoUrl}
          onChange={(event) => {
            onLogoChange(event.target.value);
            setError(null);
            setNotice(null);
          }}
          placeholder="https://example.com/logo.png"
          disabled={controlsDisabled}
          className={inputClass}
        />
        <p className={onboarding ? "text-[11px] text-emerald-200/50" : "text-[11px] text-muted-foreground"}>
          {t("External image URLs are saved with the rest of your shop details.")}
        </p>
        {trimmedLogoUrl && !isHttpUrl(trimmedLogoUrl) ? (
          <p className={onboarding ? "text-xs text-amber-200/80" : "text-xs text-amber-700 dark:text-amber-400"}>
            {t("Logo URL must start with http:// or https://")}
          </p>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className={
            onboarding
              ? "flex items-start gap-2 rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-200"
              : "flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400"
          }
        >
          <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>{t(error)}</span>
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className={
            notice.tone === "success"
              ? onboarding
                ? "flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-100"
                : "flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-600 dark:text-emerald-400"
              : onboarding
                ? "flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-100"
                : "flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400"
          }
        >
          {notice.tone === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          )}
          <span>{t(notice.message)}</span>
        </div>
      ) : null}

    </div>
  );
}

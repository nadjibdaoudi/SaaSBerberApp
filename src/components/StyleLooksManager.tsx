import { useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
  Images,
  Loader2,
  Pencil,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../app/components/ui/card";
import { Button } from "../app/components/ui/button";
import { Input } from "../app/components/ui/input";
import { Textarea } from "../app/components/ui/textarea";
import { Label } from "../app/components/ui/label";
import { Badge } from "../app/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../app/components/ui/select";
import { useI18n } from "../i18n";
import { servicesService, type Service } from "../services/supabase/services.service";
import {
  STYLE_LOOK_CATEGORIES,
  styleLooksService,
  type StyleLook,
  type StyleLookCategory,
} from "../services/supabase/styleLooks.service";
import {
  SHOP_GALLERY_ACCEPT,
  deleteShopGalleryFile,
  formatLogoFileSize,
  getShopGalleryPathFromUrl,
  uploadShopGalleryImage,
  validateShopGalleryFile,
} from "../services/supabase/storage.service";

interface StyleLooksManagerProps {
  shopId?: string | null;
}

type ImageSlotKey = "image1Url" | "image2Url" | "image3Url";
type ImageFiles = Record<ImageSlotKey, File | null>;
type ImagePreviews = Record<ImageSlotKey, string | null>;

interface LookFormState {
  id: string | null;
  draftId: string;
  name: string;
  category: StyleLookCategory;
  serviceId: string;
  summary: string;
  image1Url: string;
  image2Url: string;
  image3Url: string;
  position: number;
}

interface Notice {
  tone: "success" | "warning";
  message: string;
}

const IMAGE_SLOT_KEYS: ImageSlotKey[] = ["image1Url", "image2Url", "image3Url"];

function newDraftId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function emptyImages(): ImageFiles {
  return { image1Url: null, image2Url: null, image3Url: null };
}

function emptyPreviews(): ImagePreviews {
  return { image1Url: null, image2Url: null, image3Url: null };
}

function emptyForm(): LookFormState {
  return {
    id: null,
    draftId: newDraftId(),
    name: "",
    category: "Signature",
    serviceId: "",
    summary: "",
    image1Url: "",
    image2Url: "",
    image3Url: "",
    position: 1,
  };
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

interface ImageFieldProps {
  id: string;
  label: string;
  hint: string;
  valueUrl: string;
  previewUrl: string | null;
  file: File | null;
  disabled: boolean;
  inputRef: (element: HTMLInputElement | null) => void;
  onChoose: () => void;
  onFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onUrlChange: (value: string) => void;
  onClear: () => void;
}

function ImageField({
  id,
  label,
  hint,
  valueUrl,
  previewUrl,
  file,
  disabled,
  inputRef,
  onChoose,
  onFileChange,
  onUrlChange,
  onClear,
}: ImageFieldProps) {
  const { t } = useI18n();
  const previewSrc = previewUrl || (isHttpUrl(valueUrl) ? valueUrl.trim() : "");
  const inputId = `${id}-url`;
  const fileInputId = `${id}-file`;

  return (
    <div className="space-y-2 rounded-xl border border-border bg-muted/20 p-3">
      <div>
        <Label htmlFor={inputId} className="text-xs font-semibold">
          {label}
        </Label>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>
      </div>

      <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40 text-muted-foreground">
        {previewSrc ? (
          <img src={previewSrc} alt={label} className="h-full w-full object-cover" />
        ) : (
          <ImageIcon className="h-8 w-8" aria-hidden="true" />
        )}
        {file ? (
          <span className="absolute bottom-1 left-1 max-w-[90%] truncate rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-white">
            {file.name}
          </span>
        ) : null}
      </div>

      <input
        ref={inputRef}
        id={fileInputId}
        type="file"
        accept={SHOP_GALLERY_ACCEPT}
        onChange={onFileChange}
        disabled={disabled}
        className="hidden"
      />

      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onChoose}
          disabled={disabled}
          className="min-w-0 flex-1"
        >
          <Upload className="h-4 w-4" />
          {t(previewSrc ? "Choose another image" : "Choose image")}
        </Button>
        {previewSrc || valueUrl.trim() ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClear}
            disabled={disabled}
            className="text-red-600 hover:bg-red-500/10 dark:text-red-400"
            aria-label={t("Remove")}
          >
            <X className="h-4 w-4" />
          </Button>
        ) : null}
      </div>

      {file ? (
        <p className="truncate text-[11px] text-muted-foreground">
          {t("Selected: {name} ({size})", {
            name: file.name,
            size: formatLogoFileSize(file.size),
          })}
        </p>
      ) : null}

      <Input
        id={inputId}
        type="text"
        inputMode="url"
        value={valueUrl}
        onChange={(event) => onUrlChange(event.target.value)}
        placeholder={t("Or paste a public image URL")}
        disabled={disabled}
        className="font-mono text-xs"
      />
    </div>
  );
}

export function StyleLooksManager({ shopId }: StyleLooksManagerProps) {
  const { t } = useI18n();
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  const [looks, setLooks] = useState<StyleLook[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [servicesError, setServicesError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<LookFormState>(emptyForm);
  const [files, setFiles] = useState<ImageFiles>(emptyImages);
  const [previews, setPreviews] = useState<ImagePreviews>(emptyPreviews);
  const previewUrlsRef = useRef<ImagePreviews>(emptyPreviews());
  const fileInputRefs = useRef<Record<ImageSlotKey, HTMLInputElement | null>>({
    image1Url: null,
    image2Url: null,
    image3Url: null,
  });

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const revokeSlotPreview = (slot: ImageSlotKey) => {
    const current = previewUrlsRef.current[slot];
    if (current) URL.revokeObjectURL(current);
    previewUrlsRef.current[slot] = null;
  };

  const revokeAllPreviews = () => {
    for (const slot of IMAGE_SLOT_KEYS) revokeSlotPreview(slot);
  };

  useEffect(() => {
    return () => {
      revokeAllPreviews();
    };
  }, []);

  const resetImageInputs = () => {
    for (const slot of IMAGE_SLOT_KEYS) {
      revokeSlotPreview(slot);
      if (fileInputRefs.current[slot]) fileInputRefs.current[slot]!.value = "";
    }
    previewUrlsRef.current = emptyPreviews();
    setFiles(emptyImages());
    setPreviews(emptyPreviews());
  };

  const resetFormState = () => {
    resetImageInputs();
    setForm(emptyForm());
    setFormError(null);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
    resetFormState();
  };

  const loadData = async () => {
    if (!shopId) {
      setLooks([]);
      setServices([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    setServicesError(null);
    const [looksResult, servicesResult] = await Promise.allSettled([
      styleLooksService.getStyleLooks(),
      servicesService.getServices(),
    ]);

    if (looksResult.status === "fulfilled") {
      setLooks(looksResult.value);
    } else {
      console.error("Failed to load style looks:", looksResult.reason);
      setLoadError("Could not load the style gallery.");
    }

    if (servicesResult.status === "fulfilled") {
      setServices(servicesResult.value.filter((service) => service.active !== false));
    } else {
      console.error("Failed to load services for gallery:", servicesResult.reason);
      setServicesError("Could not load your services for the linked service list.");
    }

    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    if (!shopId) {
      setLooks([]);
      setServices([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.allSettled([styleLooksService.getStyleLooks(), servicesService.getServices()]).then(
      ([looksResult, servicesResult]) => {
        if (!active) return;
        if (looksResult.status === "fulfilled") {
          setLooks(looksResult.value);
        } else {
          console.error("Failed to load style looks:", looksResult.reason);
          setLoadError("Could not load the style gallery.");
        }
        if (servicesResult.status === "fulfilled") {
          setServices(servicesResult.value.filter((service) => service.active !== false));
        } else {
          console.error("Failed to load services for gallery:", servicesResult.reason);
          setServicesError("Could not load your services for the linked service list.");
        }
        setLoading(false);
      }
    );
    return () => {
      active = false;
      revokeAllPreviews();
    };
  }, [shopId]);

  const openAdd = () => {
    if (!shopId || saving) return;
    setNotice(null);
    setLoadError(null);
    resetFormState();
    const nextPosition = looks.reduce(
      (max, look) => Math.max(max, Number(look.position) || 0),
      0
    ) + 1;
    setForm({ ...emptyForm(), position: nextPosition });
    setFormOpen(true);
  };

  const openEdit = (look: StyleLook) => {
    if (!shopId || saving || !look.id) return;
    setNotice(null);
    setFormError(null);
    resetImageInputs();
    setForm({
      id: look.id,
      draftId: look.id,
      name: look.name,
      category: look.category,
      serviceId: look.serviceId || "",
      summary: look.summary,
      image1Url: look.image1Url,
      image2Url: look.image2Url,
      image3Url: look.image3Url,
      position: look.position || 1,
    });
    setFormOpen(true);
  };

  const handleFileSelection = (
    slot: ImageSlotKey,
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0] || null;
    setFormError(null);
    setNotice(null);

    if (!file) {
      resetSlot(slot);
      return;
    }

    const validationError = validateShopGalleryFile(file);
    if (validationError) {
      event.target.value = "";
      setFormError(validationError);
      return;
    }

    revokeSlotPreview(slot);
    const previewUrl = URL.createObjectURL(file);
    previewUrlsRef.current[slot] = previewUrl;
    setFiles((previous) => ({ ...previous, [slot]: file }));
    setPreviews((previous) => ({ ...previous, [slot]: previewUrl }));
    setForm((previous) => ({ ...previous, [slot]: "" }));
  };

  const resetSlot = (slot: ImageSlotKey) => {
    revokeSlotPreview(slot);
    if (fileInputRefs.current[slot]) fileInputRefs.current[slot]!.value = "";
    setFiles((previous) => ({ ...previous, [slot]: null }));
    setPreviews((previous) => ({ ...previous, [slot]: null }));
    setForm((previous) => ({ ...previous, [slot]: "" }));
  };

  const handleUrlChange = (slot: ImageSlotKey, value: string) => {
    setFormError(null);
    setNotice(null);
    if (files[slot] || previews[slot]) {
      revokeSlotPreview(slot);
      if (fileInputRefs.current[slot]) fileInputRefs.current[slot]!.value = "";
      setFiles((previous) => ({ ...previous, [slot]: null }));
      setPreviews((previous) => ({ ...previous, [slot]: null }));
    }
    setForm((previous) => ({ ...previous, [slot]: value }));
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);
    setNotice(null);

    if (!shopId) {
      setFormError("No shop is linked yet. Save your shop details before adding looks.");
      return;
    }

    const name = form.name.trim();
    if (!name) {
      setFormError("Look name is required.");
      return;
    }
    const summary = form.summary.trim();
    if (summary.length > 600) {
      setFormError("Description must be 600 characters or fewer.");
      return;
    }

    const resolvedUrls: Record<ImageSlotKey, string> = {
      image1Url: form.image1Url.trim(),
      image2Url: form.image2Url.trim(),
      image3Url: form.image3Url.trim(),
    };

    for (const slot of IMAGE_SLOT_KEYS) {
      if (files[slot]) continue;
      if (!isHttpUrl(resolvedUrls[slot])) {
        setFormError("Gallery images must be http:// or https:// URLs.");
        return;
      }
    }

    setSaving(true);
    const uploadedPaths: string[] = [];

    try {
      for (const slot of IMAGE_SLOT_KEYS) {
        const file = files[slot];
        if (!file) continue;
        const uploaded = await uploadShopGalleryImage(file, shopId, form.draftId);
        uploadedPaths.push(uploaded.path);
        resolvedUrls[slot] = uploaded.publicUrl;
      }

      for (const slot of IMAGE_SLOT_KEYS) {
        if (!isHttpUrl(resolvedUrls[slot])) {
          throw new Error("Gallery images must be http:// or https:// URLs.");
        }
      }

      const payload = {
        name,
        category: form.category,
        serviceId: form.serviceId || null,
        summary,
        image1Url: resolvedUrls.image1Url,
        image2Url: resolvedUrls.image2Url,
        image3Url: resolvedUrls.image3Url,
        position: form.position,
      };

      const previous = form.id ? looks.find((look) => look.id === form.id) : null;
      const saved = form.id
        ? await styleLooksService.updateStyleLook(form.id, payload)
        : await styleLooksService.addStyleLook(payload);

      let cleanupWarning = false;
      if (previous) {
        const oldUrls = [previous.image1Url, previous.image2Url, previous.image3Url];
        const newUrls = [resolvedUrls.image1Url, resolvedUrls.image2Url, resolvedUrls.image3Url];
        for (let index = 0; index < oldUrls.length; index += 1) {
          if (!oldUrls[index] || oldUrls[index] === newUrls[index]) continue;
          const path = getShopGalleryPathFromUrl(oldUrls[index]);
          if (!path) continue;
          try {
            await deleteShopGalleryFile(path);
          } catch (cleanupError) {
            cleanupWarning = true;
            console.error("Could not delete replaced gallery image:", cleanupError);
          }
        }
      }

      setLooks((previousLooks) => {
        const next = form.id
          ? previousLooks.map((look) => (look.id === saved.id ? saved : look))
          : [...previousLooks, saved];
        return next.sort((a, b) => {
          const posDiff = (Number(a.position) || 0) - (Number(b.position) || 0);
          if (posDiff !== 0) return posDiff;
          return String(a.id || "").localeCompare(String(b.id || ""));
        });
      });

      setNotice(
        cleanupWarning
          ? {
              tone: "warning",
              message: "The look was saved, but an old image file could not be deleted from storage.",
            }
          : { tone: "success", message: "Gallery look saved." }
      );
      setFormOpen(false);
      resetFormState();
    } catch (err: any) {
      console.error("Failed to save style look:", err);
      for (const path of uploadedPaths) {
        try {
          await deleteShopGalleryFile(path);
        } catch (cleanupError) {
          console.error("Could not clean up uploaded gallery image:", cleanupError);
        }
      }
      setFormError(err?.message ? t(err.message) : t("Could not save the style look. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (look: StyleLook) => {
    if (!look.id || deletingId || saving) return;
    if (!confirm(t('Are you sure you want to delete "{name}"?', { name: look.name }))) return;

    setDeletingId(look.id);
    setNotice(null);
    setFormError(null);
    setLoadError(null);

    try {
      await styleLooksService.deleteStyleLook(look.id);
      setLooks((previous) => previous.filter((item) => item.id !== look.id));
      if (form.id === look.id) {
        setFormOpen(false);
        resetFormState();
      }

      let cleanupFailed = false;
      for (const url of [look.image1Url, look.image2Url, look.image3Url]) {
        const path = getShopGalleryPathFromUrl(url);
        if (!path) continue;
        try {
          await deleteShopGalleryFile(path);
        } catch (cleanupError) {
          cleanupFailed = true;
          console.error("Could not delete gallery image after deleting look:", cleanupError);
        }
      }

      setNotice(
        cleanupFailed
          ? {
              tone: "warning",
              message: "The look was deleted, but some stored image files could not be removed.",
            }
          : { tone: "success", message: "Gallery look deleted." }
      );
    } catch (err: any) {
      console.error("Failed to delete style look:", err);
      setLoadError(t("Could not delete the style look. Please try again."));
    } finally {
      setDeletingId(null);
    }
  };

  const imageFields: {
    slot: ImageSlotKey;
    label: string;
    hint: string;
  }[] = [
    {
      slot: "image1Url",
      label: t("Main look image *"),
      hint: t("Large image on the right side of the card."),
    },
    {
      slot: "image2Url",
      label: t("Detail image 1 *"),
      hint: t("Top-left image on the card."),
    },
    {
      slot: "image3Url",
      label: t("Detail image 2 *"),
      hint: t("Bottom-left image on the card."),
    },
  ];

  return (
    <div className="space-y-6">
      <Card className="shadow-sm">
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Images className="h-5 w-5 text-primary" />
              {t("Style Gallery")}
            </CardTitle>
            <CardDescription>
              {t("Manage the looks shown in the Arwah gallery. Each card keeps the same layout and links directly to the service you choose.")}
            </CardDescription>
          </div>
          {shopId && !formOpen ? (
            <Button
              id="add-style-look-button"
              type="button"
              onClick={openAdd}
              disabled={loading || saving}
              className="shrink-0"
            >
              <Plus className="h-4 w-4" />
              {t("Add Look")}
            </Button>
          ) : null}
        </CardHeader>
        {notice ? (
          <CardContent className="pt-0">
            <div
              role="status"
              className={
                notice.tone === "success"
                  ? "flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-600 dark:text-emerald-400"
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
          </CardContent>
        ) : null}
      </Card>

      {!shopId ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center text-sm text-muted-foreground">
            <Images className="h-10 w-10 opacity-40" aria-hidden="true" />
            <p>{t("No shop is linked yet. Save your shop details before adding looks.")}</p>
          </CardContent>
        </Card>
      ) : formOpen ? (
        <Card id="style-look-form" className="border-primary/20 shadow-sm">
          <CardHeader>
            <CardTitle>{form.id ? t("Edit Look") : t("Add Style Look")}</CardTitle>
            <CardDescription>
              {t("Style look details, category, linked service, and its three gallery images.")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor={`${reactId}-name`}>{t("Look Name *")}</Label>
                  <Input
                    id={`${reactId}-name`}
                    value={form.name}
                    onChange={(event) => {
                      setForm((previous) => ({ ...previous, name: event.target.value }));
                      setFormError(null);
                    }}
                    maxLength={80}
                    required
                    disabled={saving}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={`${reactId}-category`}>{t("Category")}</Label>
                  <Select
                    value={form.category}
                    onValueChange={(value) =>
                      setForm((previous) => ({
                        ...previous,
                        category: value as StyleLookCategory,
                      }))
                    }
                    disabled={saving}
                  >
                    <SelectTrigger id={`${reactId}-category`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STYLE_LOOK_CATEGORIES.map((category) => (
                        <SelectItem key={category} value={category}>
                          {t(category)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={`${reactId}-service`}>{t("Linked Service")}</Label>
                <Select
                  value={form.serviceId || "none"}
                  onValueChange={(value) =>
                    setForm((previous) => ({
                      ...previous,
                      serviceId: value === "none" ? "" : value,
                    }))
                  }
                  disabled={saving || loading}
                >
                  <SelectTrigger id={`${reactId}-service`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t("No specific service")}</SelectItem>
                    {services.map((service) => (
                      <SelectItem key={service.id} value={service.id || ""}>
                        {service.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  {t("The booking button on this look opens the selected service.")}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={`${reactId}-summary`}>{t("Description")}</Label>
                <Textarea
                  id={`${reactId}-summary`}
                  value={form.summary}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, summary: event.target.value }))
                  }
                  rows={3}
                  maxLength={600}
                  disabled={saving}
                />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <Label>{t("Look images *")}</Label>
                  <span className="text-[11px] text-muted-foreground">
                    {t("PNG, JPG, or WebP. Maximum 5 MB each.")}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {imageFields.map((field) => (
                    <ImageField
                      key={field.slot}
                      id={`${reactId}-${field.slot}`}
                      label={field.label}
                      hint={field.hint}
                      valueUrl={form[field.slot]}
                      previewUrl={previews[field.slot]}
                      file={files[field.slot]}
                      disabled={saving}
                      inputRef={(element) => {
                        fileInputRefs.current[field.slot] = element;
                      }}
                      onChoose={() => fileInputRefs.current[field.slot]?.click()}
                      onFileChange={(event) => handleFileSelection(field.slot, event)}
                      onUrlChange={(value) => handleUrlChange(field.slot, value)}
                      onClear={() => resetSlot(field.slot)}
                    />
                  ))}
                </div>
              </div>

              {formError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>{t(formError)}</span>
                </div>
              ) : null}

              <div className="flex items-center justify-end gap-3 border-t pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeForm}
                  disabled={saving}
                >
                  {t("Cancel")}
                </Button>
                <Button type="submit" disabled={saving} className="min-w-[120px]">
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {t("Saving...")}
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      {t("Save Look")}
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {loadError ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-600 dark:text-red-400 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0" />
                <span>{t(loadError)}</span>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => void loadData()}>
                {t("Try Again")}
              </Button>
            </div>
          ) : null}

          {servicesError ? (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{t(servicesError)}</span>
            </div>
          ) : null}

          {looks.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                <Images className="h-10 w-10 text-muted-foreground/50" aria-hidden="true" />
                <p className="max-w-md text-sm text-muted-foreground">
                  {t("No style looks yet. Add your first look to show it in the Arwah gallery.")}
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {looks.map((look, index) => {
                const linkedService = look.serviceId
                  ? services.find((service) => service.id === look.serviceId)
                  : null;
                return (
                  <Card key={look.id} className="overflow-hidden shadow-sm">
                    <CardContent className="space-y-4 p-4">
                      <div className="flex gap-4">
                        <img
                          src={look.image1Url}
                          alt={look.name}
                          className="h-24 w-32 flex-shrink-0 rounded-xl border border-border bg-muted object-cover"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                                {t(look.category)}
                              </p>
                              <h3 className="truncate text-base font-semibold text-foreground">
                                {look.name}
                              </h3>
                            </div>
                            <Badge variant="outline" className="shrink-0 font-mono">
                              {String(index + 1).padStart(2, "0")}
                            </Badge>
                          </div>
                          <p className="truncate text-xs text-muted-foreground">
                            {linkedService
                              ? `${t("Linked Service")}: ${linkedService.name}`
                              : t("No specific service")}
                          </p>
                          {look.summary ? (
                            <p className="line-clamp-2 text-xs text-muted-foreground/80">
                              {look.summary}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                        <div className="flex gap-2">
                          {[look.image2Url, look.image3Url].map((url, imageIndex) => (
                            <img
                              key={`${look.id}-detail-${imageIndex}`}
                              src={url}
                              alt={`${look.name} ${imageIndex + 1}`}
                              className="h-10 w-14 rounded-md border border-border bg-muted object-cover"
                            />
                          ))}
                        </div>
                        <div className="ms-auto flex gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openEdit(look)}
                            disabled={saving || Boolean(deletingId)}
                          >
                            <Pencil className="h-4 w-4" />
                            {t("Edit")}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void handleDelete(look)}
                            disabled={saving || Boolean(deletingId)}
                            className="text-red-600 hover:bg-red-500/10 dark:text-red-400"
                          >
                            {deletingId === look.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                            {t("Delete")}
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

import { supabase } from "../../lib/supabase";

export const SHOP_LOGO_BUCKET = "shop-logos";
export const MAX_SHOP_LOGO_BYTES = 2 * 1024 * 1024;
export const SHOP_LOGO_ACCEPT = "image/png,image/jpeg,image/webp";

export const SHOP_GALLERY_BUCKET = "shop-gallery";
export const MAX_SHOP_GALLERY_BYTES = 5 * 1024 * 1024;
export const SHOP_GALLERY_ACCEPT = "image/png,image/jpeg,image/webp";

const SHOP_LOGO_EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export interface UploadedShopLogo {
  path: string;
  publicUrl: string;
}

function errorDetails(error: unknown): { status: number; message: string } {
  const value = (error ?? {}) as {
    message?: unknown;
    statusCode?: unknown;
    status?: unknown;
  };
  const status = Number(value.statusCode ?? value.status ?? 0);
  return {
    status: Number.isFinite(status) ? status : 0,
    message: String(value.message ?? "").toLowerCase(),
  };
}

function uploadErrorMessage(error: unknown): string {
  const { status, message } = errorDetails(error);
  if (
    status === 413 ||
    message.includes("too large") ||
    message.includes("file size") ||
    message.includes("maximum size")
  ) {
    return "Logo must be 2 MB or smaller.";
  }
  if (
    message.includes("mime") ||
    message.includes("content type") ||
    message.includes("content-type")
  ) {
    return "Logo must be a PNG, JPG, or WebP image.";
  }
  if (message.includes("bucket not found") || status === 404) {
    return "Logo storage is not configured yet. Please contact support.";
  }
  if (
    status === 403 ||
    status === 401 ||
    message.includes("row-level security") ||
    message.includes("not authorized") ||
    message.includes("forbidden") ||
    message.includes("violates row-level")
  ) {
    return "You do not have permission to upload a logo for this shop.";
  }
  return "Could not upload the logo. Please try again.";
}

function deleteErrorMessage(error: unknown): string {
  const { status, message } = errorDetails(error);
  if (message.includes("bucket not found") || status === 404) {
    return "Logo storage is not configured yet. Please contact support.";
  }
  if (
    status === 403 ||
    status === 401 ||
    message.includes("row-level security") ||
    message.includes("not authorized") ||
    message.includes("forbidden")
  ) {
    return "You do not have permission to remove this logo file.";
  }
  return "Could not remove the logo file from storage. Please try again.";
}

export function validateShopLogoFile(file: File | null | undefined): string | null {
  if (!file) return "Select a logo image first.";
  if (!SHOP_LOGO_EXTENSIONS[file.type]) {
    return "Logo must be a PNG, JPG, or WebP image.";
  }
  if (file.size <= 0) return "The selected logo file is empty.";
  if (file.size > MAX_SHOP_LOGO_BYTES) return "Logo must be 2 MB or smaller.";
  return null;
}

export function formatLogoFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function randomToken(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function uploadShopLogo(file: File, shopId: string): Promise<UploadedShopLogo> {
  const validationError = validateShopLogoFile(file);
  if (validationError) throw new Error(validationError);

  if (!shopId || /[\\/]/.test(shopId) || shopId.includes("..")) {
    throw new Error("No shop is linked yet. Save your shop details before uploading a logo.");
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) {
    throw new Error("Please sign in again before uploading a logo.");
  }

  const extension = SHOP_LOGO_EXTENSIONS[file.type];
  const objectPath = `${user.id}/${shopId}/logo-${Date.now()}-${randomToken()}.${extension}`;

  const { error } = await supabase.storage.from(SHOP_LOGO_BUCKET).upload(objectPath, file, {
    contentType: file.type,
    cacheControl: "3600",
    upsert: false,
  });

  if (error) {
    console.error("Logo upload failed:", error);
    throw new Error(uploadErrorMessage(error));
  }

  const { data } = supabase.storage.from(SHOP_LOGO_BUCKET).getPublicUrl(objectPath);
  return { path: objectPath, publicUrl: data.publicUrl };
}

export async function deleteShopLogoFile(path: string): Promise<void> {
  if (!path) return;
  const { error } = await supabase.storage.from(SHOP_LOGO_BUCKET).remove([path]);
  if (error) {
    console.error("Logo file deletion failed:", error);
    throw new Error(deleteErrorMessage(error));
  }
}

function getPublicBucketPathFromUrl(
  url: string | null | undefined,
  bucket: string
): string | null {
  const value = String(url || "").trim();
  if (!value) return null;

  try {
    const parsed = new URL(value);
    const configured = String(import.meta.env.VITE_SUPABASE_URL || "").trim();
    if (configured) {
      const base = new URL(configured);
      if (parsed.origin !== base.origin) return null;
    }

    const prefix = `/storage/v1/object/public/${bucket}/`;
    if (!parsed.pathname.startsWith(prefix)) return null;

    const encodedPath = parsed.pathname.slice(prefix.length);
    if (!encodedPath) return null;
    const path = encodedPath
      .split("/")
      .map((segment) => decodeURIComponent(segment))
      .join("/");
    if (!path || path.split("/").some((segment) => !segment || segment === "." || segment === "..")) {
      return null;
    }
    return path;
  } catch {
    return null;
  }
}

/**
 * Returns the object path only when the URL points to this project's
 * `shop-logos` public bucket. External logo URLs are never deleted.
 */
export function getShopLogoPathFromUrl(url: string | null | undefined): string | null {
  return getPublicBucketPathFromUrl(url, SHOP_LOGO_BUCKET);
}

/**
 * Returns the object path only when the URL points to this project's
 * `shop-gallery` public bucket. External gallery URLs are never deleted.
 */
export function getShopGalleryPathFromUrl(url: string | null | undefined): string | null {
  return getPublicBucketPathFromUrl(url, SHOP_GALLERY_BUCKET);
}

function galleryUploadErrorMessage(error: unknown): string {
  const { status, message } = errorDetails(error);
  if (
    status === 413 ||
    message.includes("too large") ||
    message.includes("file size") ||
    message.includes("maximum size")
  ) {
    return "Gallery image must be 5 MB or smaller.";
  }
  if (
    message.includes("mime") ||
    message.includes("content type") ||
    message.includes("content-type")
  ) {
    return "Gallery image must be a PNG, JPG, or WebP image.";
  }
  if (message.includes("bucket not found") || status === 404) {
    return "Gallery storage is not configured yet. Please contact support.";
  }
  if (
    status === 403 ||
    status === 401 ||
    message.includes("row-level security") ||
    message.includes("not authorized") ||
    message.includes("forbidden") ||
    message.includes("violates row-level")
  ) {
    return "You do not have permission to upload images for this shop.";
  }
  return "Could not upload the gallery image. Please try again.";
}

function galleryDeleteErrorMessage(error: unknown): string {
  const { status, message } = errorDetails(error);
  if (message.includes("bucket not found") || status === 404) {
    return "Gallery storage is not configured yet. Please contact support.";
  }
  if (
    status === 403 ||
    status === 401 ||
    message.includes("row-level security") ||
    message.includes("not authorized") ||
    message.includes("forbidden")
  ) {
    return "You do not have permission to remove this gallery image file.";
  }
  return "Could not delete the gallery image file from storage.";
}

export function validateShopGalleryFile(file: File | null | undefined): string | null {
  if (!file) return "Select a gallery image first.";
  if (!SHOP_LOGO_EXTENSIONS[file.type]) {
    return "Gallery image must be a PNG, JPG, or WebP image.";
  }
  if (file.size <= 0) return "The selected gallery image is empty.";
  if (file.size > MAX_SHOP_GALLERY_BYTES) return "Gallery image must be 5 MB or smaller.";
  return null;
}

export async function uploadShopGalleryImage(
  file: File,
  shopId: string,
  folderId: string
): Promise<UploadedShopLogo> {
  const validationError = validateShopGalleryFile(file);
  if (validationError) throw new Error(validationError);

  if (!shopId || /[\\/]/.test(shopId) || shopId.includes("..")) {
    throw new Error("No shop is linked yet. Save your shop details before adding looks.");
  }
  const folder = String(folderId || "").trim();
  if (!folder || !/^[a-zA-Z0-9_-]+$/.test(folder)) {
    throw new Error("Could not determine the gallery look folder.");
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) {
    throw new Error("Please sign in again before uploading a gallery image.");
  }

  const extension = SHOP_LOGO_EXTENSIONS[file.type];
  const objectPath = `${user.id}/${shopId}/${folder}/${Date.now()}-${randomToken()}.${extension}`;

  const { error } = await supabase.storage.from(SHOP_GALLERY_BUCKET).upload(objectPath, file, {
    contentType: file.type,
    cacheControl: "3600",
    upsert: false,
  });

  if (error) {
    console.error("Gallery image upload failed:", error);
    throw new Error(galleryUploadErrorMessage(error));
  }

  const { data } = supabase.storage.from(SHOP_GALLERY_BUCKET).getPublicUrl(objectPath);
  return { path: objectPath, publicUrl: data.publicUrl };
}

export async function deleteShopGalleryFile(path: string): Promise<void> {
  if (!path) return;
  const { error } = await supabase.storage.from(SHOP_GALLERY_BUCKET).remove([path]);
  if (error) {
    console.error("Gallery file deletion failed:", error);
    throw new Error(galleryDeleteErrorMessage(error));
  }
}

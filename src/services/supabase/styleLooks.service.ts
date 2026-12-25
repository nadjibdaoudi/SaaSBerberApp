import type { DbRow } from "./_shared";
import { createShopCrudService, parseDate } from "./_shared";

export type StyleLookCategory = "Signature" | "Ritual" | "Grooming";

export const STYLE_LOOK_CATEGORIES: StyleLookCategory[] = [
  "Signature",
  "Ritual",
  "Grooming",
];

export interface StyleLook {
  id?: string;
  name: string;
  category: StyleLookCategory;
  serviceId: string | null;
  summary: string;
  image1Url: string;
  image2Url: string;
  image3Url: string;
  position: number;
  createdAt?: Date;
  updatedAt?: Date;
}

function mapStyleLook(row: DbRow): StyleLook {
  const category = STYLE_LOOK_CATEGORIES.includes(row.category)
    ? (row.category as StyleLookCategory)
    : "Signature";
  return {
    id: row.id,
    name: row.name ?? "",
    category,
    serviceId: row.service_id ?? null,
    summary: row.summary ?? "",
    image1Url: row.image1_url ?? "",
    image2Url: row.image2_url ?? "",
    image3Url: row.image3_url ?? "",
    position: Number(row.position ?? 0),
    createdAt: parseDate(row.created_at),
    updatedAt: parseDate(row.updated_at),
  };
}

function styleLookToDb(input: Partial<StyleLook>): DbRow {
  const row: DbRow = {};
  if (input.name !== undefined) row.name = input.name.trim();
  if (input.category !== undefined) row.category = input.category;
  if (input.serviceId !== undefined) row.service_id = input.serviceId || null;
  if (input.summary !== undefined) row.summary = input.summary.trim();
  if (input.image1Url !== undefined) row.image1_url = input.image1Url.trim();
  if (input.image2Url !== undefined) row.image2_url = input.image2Url.trim();
  if (input.image3Url !== undefined) row.image3_url = input.image3Url.trim();
  if (input.position !== undefined) row.position = input.position;
  return row;
}

const crud = createShopCrudService<StyleLook>({
  table: "shop_style_looks",
  label: "style looks",
  map: mapStyleLook,
  toDb: styleLookToDb,
  orders: [
    { column: "position", ascending: true },
    { column: "created_at", ascending: true },
  ],
});

export const styleLooksService = {
  getStyleLooks: crud.list,
  getStyleLook: crud.get,
  addStyleLook: crud.add,
  updateStyleLook: crud.update,
  deleteStyleLook: crud.remove,
  subscribeToStyleLooks: crud.subscribe,
};

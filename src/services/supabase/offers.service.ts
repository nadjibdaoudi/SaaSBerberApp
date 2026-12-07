import type { DbRow } from "./_shared";
import { createShopCrudService, parseDate, toDateOnly } from "./_shared";

export interface Offer {
  id?: string;
  name: string;
  description: string;
  type: "discount" | "package" | "loyalty";
  value: number;
  valueType: "percentage" | "fixed";
  startDate: Date;
  endDate?: Date;
  active: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

function mapOffer(row: DbRow): Offer {
  return {
    id: row.id,
    name: row.name ?? "",
    description: row.description ?? "",
    type: row.type ?? "discount",
    value: Number(row.value ?? 0),
    valueType: row.value_type ?? "percentage",
    startDate: parseDate(row.start_date) ?? new Date(),
    endDate: parseDate(row.end_date),
    active: row.active ?? true,
    createdAt: parseDate(row.created_at),
    updatedAt: parseDate(row.updated_at),
  };
}

function offerToDb(input: Partial<Offer>): DbRow {
  const row: DbRow = {};
  if (input.name !== undefined) row.name = input.name.trim();
  if (input.description !== undefined) row.description = input.description.trim();
  if (input.type !== undefined) row.type = input.type;
  if (input.value !== undefined) row.value = input.value;
  if (input.valueType !== undefined) row.value_type = input.valueType;
  if (input.startDate !== undefined) row.start_date = toDateOnly(input.startDate);
  if (input.endDate !== undefined) row.end_date = toDateOnly(input.endDate);
  if (input.active !== undefined) row.active = input.active;
  return row;
}

const crud = createShopCrudService<Offer>({
  table: "offers",
  label: "offers",
  map: mapOffer,
  toDb: offerToDb,
  orders: [{ column: "start_date", ascending: false }],
});

export const offersService = {
  getOffers: crud.list,
  getOffer: crud.get,
  addOffer: crud.add,
  updateOffer: crud.update,
  deleteOffer: crud.remove,
  subscribeToOffers: crud.subscribe,
};

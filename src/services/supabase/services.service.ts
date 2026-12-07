import type { DbRow } from "./_shared";
import { createShopCrudService, parseDate } from "./_shared";

export interface Service {
  id?: string;
  name: string;
  description: string;
  price: number;
  duration: number;
  category: string;
  employeeIds: string[];
  active: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

function mapService(row: DbRow): Service {
  return {
    id: row.id,
    name: row.name ?? "",
    description: row.description ?? "",
    price: Number(row.price ?? 0),
    duration: Number(row.duration ?? 30),
    category: row.category ?? "",
    employeeIds: Array.isArray(row.employee_ids) ? row.employee_ids : [],
    active: row.active ?? true,
    createdAt: parseDate(row.created_at),
    updatedAt: parseDate(row.updated_at),
  };
}

function serviceToDb(input: Partial<Service>): DbRow {
  const row: DbRow = {};
  if (input.name !== undefined) row.name = input.name.trim();
  if (input.description !== undefined) row.description = input.description.trim();
  if (input.price !== undefined) row.price = input.price;
  if (input.duration !== undefined) row.duration = input.duration;
  if (input.category !== undefined) row.category = input.category.trim();
  if (input.employeeIds !== undefined) row.employee_ids = input.employeeIds;
  if (input.active !== undefined) row.active = input.active;
  return row;
}

const crud = createShopCrudService<Service>({
  table: "services",
  label: "services",
  map: mapService,
  toDb: serviceToDb,
  orders: [{ column: "name" }],
});

export const servicesService = {
  getServices: crud.list,
  getService: crud.get,
  addService: crud.add,
  updateService: crud.update,
  deleteService: crud.remove,
  subscribeToServices: crud.subscribe,
};

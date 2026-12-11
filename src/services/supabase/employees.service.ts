import type { DbRow } from "./_shared";
import { createShopCrudService, parseDate, toDateOnly } from "./_shared";

export interface Employee {
  id?: string;
  name: string;
  email: string;
  phone: string;
  role: "admin" | "manager" | "stylist" | "technician" | "receptionist";
  status: "active" | "on-leave" | "inactive";
  serviceIds: string[];
  specialties: string[];
  hireDate: Date;
  appointmentsCount: number;
  rating: number;
  baseSalary: number;
  commissionRateServices: number;
  commissionRateProducts: number;
  schedule?: { [day: string]: { start: string; end: string; available: boolean } } | null;
  createdAt?: Date;
  updatedAt?: Date;
}

function mapEmployee(row: DbRow): Employee {
  return {
    id: row.id,
    name: row.name ?? "",
    email: row.email ?? "",
    phone: row.phone ?? "",
    role: row.role ?? "stylist",
    status: row.status ?? "active",
    serviceIds: Array.isArray(row.service_ids) ? row.service_ids : [],
    specialties: Array.isArray(row.specialties) ? row.specialties : [],
    hireDate: parseDate(row.hire_date) ?? new Date(),
    appointmentsCount: Number(row.appointments_count ?? 0),
    rating: Number(row.rating ?? 0),
    baseSalary: Number(row.base_salary ?? 0),
    commissionRateServices: Number(row.commission_rate_services ?? 0),
    commissionRateProducts: Number(row.commission_rate_products ?? 0),
    schedule: row.schedule ?? undefined,
    createdAt: parseDate(row.created_at),
    updatedAt: parseDate(row.updated_at),
  };
}

function employeeToDb(input: Partial<Employee>): DbRow {
  const row: DbRow = {};
  if (input.name !== undefined) row.name = input.name.trim();
  if (input.email !== undefined) row.email = input.email.trim();
  if (input.phone !== undefined) row.phone = input.phone.trim();
  if (input.role !== undefined) row.role = input.role;
  if (input.status !== undefined) row.status = input.status;
  if (input.serviceIds !== undefined) row.service_ids = input.serviceIds;
  if (input.specialties !== undefined) row.specialties = input.specialties;
  if (input.hireDate !== undefined) row.hire_date = toDateOnly(input.hireDate);
  if (input.appointmentsCount !== undefined) row.appointments_count = input.appointmentsCount;
  if (input.rating !== undefined) row.rating = input.rating;
  if (input.baseSalary !== undefined) row.base_salary = input.baseSalary;
  if (input.commissionRateServices !== undefined) row.commission_rate_services = input.commissionRateServices;
  if (input.commissionRateProducts !== undefined) row.commission_rate_products = input.commissionRateProducts;
  if (input.schedule !== undefined) row.schedule = input.schedule;
  return row;
}

const crud = createShopCrudService<Employee>({
  table: "employees",
  label: "employees",
  map: mapEmployee,
  toDb: employeeToDb,
  orders: [{ column: "name" }],
});

export const employeesService = {
  getEmployees: crud.list,
  getEmployee: crud.get,
  addEmployee: crud.add,
  updateEmployee: crud.update,
  deleteEmployee: crud.remove,
  subscribeToEmployees: crud.subscribe,
};

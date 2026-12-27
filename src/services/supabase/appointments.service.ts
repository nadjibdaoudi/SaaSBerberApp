import type { DbRow } from "./_shared";
import { createShopCrudService, parseDate, toDateOnly } from "./_shared";

export interface Appointment {
  id?: string;
  clientId: string;
  serviceId: string;
  employeeId: string;
  date: Date;
  time: string;
  duration: number;
  status: "pending" | "confirmed" | "completed" | "cancelled";
  price: number;
  notes?: string;
  customerName?: string;
  customerPhone?: string;
  clientName?: string;
  clientPhone?: string;
  serviceName?: string;
  employeeName?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

function mapAppointment(row: DbRow): Appointment {
  return {
    id: row.id,
    clientId: row.client_id,
    serviceId: row.service_id ?? "",
    employeeId: row.employee_id ?? "",
    date: parseDate(row.date) ?? new Date(),
    time: (row.time ?? "09:00").slice(0, 5),
    duration: Number(row.duration ?? 60),
    status: row.status ?? "pending",
    price: Number(row.price ?? 0),
    notes: row.notes ?? undefined,
    customerName: String(row.customer_name ?? "").trim() || undefined,
    customerPhone: String(row.customer_phone ?? "").trim() || undefined,
    createdAt: parseDate(row.created_at),
    updatedAt: parseDate(row.updated_at),
  };
}

function appointmentToDb(input: Partial<Appointment>): DbRow {
  const row: DbRow = {};
  if (input.clientId !== undefined) row.client_id = input.clientId;
  if (input.serviceId !== undefined) row.service_id = input.serviceId || null;
  if (input.employeeId !== undefined) row.employee_id = input.employeeId || null;
  if (input.date !== undefined) row.date = toDateOnly(input.date);
  if (input.time !== undefined) row.time = input.time.slice(0, 5);
  if (input.duration !== undefined) row.duration = input.duration;
  if (input.status !== undefined) row.status = input.status;
  if (input.price !== undefined) row.price = input.price;
  if (input.notes !== undefined) row.notes = input.notes.trim() || null;
  if (input.customerName !== undefined) row.customer_name = input.customerName?.trim() || null;
  if (input.customerPhone !== undefined) row.customer_phone = input.customerPhone?.trim() || null;
  return row;
}

const crud = createShopCrudService<Appointment>({
  table: "appointments",
  label: "appointments",
  map: mapAppointment,
  toDb: appointmentToDb,
  orders: [
    { column: "date", ascending: true },
    { column: "time", ascending: true },
  ],
});

export const appointmentsService = {
  getAppointments: crud.list,
  getAppointment: crud.get,
  addAppointment: crud.add,
  updateAppointment: crud.update,
  deleteAppointment: crud.remove,
  subscribeToAppointments: crud.subscribe,

  getAppointmentsByClient: async (clientId: string): Promise<Appointment[]> => {
    return crud.listWhere("client_id", clientId);
  },

  updateAppointmentStatus: async (
    id: string,
    status: Appointment["status"]
  ): Promise<Appointment> => {
    return crud.update(id, { status });
  },
};

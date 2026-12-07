import { supabase } from "../../lib/supabase";
import { createShopCrudService, dbError, parseDate, toDateOnly, type DbRow } from "./_shared";

export interface Client {
  id?: string;
  name: string;
  email: string;
  phone: string;
  address?: string;
  status: "active" | "inactive" | "vip";
  totalSpent: number;
  appointmentsCount: number;
  lastVisit?: Date;
  joinDate: Date;
  notes?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

function mapClient(row: DbRow): Client {
  return {
    id: row.id,
    name: row.name ?? "",
    email: row.email ?? "",
    phone: row.phone ?? "",
    address: row.address ?? undefined,
    status: row.status ?? "active",
    totalSpent: Number(row.total_spent ?? 0),
    appointmentsCount: Number(row.appointments_count ?? 0),
    lastVisit: parseDate(row.last_visit),
    joinDate: parseDate(row.join_date) ?? new Date(),
    notes: row.notes ?? undefined,
    createdAt: parseDate(row.created_at),
    updatedAt: parseDate(row.updated_at),
  };
}

function clientToDb(input: Partial<Client>): DbRow {
  const row: DbRow = {};
  if (input.name !== undefined) row.name = input.name.trim();
  if (input.email !== undefined) row.email = input.email.trim();
  if (input.phone !== undefined) row.phone = input.phone.trim();
  if (input.address !== undefined) row.address = input.address.trim() || null;
  if (input.status !== undefined) row.status = input.status;
  if (input.totalSpent !== undefined) row.total_spent = input.totalSpent;
  if (input.appointmentsCount !== undefined) row.appointments_count = input.appointmentsCount;
  if (input.lastVisit !== undefined) row.last_visit = toDateOnly(input.lastVisit);
  if (input.joinDate !== undefined) row.join_date = toDateOnly(input.joinDate);
  if (input.notes !== undefined) row.notes = input.notes.trim() || null;
  return row;
}

const crud = createShopCrudService<Client>({
  table: "clients",
  label: "clients",
  map: mapClient,
  toDb: clientToDb,
  orders: [{ column: "name" }],
});

export const clientsService = {
  getClients: crud.list,
  getClient: crud.get,
  addClient: crud.add,
  updateClient: crud.update,
  deleteClient: crud.remove,
  subscribeToClients: crud.subscribe,

  /**
   * Atomically records a completed sale for a client.
   */
  updateClientStats: async (clientId: string, amount: number): Promise<void> => {
    const { error } = await supabase.rpc("increment_client_stats", {
      p_client_id: clientId,
      p_amount: amount,
    });
    if (error) throw dbError(error, "Could not update client statistics");
  },
};

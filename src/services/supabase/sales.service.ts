import { supabase } from "../../lib/supabase";
import { dbError, type DbRow } from "./_shared";

export type PaymentMethod = "cash" | "card";

export interface SaleItem {
  id: string;
  saleId: string;
  serviceId?: string;
  productId?: string;
  employeeId?: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  commissionAmount: number;
}

export type PaymentStatus = "paid" | "unpaid" | "partial";

export interface Sale {
  id: string;
  clientId?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  subtotal: number;
  tax: number;
  total: number;
  createdAt: Date;
  items: SaleItem[];
}

export interface CreateSaleInput {
  clientId?: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus?: PaymentStatus;
  items: Array<{ type: "service" | "product"; id: string; quantity: number; employeeId?: string | null }>;
}

function mapSaleItem(row: DbRow): SaleItem {
  return {
    id: row.id,
    saleId: row.sale_id,
    serviceId: row.service_id ?? undefined,
    productId: row.product_id ?? undefined,
    employeeId: row.employee_id ?? undefined,
    name: row.name ?? "",
    unitPrice: Number(row.unit_price ?? 0),
    quantity: Number(row.quantity ?? 0),
    lineTotal: Number(row.line_total ?? 0),
    commissionAmount: Number(row.commission_amount ?? 0),
  };
}

function mapSale(row: DbRow): Sale {
  return {
    id: row.id,
    clientId: row.client_id ?? undefined,
    paymentMethod: row.payment_method ?? "cash",
    paymentStatus: (row.payment_status ?? "paid") as PaymentStatus,
    subtotal: Number(row.subtotal ?? 0),
    tax: Number(row.tax ?? 0),
    total: Number(row.total ?? 0),
    createdAt: new Date(row.created_at),
    items: Array.isArray(row.sale_items) ? row.sale_items.map(mapSaleItem) : [],
  };
}

const SELECT = "*, sale_items(*)";

export const salesService = {
  /**
   * Creates the sale on the server. The RPC reads prices from the catalog,
   * applies product discounts, decrements stock and updates client stats in
   * one transaction.
   */
  createSale: async (input: CreateSaleInput): Promise<Sale> => {
    if (!input.items.length) throw new Error("The cart is empty.");

    const { data, error } = await supabase.rpc("create_sale", {
      p_client_id: input.clientId || null,
      p_payment_method: input.paymentMethod,
      p_items: input.items.map((item) => ({
        type: item.type,
        id: item.id,
        quantity: item.quantity,
        employee_id: item.employeeId || null,
      })),
      p_payment_status: input.paymentStatus || "paid",
    });

    if (error) throw dbError(error, "Could not record the sale");

    const saleId = data as string;
    const sale = await salesService.getSale(saleId);
    if (!sale) throw new Error("The sale was recorded but could not be loaded.");
    return sale;
  },

  getSale: async (id: string): Promise<Sale | null> => {
    const { data, error } = await supabase
      .from("sales")
      .select(SELECT)
      .eq("id", id)
      .maybeSingle();

    if (error) throw dbError(error, "Could not load the sale");
    return data ? mapSale(data) : null;
  },

  /**
   * Returns newest first. Date filters are evaluated on the server so the
   * reports screen does not download the whole history.
   */
  getSales: async (options?: { from?: Date; to?: Date; limit?: number }): Promise<Sale[]> => {
    let query = supabase.from("sales").select(SELECT).order("created_at", { ascending: false });

    if (options?.from) query = query.gte("created_at", options.from.toISOString());
    if (options?.to) query = query.lte("created_at", options.to.toISOString());
    if (options?.limit) query = query.limit(options.limit);

    const { data, error } = await query;
    if (error) throw dbError(error, "Could not load sales");
    return (data ?? []).map(mapSale);
  },
};

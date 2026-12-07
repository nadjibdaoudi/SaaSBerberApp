import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "../../lib/supabase";

export type DbRow = Record<string, any>;
export type RealtimeCallback<T> = (data: T[], error?: Error) => void;

export function dbError(
  error: { message: string; details?: string | null; hint?: string | null; code?: string } | null | undefined,
  context: string
): Error {
  if (!error) return new Error(context);
  const extra = [error.code, error.details, error.hint].filter(Boolean).join(" | ");
  return new Error(`${context}: ${error.message}${extra ? ` (${extra})` : ""}`);
}

export function parseDate(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  return new Date(value.length === 10 ? `${value}T00:00:00` : value);
}

export function toDateOnly(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === "string") return value.slice(0, 10);
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

let shopCache: { userId: string; shopId: string } | null = null;

// Reset the tenant cache when the session changes.
supabase.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT" || event === "SIGNED_IN" || event === "USER_UPDATED") {
    shopCache = null;
  }
});

export function clearShopCache(): void {
  shopCache = null;
}

/**
 * Resolves the shop owned by the signed-in user. Every tenant table defaults
 * shop_id in Postgres, but filters still need the id for reads and Realtime.
 */
export async function getCurrentShopId(): Promise<string> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) throw dbError(userError, "Could not read the current session");
  if (!user) throw new Error("You must be signed in to access shop data.");

  if (shopCache?.userId === user.id) return shopCache.shopId;

  const { data, error } = await supabase
    .from("shops")
    .select("id")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw dbError(error, "Could not load the current shop");
  if (!data?.id) throw new Error("No shop is linked to this account yet.");

  shopCache = { userId: user.id, shopId: data.id };
  return data.id;
}

type OrderRule = { column: string; ascending?: boolean };

interface CrudOptions<T> {
  table: string;
  label: string;
  map: (row: DbRow) => T;
  toDb: (input: Partial<T>) => DbRow;
  orders?: OrderRule[];
}

function applyOrders<T>(query: any, orders: OrderRule[] | undefined) {
  let next = query;
  for (const rule of orders ?? []) {
    next = next.order(rule.column, { ascending: rule.ascending ?? true });
  }
  return next;
}

/**
 * Shared tenant-scoped CRUD + Realtime subscription for the simple entities.
 * Inserts get shop_id explicitly and updates/deletes are filtered by shop_id
 * in addition to RLS, so a guessed id can never cross tenants.
 */
export function createShopCrudService<T extends { id?: string }>(options: CrudOptions<T>) {
  async function rows(extra?: (query: any) => any): Promise<T[]> {
    const shopId = await getCurrentShopId();
    let query = supabase.from(options.table).select("*").eq("shop_id", shopId);
    if (extra) query = extra(query);
    const { data, error } = await applyOrders(query, options.orders);
    if (error) throw dbError(error, `Could not load ${options.label}`);
    return (data ?? []).map((row: DbRow) => options.map(row));
  }

  async function list(): Promise<T[]> {
    return rows();
  }

  async function listWhere(column: string, value: string | number | boolean): Promise<T[]> {
    return rows((query) => query.eq(column, value));
  }

  async function get(id: string): Promise<T | null> {
    const shopId = await getCurrentShopId();
    const { data, error } = await supabase
      .from(options.table)
      .select("*")
      .eq("shop_id", shopId)
      .eq("id", id)
      .maybeSingle();
    if (error) throw dbError(error, `Could not load ${options.label}`);
    return data ? options.map(data) : null;
  }

  async function add(input: Partial<T>): Promise<T> {
    const shopId = await getCurrentShopId();
    const payload = { ...options.toDb(input), shop_id: shopId };
    const { data, error } = await supabase.from(options.table).insert(payload).select("*").single();
    if (error) throw dbError(error, `Could not create ${options.label}`);
    return options.map(data);
  }

  async function update(id: string, input: Partial<T>): Promise<T> {
    const shopId = await getCurrentShopId();
    const payload = options.toDb(input);
    if (Object.keys(payload).length === 0) {
      const current = await get(id);
      if (!current) throw new Error(`Could not find this ${options.label}.`);
      return current;
    }
    const { data, error } = await supabase
      .from(options.table)
      .update(payload)
      .eq("shop_id", shopId)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw dbError(error, `Could not update ${options.label}`);
    if (!data) throw new Error(`Could not find this ${options.label}.`);
    return options.map(data);
  }

  async function remove(id: string): Promise<void> {
    const shopId = await getCurrentShopId();
    const { error } = await supabase
      .from(options.table)
      .delete()
      .eq("shop_id", shopId)
      .eq("id", id);
    if (error) throw dbError(error, `Could not delete ${options.label}`);
  }

  /**
   * Returns a synchronous unsubscribe function so existing React effects can
   * use it directly. Data is fetched first, then Realtime refetches on change.
   */
  function subscribe(callback: RealtimeCallback<T>): () => void {
    let closed = false;
    let channel: RealtimeChannel | null = null;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    let initialFetched = false;
    let caughtUp = false;

    const refresh = async () => {
      try {
        const shopId = await getCurrentShopId();
        if (closed) return;

        const { data, error } = await applyOrders(
          supabase.from(options.table).select("*").eq("shop_id", shopId),
          options.orders
        );

        if (closed) return;
        if (error) {
          callback([], dbError(error, `Could not load ${options.label}`));
          return;
        }

        callback((data ?? []).map((row: DbRow) => options.map(row)));
      } catch (error: any) {
        if (!closed) callback([], error instanceof Error ? error : new Error(String(error)));
      }
    };

    // Subscribe first, then fetch. Once the channel is live, refetch once to
    // catch rows inserted between the first query and the subscription.
    const connect = async () => {
      try {
        const shopId = await getCurrentShopId();
        if (closed) return;

        const topic = `${options.table}:${shopId}:${Math.random().toString(36).slice(2)}`;
        channel = supabase
          .channel(topic)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: options.table,
              filter: `shop_id=eq.${shopId}`,
            },
            () => {
              if (refreshTimer) clearTimeout(refreshTimer);
              refreshTimer = setTimeout(() => {
                void refresh();
              }, 120);
            }
          )
          .subscribe((status) => {
            if (closed) return;
            if (status === "SUBSCRIBED" && !caughtUp) {
              caughtUp = true;
              void refresh();
            }
            if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT") && !initialFetched) {
              // Realtime is unavailable, but reads can still work.
              initialFetched = true;
              void refresh();
            }
          });

        initialFetched = true;
        await refresh();
      } catch (error: any) {
        if (!closed) callback([], error instanceof Error ? error : new Error(String(error)));
      }
    };

    void connect();

    return () => {
      closed = true;
      if (refreshTimer) clearTimeout(refreshTimer);
      if (channel) {
        void supabase.removeChannel(channel);
        channel = null;
      }
    };
  }

  return { list, listWhere, get, add, update, remove, subscribe };
}

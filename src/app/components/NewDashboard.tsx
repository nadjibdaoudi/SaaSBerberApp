import { useCallback, useEffect, useMemo, useState } from "react";
import { StatsCard } from "./ui/stats-card";
import { ActivityFeed } from "./ActivityFeed";
import { NotificationPanel } from "./NotificationPanel";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  DollarSign,
  ShoppingCart,
  Users,
  TrendingUp,
  Calendar,
  Package,
  RefreshCw,
  Loader2,
} from "lucide-react";
import { clientsService, type Client } from "../../services/supabase/clients.service";
import {
  appointmentsService,
  type Appointment,
} from "../../services/supabase/appointments.service";
import { productsService, type Product } from "../../services/supabase/products.service";
import { salesService, type Sale } from "../../services/supabase/sales.service";
import { useShopContext } from "../../contexts/ShopContext";
import { useSubscription } from "../../hooks/useSubscription";

type Activity = {
  id: string;
  type: "order" | "appointment" | "payment" | "user" | "product";
  title: string;
  description: string;
  time: string;
  user?: string;
  status?: "success" | "pending" | "warning" | "error";
};

type Notification = {
  id: string;
  type: "info" | "success" | "warning" | "error";
  title: string;
  message: string;
  time: string;
  read: boolean;
};

function startOfMonth(date: Date, offset = 0): Date {
  return new Date(date.getFullYear(), date.getMonth() + offset, 1);
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function percentChange(current: number, previous: number): string | undefined {
  if (previous <= 0) return current > 0 ? "new" : undefined;
  const change = ((current - previous) / previous) * 100;
  return `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`;
}

function timeAgo(date: Date): string {
  const minutes = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}

export function NewDashboard() {
  const { shop } = useShopContext();
  const subscription = useSubscription();

  const [clients, setClients] = useState<Client[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [readNotifications, setReadNotifications] = useState<Set<string>>(new Set());

  const currency = shop?.currency || "DZD";
  const formatMoney = (value: number) =>
    new Intl.NumberFormat("en-DZ", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(value);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const now = new Date();
      const from = startOfMonth(now, -5);

      const [clientRows, appointmentRows, productRows, saleRows] = await Promise.all([
        clientsService.getClients(),
        appointmentsService.getAppointments(),
        productsService.getProducts(),
        salesService.getSales({ from }),
      ]);

      setClients(clientRows);
      setAppointments(appointmentRows);
      setProducts(productRows);
      setSales(saleRows);
    } catch (err: any) {
      console.error("Dashboard load failed:", err);
      setError(err.message || "Could not load the dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    const now = new Date();
    const currentStart = startOfMonth(now);
    const previousStart = startOfMonth(now, -1);
    const nextStart = startOfMonth(now, 1);

    const inRange = (date: Date, from: Date, to: Date) => date >= from && date < to;

    const currentSales = sales.filter((sale) => inRange(sale.createdAt, currentStart, nextStart));
    const previousSales = sales.filter((sale) => inRange(sale.createdAt, previousStart, currentStart));

    const currentRevenue = currentSales.reduce((sum, sale) => sum + sale.total, 0);
    const previousRevenue = previousSales.reduce((sum, sale) => sum + sale.total, 0);

    const activeClients = clients.filter((client) => client.status !== "inactive").length;
    const joinedThisMonth = clients.filter((client) =>
      inRange(client.joinDate, currentStart, nextStart)
    ).length;

    const currentAppointments = appointments.filter(
      (appointment) =>
        appointment.status !== "cancelled" &&
        inRange(appointment.date, currentStart, nextStart)
    );
    const previousAppointments = appointments.filter(
      (appointment) =>
        appointment.status !== "cancelled" &&
        inRange(appointment.date, previousStart, currentStart)
    );

    return [
      {
        title: "Revenue This Month",
        value: formatMoney(currentRevenue),
        change: percentChange(currentRevenue, previousRevenue),
        changeType:
          currentRevenue >= previousRevenue ? ("positive" as const) : ("negative" as const),
        icon: DollarSign,
        description: "vs last month",
      },
      {
        title: "Sales This Month",
        value: currentSales.length.toString(),
        change: percentChange(currentSales.length, previousSales.length),
        changeType:
          currentSales.length >= previousSales.length
            ? ("positive" as const)
            : ("negative" as const),
        icon: ShoppingCart,
        description: "vs last month",
      },
      {
        title: "Active Clients",
        value: activeClients.toString(),
        change: joinedThisMonth > 0 ? `+${joinedThisMonth}` : undefined,
        changeType: "positive" as const,
        icon: Users,
        description: "joined this month",
      },
      {
        title: "Appointments",
        value: currentAppointments.length.toString(),
        change: percentChange(currentAppointments.length, previousAppointments.length),
        changeType:
          currentAppointments.length >= previousAppointments.length
            ? ("positive" as const)
            : ("negative" as const),
        icon: Calendar,
        description: "this month",
      },
    ];
  }, [appointments, clients, sales, currency]);

  const revenueData = useMemo(() => {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, index) => startOfMonth(now, index - 5));

    return months.map((monthStart) => {
      const key = monthKey(monthStart);
      const monthSales = sales.filter((sale) => monthKey(sale.createdAt) === key);
      return {
        month: monthStart.toLocaleDateString("en-US", { month: "short" }),
        revenue: Math.round(monthSales.reduce((sum, sale) => sum + sale.total, 0)),
        orders: monthSales.length,
      };
    });
  }, [sales]);

  const topProducts = useMemo(() => {
    const byName = new Map<string, { name: string; sales: number; revenue: number }>();

    for (const sale of sales) {
      for (const item of sale.items) {
        if (!item.productId) continue;
        const entry = byName.get(item.name) || { name: item.name, sales: 0, revenue: 0 };
        entry.sales += item.quantity;
        entry.revenue += item.lineTotal;
        byName.set(item.name, entry);
      }
    }

    return Array.from(byName.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [sales]);

  const activities = useMemo<Activity[]>(() => {
    const clientById = new Map(clients.map((client) => [client.id, client]));
    const items: Array<Activity & { timestamp: Date }> = [];

    for (const sale of sales.slice(0, 8)) {
      items.push({
        id: `sale-${sale.id}`,
        type: "payment",
        title: `Sale ${sale.id.slice(0, 8).toUpperCase()}`,
        description: `${formatMoney(sale.total)} · ${sale.items.length} item${
          sale.items.length === 1 ? "" : "s"
        }`,
        time: timeAgo(sale.createdAt),
        user: sale.clientId ? clientById.get(sale.clientId)?.name : undefined,
        status: "success",
        timestamp: sale.createdAt,
      });
    }

    for (const client of [...clients]
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))
      .slice(0, 8)) {
      const timestamp = client.createdAt || client.joinDate;
      items.push({
        id: `client-${client.id}`,
        type: "user",
        title: "New client registered",
        description: `${client.name} joined the shop`,
        time: timeAgo(timestamp),
        user: client.name,
        status: "success",
        timestamp,
      });
    }

    for (const appointment of [...appointments]
      .sort(
        (a, b) =>
          (b.createdAt?.getTime() ?? b.date.getTime()) -
          (a.createdAt?.getTime() ?? a.date.getTime())
      )
      .slice(0, 8)) {
      const timestamp = appointment.createdAt || appointment.date;
      items.push({
        id: `appointment-${appointment.id}`,
        type: "appointment",
        title: "Appointment scheduled",
        description: `${clientById.get(appointment.clientId)?.name || "Client"} · ${
          appointment.date.toLocaleDateString()
        } at ${appointment.time}`,
        time: timeAgo(timestamp),
        status:
          appointment.status === "cancelled"
            ? "error"
            : appointment.status === "completed"
              ? "success"
              : "pending",
        timestamp,
      });
    }

    return items
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, 8)
      .map(({ timestamp, ...activity }) => activity);
  }, [appointments, clients, sales, currency]);

  const notifications = useMemo<Notification[]>(() => {
    const items: Notification[] = [];
    const lowStock = products.filter((product) => product.stock > 0 && product.stock < 10);
    const outOfStock = products.filter((product) => product.stock === 0);

    if (outOfStock.length > 0) {
      items.push({
        id: "out-of-stock",
        type: "error",
        title: "Out of stock",
        message: `${outOfStock.length} product${outOfStock.length === 1 ? " is" : "s are"} unavailable.`,
        time: "now",
        read: false,
      });
    }

    if (lowStock.length > 0) {
      items.push({
        id: "low-stock",
        type: "warning",
        title: "Low stock",
        message: `${lowStock.length} product${lowStock.length === 1 ? " is" : "s are"} below 10 units.`,
        time: "now",
        read: false,
      });
    }

    if (subscription.is_expired) {
      items.push({
        id: "subscription-expired",
        type: "error",
        title: "Subscription expired",
        message: "Choose a plan to keep using all features.",
        time: "now",
        read: false,
      });
    } else if (subscription.is_active && subscription.days_remaining <= 7) {
      items.push({
        id: "subscription-ending",
        type: "info",
        title: "Subscription ending soon",
        message: `${subscription.days_remaining} day${
          subscription.days_remaining === 1 ? "" : "s"
        } left on your plan.`,
        time: "now",
        read: false,
      });
    }

    const today = new Date();
    const todaysAppointments = appointments.filter(
      (appointment) =>
        appointment.status !== "cancelled" &&
        appointment.date.toDateString() === today.toDateString()
    );
    if (todaysAppointments.length > 0) {
      items.push({
        id: "today-appointments",
        type: "success",
        title: "Today's appointments",
        message: `${todaysAppointments.length} appointment${
          todaysAppointments.length === 1 ? "" : "s"
        } scheduled for today.`,
        time: "today",
        read: false,
      });
    }

    return items.map((item) => ({ ...item, read: readNotifications.has(item.id) }));
  }, [appointments, products, readNotifications, subscription]);

  const hasRevenue = revenueData.some((entry) => entry.revenue > 0);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground mt-1">
            Welcome back{shop?.name ? ` to ${shop.name}` : ""}. Here is what is happening today.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          {loading ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4 mr-2" />
          )}
          Refresh
        </Button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat) => (
          <StatsCard key={stat.title} {...stat} description={stat.description} />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-primary" />
              Revenue · last 6 months
            </CardTitle>
          </CardHeader>
          <CardContent>
            {hasRevenue ? (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={revenueData}>
                  <CartesianGrid key="revenue-grid" strokeDasharray="3 3" className="opacity-30" />
                  <XAxis key="revenue-xaxis" dataKey="month" className="text-xs" />
                  <YAxis key="revenue-yaxis" className="text-xs" />
                  <Tooltip
                    key="revenue-tooltip"
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "8px",
                    }}
                    formatter={(value: number) => formatMoney(value)}
                  />
                  <Legend key="revenue-legend" />
                  <Line
                    key="revenue-line"
                    type="monotone"
                    dataKey="revenue"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2}
                    name="Revenue"
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[300px] flex flex-col items-center justify-center text-muted-foreground gap-2">
                <TrendingUp className="w-10 h-10 opacity-20" />
                <p>No sales recorded yet.</p>
                <p className="text-sm">Sales from the Point of Sale will appear here.</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="w-5 h-5 text-primary" />
              Top Products
            </CardTitle>
          </CardHeader>
          <CardContent>
            {topProducts.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={topProducts}>
                  <CartesianGrid key="products-grid" strokeDasharray="3 3" className="opacity-30" />
                  <XAxis
                    key="products-xaxis"
                    dataKey="name"
                    className="text-xs"
                    angle={-45}
                    textAnchor="end"
                    height={80}
                  />
                  <YAxis key="products-yaxis" className="text-xs" />
                  <Tooltip
                    key="products-tooltip"
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "8px",
                    }}
                    formatter={(value: number) => formatMoney(value)}
                  />
                  <Legend key="products-legend" />
                  <Bar
                    key="sales-bar"
                    dataKey="revenue"
                    fill="hsl(var(--primary))"
                    name="Revenue"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[300px] flex flex-col items-center justify-center text-muted-foreground gap-2">
                <Package className="w-10 h-10 opacity-20" />
                <p>No product sales yet.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ActivityFeed activities={activities} maxItems={5} />
        <NotificationPanel
          notifications={notifications}
          onMarkAsRead={(id) => setReadNotifications((prev) => new Set(prev).add(id))}
          onMarkAllAsRead={() =>
            setReadNotifications(new Set(notifications.map((notification) => notification.id)))
          }
        />
      </div>
    </div>
  );
}

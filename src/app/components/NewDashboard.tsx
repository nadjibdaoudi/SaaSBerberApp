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
  Clock,
  AlertTriangle,
  Target,
  BadgeDollarSign,
  UserCheck,
  Trophy,
  Phone,
} from "lucide-react";
import { clientsService, type Client } from "../../services/supabase/clients.service";
import {
  appointmentsService,
  type Appointment,
} from "../../services/supabase/appointments.service";
import { productsService, type Product } from "../../services/supabase/products.service";
import { salesService, type Sale } from "../../services/supabase/sales.service";
import { useShopContext } from "../../contexts/ShopContext";
import { employeesService, type Employee } from "../../services/supabase/employees.service";
import { useSubscription } from "../../hooks/useSubscription";
import { SetupChecklist, SubscriptionStatusCard } from "./SetupChecklist";
import { useI18n } from "../../i18n";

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

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function percentChange(current: number, previous: number): string | undefined {
  if (previous <= 0) return current > 0 ? "new" : undefined;
  const change = ((current - previous) / previous) * 100;
  return `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`;
}

function timeAgo(date: Date, t: (key: string, vars?: Record<string, string | number>) => string): string {
  const minutes = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return t("just now");
  if (minutes < 60) return t("{minutes} min ago", { minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? t("{hours} hour ago", { hours }) : t("{hours} hours ago", { hours });
  const days = Math.floor(hours / 24);
  return days === 1 ? t("{days} day ago", { days }) : t("{days} days ago", { days });
}

interface NewDashboardProps {
  onNavigate?: (page: string) => void;
}

export function NewDashboard({ onNavigate }: NewDashboardProps = {}) {
  const { shop } = useShopContext();
  const subscription = useSubscription();
  const { t } = useI18n();

  const [clients, setClients] = useState<Client[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [readNotifications, setReadNotifications] = useState<Set<string>>(new Set());
  const [logoFailed, setLogoFailed] = useState(false);

  const shopLogoUrl = shop?.logo_url || "";
  useEffect(() => {
    setLogoFailed(false);
  }, [shopLogoUrl]);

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

      const [clientRows, appointmentRows, productRows, saleRows, employeeRows] = await Promise.all([
        clientsService.getClients(),
        appointmentsService.getAppointments(),
        productsService.getProducts(),
        salesService.getSales({ from }),
        employeesService.getEmployees(),
      ]);

      setClients(clientRows);
      setAppointments(appointmentRows);
      setProducts(productRows);
      setSales(saleRows);
      setEmployees(employeeRows);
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

  // Keep bookings/clients live so website bookings appear without a reload.
  useEffect(() => {
    const unsubscribeAppointments = appointmentsService.subscribeToAppointments((rows, err) => {
      if (!err) setAppointments(rows);
    });
    const unsubscribeClients = clientsService.subscribeToClients((rows, err) => {
      if (!err) setClients(rows);
    });
    return () => {
      unsubscribeAppointments();
      unsubscribeClients();
    };
  }, []);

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
        title: t("Revenue This Month"),
        value: formatMoney(currentRevenue),
        change: percentChange(currentRevenue, previousRevenue),
        changeType:
          currentRevenue >= previousRevenue ? ("positive" as const) : ("negative" as const),
        icon: DollarSign,
        description: t("vs last month"),
      },
      {
        title: t("Sales This Month"),
        value: currentSales.length.toString(),
        change: percentChange(currentSales.length, previousSales.length),
        changeType:
          currentSales.length >= previousSales.length
            ? ("positive" as const)
            : ("negative" as const),
        icon: ShoppingCart,
        description: t("vs last month"),
      },
      {
        title: t("Active Clients"),
        value: activeClients.toString(),
        change: joinedThisMonth > 0 ? `+${joinedThisMonth}` : undefined,
        changeType: "positive" as const,
        icon: Users,
        description: t("joined this month"),
      },
      {
        title: t("Appointments"),
        value: currentAppointments.length.toString(),
        change: percentChange(currentAppointments.length, previousAppointments.length),
        changeType:
          currentAppointments.length >= previousAppointments.length
            ? ("positive" as const)
            : ("negative" as const),
        icon: Calendar,
        description: t("this month"),
      },
    ];
  }, [appointments, clients, sales, currency, t]);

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


  const today = new Date();
  const todayStart = startOfDay(today);
  const todayEnd = endOfDay(today);
  const monthStart = startOfMonth(today, 0);

  const todaySales = useMemo(
    () => sales.filter((s) => s.createdAt >= todayStart && s.createdAt <= todayEnd),
    [sales, todayStart.getTime(), todayEnd.getTime()]
  );
  const todayPaidSales = useMemo(() => todaySales.filter((s) => s.paymentStatus === "paid"), [todaySales]);
  const todayRevenue = todayPaidSales.reduce((sum, s) => sum + s.total, 0);
  const todayAppointments = appointments.filter(
    (a) => a.date.toDateString() === today.toDateString() && a.status !== "cancelled"
  );
  const todayCompleted = appointments.filter(
    (a) => a.date.toDateString() === today.toDateString() && a.status === "completed"
  ).length;

  const bestBarber = useMemo(() => {
    const byEmp = new Map<string, { name: string; revenue: number; bookings: number }>();
    for (const emp of employees) byEmp.set(emp.id!, { name: emp.name, revenue: 0, bookings: 0 });
    for (const sale of sales) {
      if (sale.createdAt < monthStart) continue;
      for (const item of sale.items) {
        if (!item.employeeId) continue;
        const row = byEmp.get(item.employeeId);
        if (row) row.revenue += item.lineTotal;
      }
    }
    for (const appt of appointments) {
      if (appt.date < monthStart || appt.status === "cancelled" || !appt.employeeId) continue;
      const row = byEmp.get(appt.employeeId);
      if (row) row.bookings += 1;
    }
    const list = Array.from(byEmp.values()).filter((r) => r.revenue > 0 || r.bookings > 0);
    list.sort((a, b) => b.revenue - a.revenue || b.bookings - a.bookings);
    return list[0] || null;
  }, [employees, sales, appointments, monthStart.getTime()]);

  const peakHours = useMemo(() => {
    const counts = new Map<string, number>();
    for (const appt of appointments) {
      if (appt.status === "cancelled") continue;
      const hour = (appt.time || "00:00").slice(0, 2);
      const label = `${hour}:00`;
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([hour, count]) => ({ hour, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [appointments]);

  const retention = useMemo(() => {
    const withVisits = clients.filter((c) => (c.appointmentsCount || 0) >= 1);
    const returning = clients.filter((c) => (c.appointmentsCount || 0) >= 2);
    const rate = withVisits.length > 0 ? (returning.length / withVisits.length) * 100 : 0;
    return { rate, returning: returning.length, total: withVisits.length };
  }, [clients]);

  const unpaidSales = useMemo(() => sales.filter((s) => s.paymentStatus === "unpaid" || s.paymentStatus === "partial"), [sales]);
  const unpaidTotal = unpaidSales.reduce((sum, s) => sum + s.total, 0);

  const upcomingAppointments = useMemo(() => {
    const now = new Date();
    return appointments
      .filter((a) => {
        if (a.status === "cancelled" || a.status === "completed") return false;
        const dt = new Date(a.date);
        const [hh, mm] = (a.time || "00:00").split(":").map(Number);
        dt.setHours(hh || 0, mm || 0, 0, 0);
        return dt >= new Date(now.getTime() - 5 * 60 * 1000);
      })
      .sort((a, b) => {
        const da = new Date(a.date); const [ha,ma]=(a.time||"00:00").split(":").map(Number); da.setHours(ha||0,ma||0,0,0);
        const db = new Date(b.date); const [hb,mb]=(b.time||"00:00").split(":").map(Number); db.setHours(hb||0,mb||0,0,0);
        return da.getTime() - db.getTime();
      })
      .slice(0, 6);
  }, [appointments]);

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock <= 10).sort((a, b) => a.stock - b.stock).slice(0, 6),
    [products]
  );

  const monthlyGoal = Number(shop?.monthly_revenue_goal || 0);
  const monthRevenue = useMemo(
    () => sales.filter((s) => s.createdAt >= monthStart && s.paymentStatus === "paid").reduce((sum, s) => sum + s.total, 0),
    [sales, monthStart.getTime()]
  );
  const goalPercent = monthlyGoal > 0 ? Math.min((monthRevenue / monthlyGoal) * 100, 999) : 0;
  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const activities = useMemo<Activity[]>(() => {
    const clientById = new Map(clients.map((client) => [client.id, client]));
    const items: Array<Activity & { timestamp: Date }> = [];

    for (const sale of sales.slice(0, 8)) {
      items.push({
        id: `sale-${sale.id}`,
        type: "payment",
        title: t("Sale {id}", { id: sale.id.slice(0, 8).toUpperCase() }),
        description: `${formatMoney(sale.total)} · ${
          sale.items.length === 1
            ? t("{count} item", { count: sale.items.length })
            : t("{count} items", { count: sale.items.length })
        }`,
        time: timeAgo(sale.createdAt, t),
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
        title: t("New client registered"),
        description: t("{name} joined the shop", { name: client.name }),
        time: timeAgo(timestamp, t),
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
        title: t("Appointment scheduled"),
        description: `${appointment.customerName || clientById.get(appointment.clientId)?.name || t("Client")} · ${t(
          "{date} at {time}",
          { date: appointment.date.toLocaleDateString(), time: appointment.time }
        )}`,
        time: timeAgo(timestamp, t),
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
  }, [appointments, clients, sales, currency, t]);

  const notifications = useMemo<Notification[]>(() => {
    const items: Notification[] = [];
    const lowStock = products.filter((product) => product.stock > 0 && product.stock < 10);
    const outOfStock = products.filter((product) => product.stock === 0);

    if (outOfStock.length > 0) {
      items.push({
        id: "out-of-stock",
        type: "error",
        title: t("Out of stock"),
        message:
          outOfStock.length === 1
            ? t("{count} product is unavailable.", { count: outOfStock.length })
            : t("{count} products are unavailable.", { count: outOfStock.length }),
        time: t("now"),
        read: false,
      });
    }

    if (lowStock.length > 0) {
      items.push({
        id: "low-stock",
        type: "warning",
        title: t("Low stock"),
        message:
          lowStock.length === 1
            ? t("{count} product is below 10 units.", { count: lowStock.length })
            : t("{count} products are below 10 units.", { count: lowStock.length }),
        time: t("now"),
        read: false,
      });
    }

    if (subscription.is_expired) {
      items.push({
        id: "subscription-expired",
        type: "error",
        title: t("Subscription expired"),
        message: t("Choose a plan to keep using all features."),
        time: t("now"),
        read: false,
      });
    } else if (subscription.is_active && subscription.days_remaining <= 7) {
      items.push({
        id: "subscription-ending",
        type: "info",
        title: t("Subscription ending soon"),
        message:
          subscription.days_remaining === 1
            ? t("{count} day left on your plan.", { count: subscription.days_remaining })
            : t("{count} days left on your plan.", { count: subscription.days_remaining }),
        time: t("now"),
        read: false,
      });
    }

    const todaysAppointments = appointments.filter(
      (appointment) =>
        appointment.status !== "cancelled" &&
        appointment.date.toDateString() === today.toDateString()
    );
    if (todaysAppointments.length > 0) {
      items.push({
        id: "today-appointments",
        type: "success",
        title: t("Today's appointments"),
        message:
          todaysAppointments.length === 1
            ? t("{count} appointment scheduled for today.", { count: todaysAppointments.length })
            : t("{count} appointments scheduled for today.", { count: todaysAppointments.length }),
        time: t("today"),
        read: false,
      });
    }

    return items.map((item) => ({ ...item, read: readNotifications.has(item.id) }));
  }, [appointments, products, readNotifications, subscription, t]);

  const hasRevenue = revenueData.some((entry) => entry.revenue > 0);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          {shopLogoUrl && !logoFailed ? (
            <img
              src={shopLogoUrl}
              alt={shop?.name || t("Shop Logo")}
              className="mt-0.5 h-12 w-12 flex-shrink-0 rounded-xl border border-border object-cover shadow-sm"
              onError={() => setLogoFailed(true)}
            />
          ) : null}
          <div>
            <h1 className="text-3xl font-bold text-foreground">{t("Dashboard")}</h1>
            <p className="text-muted-foreground mt-1">
              {shop?.name
                ? t("Welcome back to {shop}. Here is what is happening today.", { shop: shop.name })
                : t("Welcome back. Here is what is happening today.")}
            </p>
          </div>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          {loading ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4 mr-2" />
          )}
          {t("Refresh")}
        </Button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600">
          {t(error)}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SetupChecklist onNavigate={onNavigate} />
        <SubscriptionStatusCard onNavigate={onNavigate} />
      </div>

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
              {t("Revenue · last 6 months")}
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
                    name={t("Revenue")}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[300px] flex flex-col items-center justify-center text-muted-foreground gap-2">
                <TrendingUp className="w-10 h-10 opacity-20" />
                <p>{t("No sales recorded yet.")}</p>
                <p className="text-sm">{t("Sales from the Point of Sale will appear here.")}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="w-5 h-5 text-primary" />
              {t("Top Products")}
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
                    name={t("Revenue")}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[300px] flex flex-col items-center justify-center text-muted-foreground gap-2">
                <Package className="w-10 h-10 opacity-20" />
                <p>{t("No product sales yet.")}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>


      {/* Professional dashboard insights */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-sm text-muted-foreground">{t("Today's Performance")}</p>
                <p className="text-2xl font-bold mt-1">{formatMoney(todayRevenue)}</p>
              </div>
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center"><BadgeDollarSign className="w-6 h-6 text-primary" /></div>
            </div>
            <div className="space-y-1 text-xs text-muted-foreground">
              <div className="flex justify-between"><span>{t("Paid sales")}</span><span className="font-medium text-foreground">{todayPaidSales.length}</span></div>
              <div className="flex justify-between"><span>{t("Appointments today")}</span><span className="font-medium text-foreground">{todayAppointments.length}</span></div>
              <div className="flex justify-between"><span>{t("Completed")}</span><span className="font-medium text-foreground">{todayCompleted}</span></div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-sm text-muted-foreground">{t("Best Barber (this month)")}</p>
                <p className="text-xl font-bold mt-1 truncate">{bestBarber?.name || "—"}</p>
              </div>
              <div className="w-12 h-12 rounded-full bg-yellow-500/10 flex items-center justify-center"><Trophy className="w-6 h-6 text-yellow-500" /></div>
            </div>
            {bestBarber ? (
              <div className="space-y-1 text-xs text-muted-foreground">
                <div className="flex justify-between"><span>{t("Revenue")}</span><span className="font-medium text-foreground">{formatMoney(bestBarber.revenue)}</span></div>
                <div className="flex justify-between"><span>{t("Bookings")}</span><span className="font-medium text-foreground">{bestBarber.bookings}</span></div>
              </div>
            ) : <p className="text-xs text-muted-foreground">{t("No barber sales/bookings yet.")}</p>}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-sm text-muted-foreground">{t("Customer Retention")}</p>
                <p className="text-2xl font-bold mt-1">{retention.rate.toFixed(0)}%</p>
              </div>
              <div className="w-12 h-12 rounded-full bg-green-500/10 flex items-center justify-center"><UserCheck className="w-6 h-6 text-green-500" /></div>
            </div>
            <p className="text-xs text-muted-foreground">{t("Returning clients:")} <span className="font-medium text-foreground">{retention.returning}</span> / {t("{total} visited clients", { total: retention.total })}</p>
            <div className="mt-3 h-2 rounded-full bg-muted overflow-hidden"><div className="h-full bg-green-500 rounded-full" style={{ width: `${Math.min(retention.rate,100)}%` }} /></div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-sm text-muted-foreground">{t("Unpaid Transactions")}</p>
                <p className="text-2xl font-bold mt-1">{formatMoney(unpaidTotal)}</p>
              </div>
              <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center"><AlertTriangle className="w-6 h-6 text-red-500" /></div>
            </div>
            <p className="text-xs text-muted-foreground">{t("Uncollected sales:")} <span className="font-medium text-foreground">{unpaidSales.length}</span></p>
            <p className="text-xs text-muted-foreground mt-1">{t("Mark sales as Paid/Unpaid in POS.")}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Target className="w-5 h-5 text-primary" />{t("Monthly Goal")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between gap-4 mb-3">
              <div>
                <p className="text-3xl font-bold">{formatMoney(monthRevenue)}</p>
                <p className="text-sm text-muted-foreground">
                  {monthlyGoal > 0
                    ? t("of {goal} this month", { goal: formatMoney(monthlyGoal) })
                    : t("no goal set this month")}
                </p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-primary">{monthlyGoal > 0 ? `${goalPercent.toFixed(0)}%` : "—"}</p>
                <p className="text-xs text-muted-foreground">{t("achieved")}</p>
              </div>
            </div>
            <div className="h-3 rounded-full bg-muted overflow-hidden">
              <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${monthlyGoal > 0 ? Math.min(goalPercent,100) : 0}%` }} />
            </div>
            {monthlyGoal <= 0 && <p className="text-xs text-muted-foreground mt-3">{t("Set a monthly revenue goal in Settings to track progress.")}</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Clock className="w-5 h-5 text-primary" />{t("Peak Hours")}</CardTitle>
          </CardHeader>
          <CardContent>
            {peakHours.length > 0 ? (
              <div className="space-y-3">
                {peakHours.map((p) => {
                  const max = peakHours[0].count || 1;
                  return (
                    <div key={p.hour} className="flex items-center gap-3">
                      <div className="w-14 text-sm font-medium">{p.hour}</div>
                      <div className="flex-1 h-2.5 rounded-full bg-muted overflow-hidden"><div className="h-full bg-primary/80 rounded-full" style={{ width: `${(p.count / max) * 100}%` }} /></div>
                      <div className="w-16 text-xs text-muted-foreground text-right">
                        {p.count === 1
                          ? t("{count} appt", { count: p.count })
                          : t("{count} appts", { count: p.count })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center text-muted-foreground text-sm">{t("No appointment data yet.")}</div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Calendar className="w-5 h-5 text-primary" />{t("Upcoming Appointments")}</CardTitle>
          </CardHeader>
          <CardContent>
            {upcomingAppointments.length > 0 ? (
              <div className="space-y-3">
                {upcomingAppointments.map((appt) => {
                  const client = clients.find((c) => c.id === appt.clientId);
                  const displayName = appt.customerName || client?.name || t("Client");
                  const displayPhone = appt.customerPhone || client?.phone || "";
                  return (
                    <div key={appt.id} className="flex items-center justify-between gap-3 p-3 rounded-lg bg-muted/30 border">
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">{displayName}</p>
                        {displayPhone ? (
                          <a
                            href={`tel:${displayPhone.replace(/[^+\d]/g, "")}`}
                            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                          >
                            <Phone className="w-3 h-3" />
                            <span dir="ltr">{displayPhone}</span>
                          </a>
                        ) : null}
                        <p className="text-xs text-muted-foreground">{t("{date} at {time}", { date: appt.date.toLocaleDateString(), time: appt.time })}</p>
                        {appt.notes?.includes("Online booking") ? (
                          <span className="inline-block mt-1 text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                            {t("Website booking")}
                          </span>
                        ) : null}
                      </div>
                      <span className={`text-xs px-2 py-1 rounded-full capitalize ${appt.status === 'confirmed' ? 'bg-green-500/10 text-green-600' : 'bg-yellow-500/10 text-yellow-600'}`}>{t(appt.status)}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center text-muted-foreground text-sm">{t("No upcoming appointments.")}</div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><AlertTriangle className="w-5 h-5 text-orange-500" />{t("Low Stock Alert")}</CardTitle>
          </CardHeader>
          <CardContent>
            {lowStockProducts.length > 0 ? (
              <div className="space-y-3">
                {lowStockProducts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 p-3 rounded-lg bg-muted/30 border">
                    <div className="min-w-0">
                      <p className="font-medium text-sm truncate">{p.name}</p>
                      <p className="text-xs text-muted-foreground">{p.category || t("Product")}</p>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full font-medium ${p.stock === 0 ? 'bg-red-500/10 text-red-600' : 'bg-orange-500/10 text-orange-600'}`}>
                      {p.stock === 0 ? t("Out of stock") : t("{count} left", { count: p.stock })}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-muted-foreground text-sm">{t("Stock levels look good.")}</div>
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

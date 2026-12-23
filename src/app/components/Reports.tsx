import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Label } from "./ui/label";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { Download, TrendingUp, DollarSign, Users, Calendar, FileText, Loader2 } from "lucide-react";
import { salesService, type Sale } from "../../services/supabase/sales.service";
import {
  appointmentsService,
  type Appointment,
} from "../../services/supabase/appointments.service";
import { employeesService, type Employee } from "../../services/supabase/employees.service";
import { servicesService, type Service } from "../../services/supabase/services.service";
import { productsService, type Product } from "../../services/supabase/products.service";
import { clientsService, type Client } from "../../services/supabase/clients.service";
import { useShopContext } from "../../contexts/ShopContext";
import { useI18n } from "../../i18n";

type RangeKey = "last-7-days" | "last-30-days" | "last-90-days" | "this-year" | "last-year";
type ReportType = "sales" | "services" | "employees" | "clients";

const COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
  "hsl(var(--chart-4))",
  "hsl(var(--chart-5))",
];

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function endOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(23, 59, 59, 999);
  return copy;
}

function getRange(range: RangeKey): { from: Date; to: Date } {
  const now = new Date();
  const to = endOfDay(now);

  switch (range) {
    case "last-7-days": {
      const from = startOfDay(new Date(now));
      from.setDate(from.getDate() - 6);
      return { from, to };
    }
    case "last-30-days": {
      const from = startOfDay(new Date(now));
      from.setDate(from.getDate() - 29);
      return { from, to };
    }
    case "last-90-days": {
      const from = startOfDay(new Date(now));
      from.setDate(from.getDate() - 89);
      return { from, to };
    }
    case "this-year":
      return { from: new Date(now.getFullYear(), 0, 1), to };
    case "last-year":
      return {
        from: new Date(now.getFullYear() - 1, 0, 1),
        to: endOfDay(new Date(now.getFullYear() - 1, 11, 31)),
      };
  }
}

function buildTrend(sales: Sale[], range: RangeKey, from: Date, to: Date) {
  if (range === "last-7-days") {
    const days = Array.from({ length: 7 }, (_, index) => {
      const day = startOfDay(new Date(from));
      day.setDate(from.getDate() + index);
      return day;
    });

    return days.map((day) => {
      const daySales = sales.filter(
        (sale) => startOfDay(sale.createdAt).getTime() === day.getTime()
      );
      return {
        label: day.toLocaleDateString("en-US", { weekday: "short" }),
        revenue: daySales.reduce((sum, sale) => sum + sale.total, 0),
        orders: daySales.length,
      };
    });
  }

  if (range === "last-30-days") {
    return Array.from({ length: 5 }, (_, index) => {
      const weekStart = startOfDay(new Date(from));
      weekStart.setDate(from.getDate() + index * 7);
      const weekEnd = endOfDay(new Date(weekStart));
      weekEnd.setDate(weekStart.getDate() + 6);

      const weekSales = sales.filter(
        (sale) => sale.createdAt >= weekStart && sale.createdAt <= weekEnd
      );
      return {
        label: weekStart.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        revenue: weekSales.reduce((sum, sale) => sum + sale.total, 0),
        orders: weekSales.length,
      };
    });
  }

  const months: Date[] = [];
  const cursor = new Date(from.getFullYear(), from.getMonth(), 1);
  const last = new Date(to.getFullYear(), to.getMonth(), 1);

  while (cursor <= last) {
    months.push(new Date(cursor));
    cursor.setMonth(cursor.getMonth() + 1);
  }

  return months.map((monthStart) => {
    const monthEnd = endOfDay(new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0));
    const monthSales = sales.filter(
      (sale) => sale.createdAt >= monthStart && sale.createdAt <= monthEnd
    );
    return {
      label: monthStart.toLocaleDateString("en-US", { month: "short", year: "2-digit" }),
      revenue: monthSales.reduce((sum, sale) => sum + sale.total, 0),
      orders: monthSales.length,
    };
  });
}

export function Reports() {
  const { shop } = useShopContext();
  const { t } = useI18n();
  const [dateRange, setDateRange] = useState<RangeKey>("last-30-days");
  const [reportType, setReportType] = useState<ReportType>("sales");
  const [sales, setSales] = useState<Sale[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const currency = shop?.currency || "DZD";
  const formatMoney = (value: number) =>
    new Intl.NumberFormat("en-DZ", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(value);

  const load = useCallback(
    async (range: RangeKey) => {
      try {
        setLoading(true);
        setError(null);
        const { from, to } = getRange(range);

        const [saleRows, appointmentRows, employeeRows, serviceRows, productRows, clientRows] =
          await Promise.all([
            salesService.getSales({ from, to }),
            appointmentsService.getAppointments(),
            employeesService.getEmployees(),
            servicesService.getServices(),
            productsService.getProducts(),
            clientsService.getClients(),
          ]);

        setSales(saleRows);
        setAppointments(appointmentRows);
        setEmployees(employeeRows);
        setServices(serviceRows);
        setProducts(productRows);
        setClients(clientRows);
      } catch (err: any) {
        console.error("Reports load failed:", err);
        setError(err.message || "Could not load the report.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void load(dateRange);
  }, [dateRange, load]);

  const metrics = useMemo(() => {
    const revenue = sales.reduce((sum, sale) => sum + sale.total, 0);
    const orders = sales.length;
    const servedClients = new Set(
      sales.map((sale) => sale.clientId).filter((id): id is string => !!id)
    ).size;
    const average = orders > 0 ? revenue / orders : 0;

    return { revenue, orders, servedClients, average };
  }, [sales]);

  const trendData = useMemo(() => {
    const { from, to } = getRange(dateRange);
    return buildTrend(sales, dateRange, from, to);
  }, [dateRange, sales]);

  const servicePerformance = useMemo(() => {
    const byService = new Map<string, { service: string; bookings: number; revenue: number }>();

    for (const sale of sales) {
      for (const item of sale.items) {
        if (!item.serviceId) continue;
        const entry = byService.get(item.serviceId) || {
          service: item.name,
          bookings: 0,
          revenue: 0,
        };
        entry.bookings += item.quantity;
        entry.revenue += item.lineTotal;
        byService.set(item.serviceId, entry);
      }
    }

    if (byService.size === 0) {
      const { from, to } = getRange(dateRange);
      const serviceById = new Map(services.map((service) => [service.id, service]));

      for (const appointment of appointments) {
        if (
          appointment.status === "cancelled" ||
          appointment.date < from ||
          appointment.date > to
        ) {
          continue;
        }
        const id = appointment.serviceId || "unknown";
        const entry = byService.get(id) || {
          service: serviceById.get(appointment.serviceId)?.name || t("Unknown Service"),
          bookings: 0,
          revenue: 0,
        };
        entry.bookings += 1;
        entry.revenue += appointment.price;
        byService.set(id, entry);
      }
    }

    return Array.from(byService.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [appointments, dateRange, sales, services, t]);

  const employeePerformance = useMemo(() => {
    const { from, to } = getRange(dateRange);
    const byEmployee = new Map<
      string,
      { name: string; appointments: number; revenue: number; rating: number }
    >();

    for (const appointment of appointments) {
      if (
        appointment.status === "cancelled" ||
        appointment.date < from ||
        appointment.date > to
      ) {
        continue;
      }

      const employee = employees.find((item) => item.id === appointment.employeeId);
      const id = appointment.employeeId || "unassigned";
      const entry = byEmployee.get(id) || {
        name: employee?.name || t("Unassigned"),
        appointments: 0,
        revenue: 0,
        rating: employee?.rating || 0,
      };
      entry.appointments += 1;
      entry.revenue += appointment.price;
      byEmployee.set(id, entry);
    }

    return Array.from(byEmployee.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [appointments, dateRange, employees, t]);

  const revenueByCategory = useMemo(() => {
    const serviceById = new Map(services.map((service) => [service.id, service]));
    const productById = new Map(products.map((product) => [product.id, product]));
    const byCategory = new Map<string, number>();

    for (const sale of sales) {
      for (const item of sale.items) {
        let category = t("Other");
        if (item.serviceId) {
          category = serviceById.get(item.serviceId)?.category || t("Uncategorized");
        } else if (item.productId) {
          category = productById.get(item.productId)?.category || t("Uncategorized");
        }
        byCategory.set(category, (byCategory.get(category) || 0) + item.lineTotal);
      }
    }

    const total = Array.from(byCategory.values()).reduce((sum, value) => sum + value, 0) || 1;
    return Array.from(byCategory.entries())
      .map(([category, value]) => ({
        category,
        value,
        percentage: Math.round((value / total) * 100),
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [products, sales, services, t]);

  const topClients = useMemo(() => {
    const byClient = new Map<string, { name: string; orders: number; revenue: number }>();

    for (const sale of sales) {
      if (!sale.clientId) continue;
      const client = clients.find((item) => item.id === sale.clientId);
      const entry = byClient.get(sale.clientId) || {
        name: client?.name || t("Unknown Client"),
        orders: 0,
        revenue: 0,
      };
      entry.orders += 1;
      entry.revenue += sale.total;
      byClient.set(sale.clientId, entry);
    }

    return Array.from(byClient.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [clients, sales, t]);

  const handleExportCsv = () => {
    if (sales.length === 0) {
      setError("There is nothing to export for this period.");
      return;
    }

    const rows = sales.map((sale) => {
      const client = clients.find((item) => item.id === sale.clientId);
      const items = sale.items
        .map((item) => `${item.quantity}x ${item.name}`)
        .join(" | ")
        .replace(/"/g, '""');

      return [
        sale.createdAt.toISOString(),
        sale.id,
        client?.name || t("Walk-in"),
        sale.paymentMethod,
        sale.subtotal.toFixed(2),
        sale.tax.toFixed(2),
        sale.total.toFixed(2),
        `"${items}"`,
      ].join(",");
    });

    const csv = [
      t("date,receipt,client,payment,subtotal,tax,total,items"),
      ...rows,
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sales-${dateRange}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const trendCard = (
    <Card key="trend">
      <CardHeader>
        <CardTitle>{t("Revenue Trend")}</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={trendData}>
            <CartesianGrid key="rev-grid" strokeDasharray="3 3" className="opacity-30" />
            <XAxis key="rev-xaxis" dataKey="label" className="text-xs" />
            <YAxis key="rev-yaxis" className="text-xs" />
            <Tooltip
              key="rev-tooltip"
              contentStyle={{
                backgroundColor: "hsl(var(--card))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "8px",
              }}
              formatter={(value: number) => formatMoney(value)}
            />
            <Legend key="rev-legend" />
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
      </CardContent>
    </Card>
  );

  const serviceCard = (
    <Card key="services">
      <CardHeader>
        <CardTitle>{t("Top Services")}</CardTitle>
      </CardHeader>
      <CardContent>
        {servicePerformance.length > 0 ? (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={servicePerformance}>
              <CartesianGrid key="svc-grid" strokeDasharray="3 3" className="opacity-30" />
              <XAxis
                key="svc-xaxis"
                dataKey="service"
                className="text-xs"
                angle={-45}
                textAnchor="end"
                height={100}
              />
              <YAxis key="svc-yaxis" className="text-xs" />
              <Tooltip
                key="svc-tooltip"
                contentStyle={{
                  backgroundColor: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "8px",
                }}
              />
              <Legend key="svc-legend" />
              <Bar
                key="bookings-bar"
                dataKey="bookings"
                fill="hsl(var(--primary))"
                name={t("Bookings")}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-[300px] flex items-center justify-center text-muted-foreground">
            {t("No completed services in this period.")}
          </div>
        )}
      </CardContent>
    </Card>
  );

  const categoryCard = (
    <Card key="category">
      <CardHeader>
        <CardTitle>{t("Revenue by Category")}</CardTitle>
      </CardHeader>
      <CardContent>
        {revenueByCategory.length > 0 ? (
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                key="category-pie"
                data={revenueByCategory}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                paddingAngle={2}
                dataKey="value"
                label={(entry) => `${entry.percentage}%`}
              >
                {revenueByCategory.map((entry, index) => (
                  <Cell
                    key={`cell-${entry.category}-${index}`}
                    fill={COLORS[index % COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip
                key="category-tooltip"
                contentStyle={{
                  backgroundColor: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "8px",
                }}
                formatter={(value: number) => formatMoney(value)}
              />
              <Legend key="category-legend" />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-[300px] flex items-center justify-center text-muted-foreground">
            {t("No revenue in this period.")}
          </div>
        )}
      </CardContent>
    </Card>
  );

  const employeeCard = (
    <Card key="employees">
      <CardHeader>
        <CardTitle>{t("Employee Performance")}</CardTitle>
      </CardHeader>
      <CardContent>
        {employeePerformance.length > 0 ? (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={employeePerformance} layout="vertical">
              <CartesianGrid key="emp-grid" strokeDasharray="3 3" className="opacity-30" />
              <XAxis key="emp-xaxis" type="number" className="text-xs" />
              <YAxis
                key="emp-yaxis"
                dataKey="name"
                type="category"
                className="text-xs"
                width={100}
              />
              <Tooltip
                key="emp-tooltip"
                contentStyle={{
                  backgroundColor: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "8px",
                }}
              />
              <Legend key="emp-legend" />
              <Bar
                key="emp-appointments"
                dataKey="appointments"
                fill="hsl(var(--chart-2))"
                name={t("Appointments")}
                radius={[0, 4, 4, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-[300px] flex items-center justify-center text-muted-foreground">
            {t("No employee activity in this period.")}
          </div>
        )}
      </CardContent>
    </Card>
  );

  const clientsCard = (
    <Card key="clients">
      <CardHeader>
        <CardTitle>{t("Top Clients")}</CardTitle>
      </CardHeader>
      <CardContent>
        {topClients.length > 0 ? (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={topClients} layout="vertical">
              <CartesianGrid key="cli-grid" strokeDasharray="3 3" className="opacity-30" />
              <XAxis key="cli-xaxis" type="number" className="text-xs" />
              <YAxis
                key="cli-yaxis"
                dataKey="name"
                type="category"
                className="text-xs"
                width={100}
              />
              <Tooltip
                key="cli-tooltip"
                contentStyle={{
                  backgroundColor: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "8px",
                }}
                formatter={(value: number) => formatMoney(value)}
              />
              <Legend key="cli-legend" />
              <Bar
                key="cli-revenue"
                dataKey="revenue"
                fill="hsl(var(--chart-3))"
                name={t("Revenue")}
                radius={[0, 4, 4, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-[300px] flex items-center justify-center text-muted-foreground">
            {t("No linked clients in this period.")}
          </div>
        )}
      </CardContent>
    </Card>
  );

  const charts =
    reportType === "sales"
      ? [trendCard, categoryCard]
      : reportType === "services"
        ? [serviceCard, categoryCard]
        : reportType === "employees"
          ? [employeeCard, trendCard]
          : [clientsCard, trendCard];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">{t("Reports & Analytics")}</h1>
          <p className="text-muted-foreground mt-1">
            {t("Comprehensive insights into your business performance")}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={handleExportCsv} disabled={loading}>
            <Download className="w-4 h-4 mr-2" />
            {t("Export CSV")}
          </Button>
          <Button onClick={() => window.print()} disabled={loading}>
            <FileText className="w-4 h-4 mr-2" />
            {t("Print / PDF")}
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600">
          {t(error)}
        </div>
      )}

      <Card>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="report-type">{t("Report Type")}</Label>
              <Select value={reportType} onValueChange={(value) => setReportType(value as ReportType)}>
                <SelectTrigger id="report-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sales">{t("Sales Report")}</SelectItem>
                  <SelectItem value="services">{t("Service Performance")}</SelectItem>
                  <SelectItem value="employees">{t("Employee Performance")}</SelectItem>
                  <SelectItem value="clients">{t("Client Analytics")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="date-range">{t("Date Range")}</Label>
              <Select value={dateRange} onValueChange={(value) => setDateRange(value as RangeKey)}>
                <SelectTrigger id="date-range">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="last-7-days">{t("Last 7 Days")}</SelectItem>
                  <SelectItem value="last-30-days">{t("Last 30 Days")}</SelectItem>
                  <SelectItem value="last-90-days">{t("Last 90 Days")}</SelectItem>
                  <SelectItem value="this-year">{t("This Year")}</SelectItem>
                  <SelectItem value="last-year">{t("Last Year")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button variant="outline" className="w-full" onClick={() => void load(dateRange)} disabled={loading}>
                {loading ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <TrendingUp className="w-4 h-4 mr-2" />
                )}
                {t("Refresh")}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">{t("Total Revenue")}</p>
                <p className="text-3xl font-bold mt-2">{formatMoney(metrics.revenue)}</p>
              </div>
              <DollarSign className="w-8 h-8 text-primary opacity-20" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">{t("Total Sales")}</p>
                <p className="text-3xl font-bold mt-2">{metrics.orders}</p>
              </div>
              <Calendar className="w-8 h-8 text-primary opacity-20" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">{t("Clients Served")}</p>
                <p className="text-3xl font-bold mt-2">{metrics.servedClients}</p>
              </div>
              <Users className="w-8 h-8 text-primary opacity-20" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">{t("Avg. Revenue/Sale")}</p>
                <p className="text-3xl font-bold mt-2">{formatMoney(metrics.average)}</p>
              </div>
              <TrendingUp className="w-8 h-8 text-primary opacity-20" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">{charts}</div>
    </div>
  );
}

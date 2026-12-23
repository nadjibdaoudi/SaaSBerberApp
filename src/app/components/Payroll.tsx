import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Label } from "./ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { Download, DollarSign, TrendingUp, Wallet, Calendar } from "lucide-react";
import { employeesService, type Employee } from "../../services/supabase/employees.service";
import { salesService, type Sale } from "../../services/supabase/sales.service";
import { useShopContext } from "../../contexts/ShopContext";
import { useI18n } from "../../i18n";

type Period = "day" | "week" | "month";

function startOfDay(d: Date) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
function endOfDay(d: Date) { const x = new Date(d); x.setHours(23,59,59,999); return x; }

function getRange(period: Period, anchor: Date) {
  const to = endOfDay(anchor);
  const from = startOfDay(anchor);
  if (period === "week") {
    const day = (from.getDay() + 6) % 7; // Monday start
    from.setDate(from.getDate() - day);
  } else if (period === "month") {
    from.setDate(1);
  }
  return { from, to };
}

function csvEscape(v: unknown) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function Payroll() {
  const { shop } = useShopContext();
  const { t } = useI18n();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [period, setPeriod] = useState<Period>("month");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const currency = shop?.currency || "DZD";
  const money = (v: number) => new Intl.NumberFormat("en-DZ", { style: "currency", currency, maximumFractionDigits: 2 }).format(v || 0);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const [emps, allSales] = await Promise.all([
          employeesService.getEmployees(),
          salesService.getSales({ limit: 1000 }),
        ]);
        if (!mounted) return;
        setEmployees(emps);
        setSales(allSales);
      } catch (e: any) {
        if (mounted) setError(e.message || "Failed to load payroll data");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const { from, to } = useMemo(() => getRange(period, new Date()), [period]);

  const filteredSales = useMemo(() => sales.filter(s => s.createdAt >= from && s.createdAt <= to), [sales, from, to]);

  const rows = useMemo(() => {
    const byEmp = new Map<string, { employee: Employee; serviceRevenue: number; productRevenue: number; serviceCommission: number; productCommission: number; itemsCount: number }>();
    for (const emp of employees) {
      byEmp.set(emp.id!, { employee: emp, serviceRevenue: 0, productRevenue: 0, serviceCommission: 0, productCommission: 0, itemsCount: 0 });
    }
    for (const sale of filteredSales) {
      for (const item of sale.items) {
        if (!item.employeeId) continue;
        const row = byEmp.get(item.employeeId);
        if (!row) continue;
        row.itemsCount += item.quantity;
        if (item.serviceId) {
          row.serviceRevenue += item.lineTotal;
          row.serviceCommission += item.commissionAmount || 0;
        } else if (item.productId) {
          row.productRevenue += item.lineTotal;
          row.productCommission += item.commissionAmount || 0;
        }
      }
    }
    let list = Array.from(byEmp.values()).map(r => {
      const commissionTotal = r.serviceCommission + r.productCommission;
      const base = period === "month" ? (r.employee.baseSalary || 0) : (r.employee.baseSalary || 0) * (period === "day" ? 1/30 : 7/30);
      const totalPay = base + commissionTotal;
      return { ...r, commissionTotal, baseSalaryProrated: base, totalPay };
    });
    if (selectedEmployeeId !== "all") list = list.filter(r => r.employee.id === selectedEmployeeId);
    // show active/relevant first
    list.sort((a,b) => b.totalPay - a.totalPay || a.employee.name.localeCompare(b.employee.name));
    return list;
  }, [employees, filteredSales, selectedEmployeeId, period]);

  const totals = useMemo(() => {
    return rows.reduce((acc, r) => {
      acc.serviceRevenue += r.serviceRevenue;
      acc.productRevenue += r.productRevenue;
      acc.commission += r.commissionTotal;
      acc.base += r.baseSalaryProrated;
      acc.total += r.totalPay;
      return acc;
    }, { serviceRevenue:0, productRevenue:0, commission:0, base:0, total:0 });
  }, [rows]);

  const selectedRows = rows;

  const exportCsv = () => {
    const header = [
      t("Employee"),
      t("Role"),
      t("Base Salary (period)"),
      t("Service Revenue"),
      t("Product Revenue"),
      t("Service Commission"),
      t("Product Commission"),
      t("Total Commission"),
      t("Total Pay"),
    ];
    const lines = selectedRows.map(r => [
      r.employee.name,
      r.employee.role,
      r.baseSalaryProrated.toFixed(2),
      r.serviceRevenue.toFixed(2),
      r.productRevenue.toFixed(2),
      r.serviceCommission.toFixed(2),
      r.productCommission.toFixed(2),
      r.commissionTotal.toFixed(2),
      r.totalPay.toFixed(2),
    ]);
    const csv = [header, ...lines].map(row => row.map(csvEscape).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const name = selectedEmployeeId === "all" ? "payroll-all" : `payroll-${(selectedRows[0]?.employee.name || "employee").replace(/\s+/g,'-').toLowerCase()}`;
    a.download = `${name}-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const periodLabel = period === "day" ? t("Daily") : period === "week" ? t("Weekly") : t("Monthly");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold text-foreground">{t("Salaries & Commissions")}</h1>
          <p className="text-muted-foreground mt-1">{t("Track barber pay, commissions, and earnings by period.")}</p>
        </div>
        <Button variant="outline" onClick={exportCsv} disabled={rows.length === 0}>
          <Download className="w-4 h-4 mr-2" />
          {t("Export statement (CSV)")}
        </Button>
      </div>

      {error && <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600">{t(error)}</div>}

      <Card>
        <CardContent className="p-4 flex flex-wrap gap-4 items-end">
          <div className="space-y-2 min-w-[180px]">
            <Label>{t("Period")}</Label>
            <Select value={period} onValueChange={(v: Period) => setPeriod(v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="day">{t("Daily")}</SelectItem>
                <SelectItem value="week">{t("Weekly")}</SelectItem>
                <SelectItem value="month">{t("Monthly")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 min-w-[220px]">
            <Label>{t("Barber")}</Label>
            <Select value={selectedEmployeeId} onValueChange={setSelectedEmployeeId}>
              <SelectTrigger><SelectValue placeholder={t("All barbers")} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("All barbers")}</SelectItem>
                {employees.map(e => <SelectItem key={e.id} value={e.id!}>{e.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="text-sm text-muted-foreground pb-2">
            <Calendar className="w-4 h-4 inline mr-1" />
            {from.toLocaleDateString()} - {to.toLocaleDateString()} ({periodLabel})
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">{t("Service revenue")}</p><p className="text-2xl font-bold mt-2">{money(totals.serviceRevenue)}</p></div><div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center"><TrendingUp className="w-6 h-6 text-primary" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">{t("Product revenue")}</p><p className="text-2xl font-bold mt-2">{money(totals.productRevenue)}</p></div><div className="w-12 h-12 rounded-full bg-green-500/10 flex items-center justify-center"><DollarSign className="w-6 h-6 text-green-500" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">{t("Commissions ({period})", { period: periodLabel.toLowerCase() })}</p><p className="text-2xl font-bold mt-2">{money(totals.commission)}</p></div><div className="w-12 h-12 rounded-full bg-purple-500/10 flex items-center justify-center"><Wallet className="w-6 h-6 text-purple-500" /></div></div></CardContent></Card>
        <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">{t("Total to pay (base + commission)")}</p><p className="text-2xl font-bold mt-2">{money(totals.total)}</p></div><div className="w-12 h-12 rounded-full bg-orange-500/10 flex items-center justify-center"><DollarSign className="w-6 h-6 text-orange-500" /></div></div></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle>{t("Barber statement")}</CardTitle></CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-sm text-muted-foreground py-8 text-center">{t("Loading payroll...")}</div>
          ) : rows.length === 0 ? (
            <div className="text-sm text-muted-foreground py-8 text-center">{t("No employees found.")}</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("Barber")}</TableHead>
                    <TableHead>{t("Base ({period})", { period: period === "month" ? t("monthly") : t("prorated") })}</TableHead>
                    <TableHead>{t("Service rev.")}</TableHead>
                    <TableHead>{t("Product rev.")}</TableHead>
                    <TableHead>{t("Service comm.")}</TableHead>
                    <TableHead>{t("Product comm.")}</TableHead>
                    <TableHead>{t("Total comm.")}</TableHead>
                    <TableHead className="text-right">{t("Total to pay")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map(r => (
                    <TableRow key={r.employee.id}>
                      <TableCell>
                        <div className="font-medium">{r.employee.name}</div>
                        <div className="text-xs text-muted-foreground">{t("{services}% svc / {products}% prod", { services: r.employee.commissionRateServices, products: r.employee.commissionRateProducts })}</div>
                      </TableCell>
                      <TableCell>{money(r.baseSalaryProrated)}</TableCell>
                      <TableCell>{money(r.serviceRevenue)}</TableCell>
                      <TableCell>{money(r.productRevenue)}</TableCell>
                      <TableCell>{money(r.serviceCommission)}</TableCell>
                      <TableCell>{money(r.productCommission)}</TableCell>
                      <TableCell className="font-medium">{money(r.commissionTotal)}</TableCell>
                      <TableCell className="text-right font-bold">{money(r.totalPay)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <p className="text-xs text-muted-foreground mt-4">
            {t("Commission is calculated from POS sales items assigned to a barber (services & products). Base salary is prorated for daily/weekly view.")}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

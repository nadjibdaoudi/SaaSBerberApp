import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Label } from "./ui/label";
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { Download, TrendingUp, DollarSign, Users, Calendar, FileText } from "lucide-react";
import { useState } from "react";

export function Reports() {
  const [dateRange, setDateRange] = useState("last-30-days");
  const [reportType, setReportType] = useState("sales");

  const salesData = [
    { month: "Jan", revenue: 12500, orders: 145, clients: 89 },
    { month: "Feb", revenue: 11200, orders: 132, clients: 76 },
    { month: "Mar", revenue: 14800, orders: 178, clients: 102 },
    { month: "Apr", revenue: 13900, orders: 165, clients: 94 },
    { month: "May", revenue: 16200, orders: 192, clients: 115 },
    { month: "Jun", revenue: 15500, orders: 183, clients: 108 },
  ];

  const servicePerformance = [
    { service: "Haircut & Styling", bookings: 256, revenue: 11520 },
    { service: "Hair Coloring", bookings: 189, revenue: 22680 },
    { service: "Manicure", bookings: 342, revenue: 11970 },
    { service: "Facial Treatment", bookings: 145, revenue: 11600 },
    { service: "Massage Therapy", bookings: 98, revenue: 9310 },
  ];

  const employeePerformance = [
    { name: "Sarah Johnson", appointments: 156, revenue: 18720, rating: 4.9 },
    { name: "Mike Davis", appointments: 142, revenue: 17040, rating: 4.8 },
    { name: "Emma Wilson", appointments: 234, revenue: 23400, rating: 5.0 },
    { name: "Lisa Brown", appointments: 123, revenue: 14760, rating: 4.7 },
    { name: "John Smith", appointments: 98, revenue: 11760, rating: 4.5 },
  ];

  const revenueByCategory = [
    { category: "Hair Services", value: 45230, percentage: 42 },
    { category: "Nail Services", value: 28450, percentage: 26 },
    { category: "Skincare", value: 21780, percentage: 20 },
    { category: "Wellness", value: 13120, percentage: 12 },
  ];

  const COLORS = ["hsl(var(--primary))", "hsl(var(--chart-2))", "hsl(var(--chart-3))", "hsl(var(--chart-4))"];

  const handleExport = (format: "pdf" | "csv") => {
    alert(`Exporting report as ${format.toUpperCase()}...`);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Reports & Analytics</h1>
          <p className="text-muted-foreground mt-1">
            Comprehensive insights into your business performance
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={() => handleExport("csv")}>
            <Download className="w-4 h-4 mr-2" />
            Export CSV
          </Button>
          <Button onClick={() => handleExport("pdf")}>
            <FileText className="w-4 h-4 mr-2" />
            Export PDF
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="report-type">Report Type</Label>
              <Select value={reportType} onValueChange={setReportType}>
                <SelectTrigger id="report-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sales">Sales Report</SelectItem>
                  <SelectItem value="services">Service Performance</SelectItem>
                  <SelectItem value="employees">Employee Performance</SelectItem>
                  <SelectItem value="clients">Client Analytics</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="date-range">Date Range</Label>
              <Select value={dateRange} onValueChange={setDateRange}>
                <SelectTrigger id="date-range">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="last-7-days">Last 7 Days</SelectItem>
                  <SelectItem value="last-30-days">Last 30 Days</SelectItem>
                  <SelectItem value="last-90-days">Last 90 Days</SelectItem>
                  <SelectItem value="this-year">This Year</SelectItem>
                  <SelectItem value="last-year">Last Year</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Revenue</p>
                <p className="text-3xl font-bold mt-2">$84,100</p>
                <p className="text-xs text-green-600 mt-1">+18.2% vs last period</p>
              </div>
              <DollarSign className="w-8 h-8 text-primary opacity-20" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Orders</p>
                <p className="text-3xl font-bold mt-2">995</p>
                <p className="text-xs text-green-600 mt-1">+12.5% vs last period</p>
              </div>
              <Calendar className="w-8 h-8 text-primary opacity-20" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Active Clients</p>
                <p className="text-3xl font-bold mt-2">584</p>
                <p className="text-xs text-green-600 mt-1">+8.3% vs last period</p>
              </div>
              <Users className="w-8 h-8 text-primary opacity-20" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Avg. Revenue/Order</p>
                <p className="text-3xl font-bold mt-2">$84.52</p>
                <p className="text-xs text-green-600 mt-1">+5.1% vs last period</p>
              </div>
              <TrendingUp className="w-8 h-8 text-primary opacity-20" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revenue Trend */}
        <Card>
          <CardHeader>
            <CardTitle>Revenue Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={salesData}>
                <CartesianGrid key="rev-grid" strokeDasharray="3 3" className="opacity-30" />
                <XAxis key="rev-xaxis" dataKey="month" className="text-xs" />
                <YAxis key="rev-yaxis" className="text-xs" />
                <Tooltip
                  key="rev-tooltip"
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                  }}
                />
                <Legend key="rev-legend" />
                <Line
                  key="revenue-line"
                  type="monotone"
                  dataKey="revenue"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                  name="Revenue ($)"
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Service Performance */}
        <Card>
          <CardHeader>
            <CardTitle>Top Services</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={servicePerformance}>
                <CartesianGrid key="svc-grid" strokeDasharray="3 3" className="opacity-30" />
                <XAxis key="svc-xaxis" dataKey="service" className="text-xs" angle={-45} textAnchor="end" height={100} />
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
                <Bar key="bookings-bar" dataKey="bookings" fill="hsl(var(--primary))" name="Bookings" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Revenue by Category */}
        <Card>
          <CardHeader>
            <CardTitle>Revenue by Category</CardTitle>
          </CardHeader>
          <CardContent>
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
                    <Cell key={`cell-${entry.category}-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  key="category-tooltip"
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                  }}
                />
                <Legend key="category-legend" />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Employee Performance */}
        <Card>
          <CardHeader>
            <CardTitle>Employee Performance</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={employeePerformance} layout="vertical">
                <CartesianGrid key="emp-grid" strokeDasharray="3 3" className="opacity-30" />
                <XAxis key="emp-xaxis" type="number" className="text-xs" />
                <YAxis key="emp-yaxis" dataKey="name" type="category" className="text-xs" width={100} />
                <Tooltip
                  key="emp-tooltip"
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                  }}
                />
                <Legend key="emp-legend" />
                <Bar key="emp-appointments" dataKey="appointments" fill="hsl(var(--chart-2))" name="Appointments" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

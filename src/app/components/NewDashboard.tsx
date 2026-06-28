import { StatsCard } from "./ui/stats-card";
import { ActivityFeed } from "./ActivityFeed";
import { NotificationPanel } from "./NotificationPanel";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { DollarSign, ShoppingCart, Users, TrendingUp, Calendar, Package } from "lucide-react";

export function NewDashboard() {
  // Mock data
  const stats = [
    {
      title: "Total Revenue",
      value: "$45,231",
      change: "+20.1%",
      changeType: "positive" as const,
      icon: DollarSign,
      description: "vs last month",
    },
    {
      title: "Total Orders",
      value: "2,345",
      change: "+15.3%",
      changeType: "positive" as const,
      icon: ShoppingCart,
      description: "vs last month",
    },
    {
      title: "Active Clients",
      value: "1,234",
      change: "+5.2%",
      changeType: "positive" as const,
      icon: Users,
      description: "vs last month",
    },
    {
      title: "Appointments",
      value: "456",
      change: "-2.4%",
      changeType: "negative" as const,
      icon: Calendar,
      description: "vs last month",
    },
  ];

  const revenueData = [
    { month: "Jan", revenue: 4000, orders: 240 },
    { month: "Feb", revenue: 3000, orders: 198 },
    { month: "Mar", revenue: 5000, orders: 320 },
    { month: "Apr", revenue: 4500, orders: 280 },
    { month: "May", revenue: 6000, orders: 390 },
    { month: "Jun", revenue: 5500, orders: 350 },
    { month: "Jul", revenue: 7000, orders: 420 },
  ];

  const topProducts = [
    { name: "Premium Package", sales: 156, revenue: 12480 },
    { name: "Standard Service", sales: 234, revenue: 9360 },
    { name: "Basic Plan", sales: 189, revenue: 5670 },
    { name: "Consultation", sales: 98, revenue: 4900 },
    { name: "Add-on Service", sales: 76, revenue: 2280 },
  ];

  const activities = [
    {
      id: "1",
      type: "order" as const,
      title: "New Order #12345",
      description: "Order placed by John Doe",
      time: "5 min ago",
      user: "John Doe",
      status: "success" as const,
    },
    {
      id: "2",
      type: "appointment" as const,
      title: "Appointment Scheduled",
      description: "Haircut appointment with Sarah",
      time: "15 min ago",
      user: "Sarah Johnson",
      status: "pending" as const,
    },
    {
      id: "3",
      type: "payment" as const,
      title: "Payment Received",
      description: "$150 payment for order #12344",
      time: "1 hour ago",
      status: "success" as const,
    },
    {
      id: "4",
      type: "user" as const,
      title: "New Client Registered",
      description: "Michael Brown joined",
      time: "2 hours ago",
      user: "Michael Brown",
      status: "success" as const,
    },
    {
      id: "5",
      type: "product" as const,
      title: "Low Stock Alert",
      description: "Premium Shampoo stock below 10 units",
      time: "3 hours ago",
      status: "warning" as const,
    },
  ];

  const notifications = [
    {
      id: "n1",
      type: "warning" as const,
      title: "Low Stock Alert",
      message: "5 products are running low on stock",
      time: "10 min ago",
      read: false,
    },
    {
      id: "n2",
      type: "success" as const,
      title: "Payment Confirmed",
      message: "Payment of $250 has been confirmed",
      time: "30 min ago",
      read: false,
    },
    {
      id: "n3",
      type: "info" as const,
      title: "New Appointment",
      message: "Client booked appointment for tomorrow",
      time: "1 hour ago",
      read: true,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
        <p className="text-muted-foreground mt-1">
          Welcome back! Here's what's happening with your business today.
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat, index) => (
          <StatsCard key={index} {...stat} />
        ))}
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revenue Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-primary" />
              Revenue Overview
            </CardTitle>
          </CardHeader>
          <CardContent>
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
                />
                <Legend key="revenue-legend" />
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

        {/* Top Products */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="w-5 h-5 text-primary" />
              Top Products
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={topProducts}>
                <CartesianGrid key="products-grid" strokeDasharray="3 3" className="opacity-30" />
                <XAxis key="products-xaxis" dataKey="name" className="text-xs" angle={-45} textAnchor="end" height={80} />
                <YAxis key="products-yaxis" className="text-xs" />
                <Tooltip
                  key="products-tooltip"
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                  }}
                />
                <Legend key="products-legend" />
                <Bar key="sales-bar" dataKey="sales" fill="hsl(var(--primary))" name="Sales" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Activity & Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ActivityFeed activities={activities} maxItems={5} />
        <NotificationPanel notifications={notifications} />
      </div>
    </div>
  );
}

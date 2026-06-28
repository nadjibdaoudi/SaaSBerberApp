import { useState } from "react";
import { DataTable, Column } from "./ui/data-table";
import { Modal } from "./ui/modal";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Plus, Calendar as CalendarIcon, Clock, User, Briefcase, CheckCircle, XCircle } from "lucide-react";

interface Appointment {
  id: string;
  client: string;
  service: string;
  employee: string;
  date: string;
  time: string;
  duration: number;
  status: "pending" | "confirmed" | "completed" | "cancelled";
  price: number;
  notes?: string;
}

export function Appointments() {
  const [appointments, setAppointments] = useState<Appointment[]>([
    {
      id: "1",
      client: "Sarah Johnson",
      service: "Haircut & Styling",
      employee: "Mike Davis",
      date: "2024-05-15",
      time: "10:00",
      duration: 60,
      status: "confirmed",
      price: 45.0,
    },
    {
      id: "2",
      client: "Michael Brown",
      service: "Hair Coloring",
      employee: "Sarah Johnson",
      date: "2024-05-15",
      time: "14:00",
      duration: 120,
      status: "confirmed",
      price: 120.0,
    },
    {
      id: "3",
      client: "Emma Wilson",
      service: "Manicure",
      employee: "Emma Wilson",
      date: "2024-05-16",
      time: "09:00",
      duration: 45,
      status: "pending",
      price: 35.0,
    },
    {
      id: "4",
      client: "James Davis",
      service: "Facial Treatment",
      employee: "Lisa Brown",
      date: "2024-05-16",
      time: "11:00",
      duration: 90,
      status: "confirmed",
      price: 80.0,
    },
    {
      id: "5",
      client: "Lisa Anderson",
      service: "Massage Therapy",
      employee: "John Smith",
      date: "2024-05-14",
      time: "15:00",
      duration: 60,
      status: "completed",
      price: 95.0,
    },
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [formData, setFormData] = useState<Partial<Appointment>>({});

  const clients = ["Sarah Johnson", "Michael Brown", "Emma Wilson", "James Davis", "Lisa Anderson"];
  const services = ["Haircut & Styling", "Hair Coloring", "Manicure", "Facial Treatment", "Massage Therapy"];
  const employees = ["Mike Davis", "Sarah Johnson", "Emma Wilson", "Lisa Brown", "John Smith"];

  const columns: Column<Appointment>[] = [
    {
      key: "date",
      label: "Date & Time",
      sortable: true,
      render: (appointment) => (
        <div>
          <div className="flex items-center gap-1 font-medium">
            <CalendarIcon className="w-4 h-4 text-muted-foreground" />
            {new Date(appointment.date).toLocaleDateString()}
          </div>
          <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
            <Clock className="w-3 h-3" />
            {appointment.time} ({appointment.duration} min)
          </div>
        </div>
      ),
    },
    {
      key: "client",
      label: "Client",
      sortable: true,
      render: (appointment) => (
        <div className="flex items-center gap-2">
          <User className="w-4 h-4 text-muted-foreground" />
          <span className="font-medium">{appointment.client}</span>
        </div>
      ),
    },
    {
      key: "service",
      label: "Service",
      sortable: true,
      render: (appointment) => (
        <div className="flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-muted-foreground" />
          <span>{appointment.service}</span>
        </div>
      ),
    },
    {
      key: "employee",
      label: "Staff",
      sortable: true,
      render: (appointment) => (
        <Badge variant="outline">{appointment.employee}</Badge>
      ),
    },
    {
      key: "price",
      label: "Price",
      sortable: true,
      render: (appointment) => (
        <span className="font-medium">${appointment.price.toFixed(2)}</span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (appointment) => {
        const statusConfig = {
          pending: { bg: "bg-yellow-500/10 text-yellow-600 border-yellow-500/20", icon: Clock },
          confirmed: { bg: "bg-blue-500/10 text-blue-600 border-blue-500/20", icon: CheckCircle },
          completed: { bg: "bg-green-500/10 text-green-600 border-green-500/20", icon: CheckCircle },
          cancelled: { bg: "bg-red-500/10 text-red-600 border-red-500/20", icon: XCircle },
        };
        const config = statusConfig[appointment.status];
        const Icon = config.icon;
        return (
          <Badge variant="outline" className={config.bg}>
            <Icon className="w-3 h-3 mr-1" />
            {appointment.status}
          </Badge>
        );
      },
    },
    {
      key: "actions",
      label: "Actions",
      render: (appointment) => (
        <div className="flex items-center gap-2">
          {appointment.status === "pending" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                updateStatus(appointment.id, "confirmed");
              }}
            >
              Confirm
            </Button>
          )}
          {appointment.status === "confirmed" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                updateStatus(appointment.id, "completed");
              }}
            >
              Complete
            </Button>
          )}
        </div>
      ),
    },
  ];

  const updateStatus = (id: string, status: Appointment["status"]) => {
    setAppointments(
      appointments.map((a) => (a.id === id ? { ...a, status } : a))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingAppointment) {
      setAppointments(
        appointments.map((a) =>
          a.id === editingAppointment.id ? { ...a, ...formData } as Appointment : a
        )
      );
    } else {
      const newAppointment: Appointment = {
        id: Date.now().toString(),
        client: formData.client || "",
        service: formData.service || "",
        employee: formData.employee || "",
        date: formData.date || "",
        time: formData.time || "",
        duration: formData.duration || 60,
        status: "pending",
        price: formData.price || 0,
        notes: formData.notes,
      };
      setAppointments([...appointments, newAppointment]);
    }
    setIsModalOpen(false);
    setEditingAppointment(null);
    setFormData({});
  };

  const openAddModal = () => {
    setEditingAppointment(null);
    setFormData({});
    setIsModalOpen(true);
  };

  // Calculate stats
  const stats = {
    total: appointments.length,
    pending: appointments.filter((a) => a.status === "pending").length,
    confirmed: appointments.filter((a) => a.status === "confirmed").length,
    completed: appointments.filter((a) => a.status === "completed").length,
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Appointments</h1>
        <p className="text-muted-foreground mt-1">
          Manage bookings and schedules
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total</p>
                <p className="text-2xl font-bold">{stats.total}</p>
              </div>
              <CalendarIcon className="w-8 h-8 text-primary opacity-20" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Pending</p>
                <p className="text-2xl font-bold">{stats.pending}</p>
              </div>
              <div className="w-8 h-8 rounded-full bg-yellow-500/20" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Confirmed</p>
                <p className="text-2xl font-bold">{stats.confirmed}</p>
              </div>
              <div className="w-8 h-8 rounded-full bg-blue-500/20" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Completed</p>
                <p className="text-2xl font-bold">{stats.completed}</p>
              </div>
              <div className="w-8 h-8 rounded-full bg-green-500/20" />
            </div>
          </CardContent>
        </Card>
      </div>

      <DataTable
        data={appointments}
        columns={columns}
        searchPlaceholder="Search appointments..."
        actions={
          <Button onClick={openAddModal}>
            <Plus className="w-4 h-4 mr-2" />
            New Appointment
          </Button>
        }
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Schedule New Appointment"
        description="Book an appointment for a client"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmit}>Create Appointment</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="client">Client</Label>
              <Select
                value={formData.client || ""}
                onValueChange={(value) => setFormData({ ...formData, client: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select client" />
                </SelectTrigger>
                <SelectContent>
                  {clients.map((client) => (
                    <SelectItem key={client} value={client}>
                      {client}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="service">Service</Label>
              <Select
                value={formData.service || ""}
                onValueChange={(value) => setFormData({ ...formData, service: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select service" />
                </SelectTrigger>
                <SelectContent>
                  {services.map((service) => (
                    <SelectItem key={service} value={service}>
                      {service}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="employee">Staff Member</Label>
            <Select
              value={formData.employee || ""}
              onValueChange={(value) => setFormData({ ...formData, employee: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select staff" />
              </SelectTrigger>
              <SelectContent>
                {employees.map((employee) => (
                  <SelectItem key={employee} value={employee}>
                    {employee}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="date">Date</Label>
              <Input
                id="date"
                type="date"
                value={formData.date || ""}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="time">Time</Label>
              <Input
                id="time"
                type="time"
                value={formData.time || ""}
                onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="duration">Duration (min)</Label>
              <Input
                id="duration"
                type="number"
                value={formData.duration || ""}
                onChange={(e) =>
                  setFormData({ ...formData, duration: parseInt(e.target.value) })
                }
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="price">Price ($)</Label>
            <Input
              id="price"
              type="number"
              step="0.01"
              value={formData.price || ""}
              onChange={(e) =>
                setFormData({ ...formData, price: parseFloat(e.target.value) })
              }
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">Notes (Optional)</Label>
            <Input
              id="notes"
              value={formData.notes || ""}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Any special requests or notes"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}

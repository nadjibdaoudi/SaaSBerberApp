import { useState, useEffect } from "react";
import { DataTable, Column } from "../app/components/ui/data-table";
import { Modal } from "../app/components/ui/modal";
import { Button } from "../app/components/ui/button";
import { Input } from "../app/components/ui/input";
import { Label } from "../app/components/ui/label";
import { Badge } from "../app/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../app/components/ui/select";
import { Card, CardContent } from "../app/components/ui/card";
import { Plus, Calendar as CalendarIcon, Clock, User, Phone, Briefcase, CheckCircle, XCircle, Loader2, Trash2, AlertTriangle } from "lucide-react";
import { appointmentsService, Appointment } from "../services/supabase/appointments.service";
import { clientsService, Client } from "../services/supabase/clients.service";
import { servicesService, Service } from "../services/supabase/services.service";
import { employeesService, Employee } from "../services/supabase/employees.service";
import { useToast } from "../hooks/useToast";
import { ToastContainer } from "./ToastContainer";
import { useI18n } from "../i18n";

export function AppointmentsSupabase() {
  const { t } = useI18n();
  const appointmentStatusLabel: Record<string, string> = {
    pending: "Pending",
    confirmed: "Confirmed",
    completed: "Completed",
    cancelled: "Cancelled",
  };
  const roleLabel: Record<string, string> = {
    admin: "Admin",
    manager: "Manager",
    stylist: "Stylist",
    technician: "Technician",
    receptionist: "Receptionist",
  };
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [formData, setFormData] = useState<Partial<Appointment>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Appointment | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { toasts, showToast, removeToast } = useToast();

  // Subscribe to all data
  useEffect(() => {
    setLoading(true);

    const unsubscribeAppointments = appointmentsService.subscribeToAppointments(
      (data, error) => {
        if (error) {
          console.error("Failed to load appointments:", error);
          showToast(error.message, "error");
          setLoading(false);
          return;
        }
        setAppointments(data);
        setLoading(false);
      }
    );

    const unsubscribeClients = clientsService.subscribeToClients((data) => {
      setClients(data.filter((c) => c.status === "active"));
    });

    const unsubscribeServices = servicesService.subscribeToServices((data) => {
      setServices(data.filter((s) => s.active));
    });

    const unsubscribeEmployees = employeesService.subscribeToEmployees((data) => {
      setEmployees(data.filter((e) => e.status === "active"));
    });

    return () => {
      unsubscribeAppointments();
      unsubscribeClients();
      unsubscribeServices();
      unsubscribeEmployees();
    };
  }, []);

  // Populate names from IDs
  const populatedAppointments = appointments.map((apt) => {
    const client = clients.find((c) => c.id === apt.clientId);
    const service = services.find((s) => s.id === apt.serviceId);
    const employee = employees.find((e) => e.id === apt.employeeId);

    return {
      ...apt,
      clientName: apt.customerName || client?.name || t("Unknown Client"),
      clientPhone: apt.customerPhone || client?.phone || "",
      serviceName: service?.name || t("Unknown Service"),
      employeeName: employee?.name || t("Unknown Employee"),
    };
  });

  const columns: Column<Appointment>[] = [
    {
      key: "date",
      label: t("Date & Time"),
      sortable: true,
      render: (appointment) => (
        <div>
          <div className="flex items-center gap-1 font-medium">
            <CalendarIcon className="w-4 h-4 text-muted-foreground" />
            {appointment.date
              ? new Date(appointment.date).toLocaleDateString()
              : t("N/A")}
          </div>
          <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
            <Clock className="w-3 h-3" />
            {appointment.time} ({t("{duration} min", { duration: appointment.duration })})
          </div>
        </div>
      ),
    },
    {
      key: "clientName",
      label: t("Client"),
      sortable: true,
      render: (appointment) => (
        <div className="flex items-start gap-2">
          <User className="w-4 h-4 text-muted-foreground mt-0.5" />
          <div className="min-w-0">
            <div className="font-medium">{appointment.clientName}</div>
            {appointment.clientPhone ? (
              <a
                href={`tel:${appointment.clientPhone.replace(/[^+\d]/g, "")}`}
                onClick={(e) => e.stopPropagation()}
                className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <Phone className="w-3 h-3" />
                <span dir="ltr">{appointment.clientPhone}</span>
              </a>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: "serviceName",
      label: t("Service"),
      sortable: true,
      render: (appointment) => (
        <div className="flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-muted-foreground" />
          <span>{appointment.serviceName}</span>
        </div>
      ),
    },
    {
      key: "employeeName",
      label: t("Staff"),
      sortable: true,
      render: (appointment) => (
        <Badge variant="outline">{appointment.employeeName}</Badge>
      ),
    },
    {
      key: "price",
      label: t("Price"),
      sortable: true,
      render: (appointment) => (
        <span className="font-medium">${appointment.price.toFixed(2)}</span>
      ),
    },
    {
      key: "status",
      label: t("Status"),
      render: (appointment) => {
        const statusConfig = {
          pending: {
            bg: "bg-yellow-500/10 text-yellow-600 border-yellow-500/20",
            icon: Clock,
          },
          confirmed: {
            bg: "bg-blue-500/10 text-blue-600 border-blue-500/20",
            icon: CheckCircle,
          },
          completed: {
            bg: "bg-green-500/10 text-green-600 border-green-500/20",
            icon: CheckCircle,
          },
          cancelled: {
            bg: "bg-red-500/10 text-red-600 border-red-500/20",
            icon: XCircle,
          },
        };
        const config = statusConfig[appointment.status];
        const Icon = config.icon;
        return (
          <Badge variant="outline" className={config.bg}>
            <Icon className="w-3 h-3 mr-1" />
            {t(appointmentStatusLabel[appointment.status] || appointment.status)}
          </Badge>
        );
      },
    },
    {
      key: "actions",
      label: t("Actions"),
      render: (appointment) => (
        <div className="flex items-center gap-2">
          {appointment.status === "pending" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                updateStatus(appointment.id!, "confirmed");
              }}
            >
              {t("Confirm")}
            </Button>
          )}
          {appointment.status === "confirmed" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                updateStatus(appointment.id!, "completed");
              }}
            >
              {t("Complete")}
            </Button>
          )}
          {(appointment.status === "pending" || appointment.status === "confirmed") && (
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                updateStatus(appointment.id!, "cancelled");
              }}
            >
              {t("Cancel")}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={(e) => {
              e.stopPropagation();
              setDeleteTarget(appointment);
            }}
            title={t("Delete appointment")}
          >
            <Trash2 className="w-4 h-4" />
            {t("Delete")}
          </Button>
        </div>
      ),
    },
  ];

  const updateStatus = async (id: string, status: Appointment["status"]) => {
    try {
      await appointmentsService.updateAppointmentStatus(id, status);
      showToast(t("Appointment {status}", { status: t(appointmentStatusLabel[status] || status) }), "success");
    } catch (error) {
      console.error("Error updating status:", error);
      showToast(
        error instanceof Error ? error.message : t("Failed to update status"),
        "error"
      );
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget?.id || deleting) return;
    setDeleting(true);
    try {
      await appointmentsService.deleteAppointment(deleteTarget.id);
      showToast(t("Appointment deleted"), "success");
      setDeleteTarget(null);
    } catch (error) {
      console.error("Error deleting appointment:", error);
      showToast(
        error instanceof Error ? error.message : t("Failed to delete appointment"),
        "error"
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      // Validate required fields
      if (!formData.clientId || !formData.serviceId || !formData.employeeId) {
        showToast(t("Please select client, service, and staff"), "warning");
        setSubmitting(false);
        return;
      }

      // Get service price and duration
      const selectedService = services.find((s) => s.id === formData.serviceId);
      const appointmentData: Omit<Appointment, "id"> = {
        clientId: formData.clientId,
        serviceId: formData.serviceId,
        employeeId: formData.employeeId,
        date: formData.date || new Date(),
        time: formData.time || "09:00",
        duration: selectedService?.duration || formData.duration || 60,
        price: selectedService?.price || formData.price || 0,
        status: editingAppointment?.status || "pending",
        notes: formData.notes || "",
      };

      if (editingAppointment) {
        await appointmentsService.updateAppointment(
          editingAppointment.id!,
          appointmentData
        );
        showToast(t("Appointment updated successfully"), "success");
      } else {
        await appointmentsService.addAppointment(appointmentData);
        showToast(t("Appointment created successfully"), "success");
      }

      setIsModalOpen(false);
      setEditingAppointment(null);
      setFormData({});
    } catch (error) {
      console.error("Error saving appointment:", error);
      showToast(
        error instanceof Error ? error.message : t("Failed to save appointment"),
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openAddModal = () => {
    setEditingAppointment(null);
    setFormData({
      date: new Date(),
      time: "09:00",
    });
    setIsModalOpen(true);
  };

  // Staff list for the chosen service. Services can list employees explicitly
  // (services.employee_ids); otherwise any employee without restrictions or
  // with this service assigned can take it — same rule as the public API.
  const availableEmployees = (() => {
    if (!formData.serviceId) return employees;
    const service = services.find((s) => s.id === formData.serviceId);
    const assigned = service?.employeeIds ?? [];
    if (assigned.length) {
      return employees.filter((employee) => employee.id && assigned.includes(employee.id));
    }
    return employees.filter(
      (employee) =>
        !employee.serviceIds?.length || employee.serviceIds.includes(formData.serviceId!)
    );
  })();

  // Calculate stats
  const stats = {
    total: appointments.length,
    pending: appointments.filter((a) => a.status === "pending").length,
    confirmed: appointments.filter((a) => a.status === "confirmed").length,
    completed: appointments.filter((a) => a.status === "completed").length,
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      <div>
        <h1 className="text-3xl font-bold text-foreground">{t("Appointments")}</h1>
        <p className="text-muted-foreground mt-1">{t("Manage bookings and schedules")}</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">{t("Total")}</p>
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
                <p className="text-sm text-muted-foreground">{t("Pending")}</p>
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
                <p className="text-sm text-muted-foreground">{t("Confirmed")}</p>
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
                <p className="text-sm text-muted-foreground">{t("Completed")}</p>
                <p className="text-2xl font-bold">{stats.completed}</p>
              </div>
              <div className="w-8 h-8 rounded-full bg-green-500/20" />
            </div>
          </CardContent>
        </Card>
      </div>

      <DataTable
        data={populatedAppointments}
        columns={columns}
        searchPlaceholder={t("Search appointments...")}
        actions={
          <Button onClick={openAddModal}>
            <Plus className="w-4 h-4 mr-2" />
            {t("New Appointment")}
          </Button>
        }
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => !submitting && setIsModalOpen(false)}
        title={t("Schedule New Appointment")}
        description={t("Book an appointment for a client")}
        size="lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setIsModalOpen(false)}
              disabled={submitting}
            >
              {t("Cancel")}
            </Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  {t("Creating...")}
                </>
              ) : (
                t("Create Appointment")
              )}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="client">{t("Client *")}</Label>
              <Select
                value={formData.clientId || ""}
                onValueChange={(value) =>
                  setFormData({ ...formData, clientId: value })
                }
                disabled={submitting}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("Select client")} />
                </SelectTrigger>
                <SelectContent>
                  {clients.map((client) => (
                    <SelectItem key={client.id} value={client.id!}>
                      {client.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="service">{t("Service *")}</Label>
              <Select
                value={formData.serviceId || ""}
                onValueChange={(value) => {
                  const service = services.find((s) => s.id === value);
                  setFormData({
                    ...formData,
                    serviceId: value,
                    duration: service?.duration || 60,
                    price: service?.price || 0,
                    employeeId: "", // Reset employee when service changes
                  });
                }}
                disabled={submitting}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("Select service")} />
                </SelectTrigger>
                <SelectContent>
                  {services.map((service) => (
                    <SelectItem key={service.id} value={service.id!}>
                      {service.name} - ${service.price}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="employee">{t("Staff Member *")}</Label>
            <Select
              value={formData.employeeId || ""}
              onValueChange={(value) =>
                setFormData({ ...formData, employeeId: value })
              }
              disabled={submitting || !formData.serviceId}
            >
              <SelectTrigger>
                <SelectValue
                  placeholder={
                    formData.serviceId
                      ? t("Select staff")
                      : t("Select a service first")
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {availableEmployees.length === 0 ? (
                  <div className="p-2 text-sm text-muted-foreground">
                    {t("No staff available for this service")}
                  </div>
                ) : (
                  availableEmployees.map((employee) => (
                    <SelectItem key={employee.id} value={employee.id!}>
                      {employee.name} - {t(roleLabel[employee.role] || employee.role)}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="date">{t("Date *")}</Label>
              <Input
                id="date"
                type="date"
                value={
                  formData.date
                    ? new Date(formData.date).toISOString().split("T")[0]
                    : ""
                }
                onChange={(e) =>
                  setFormData({ ...formData, date: new Date(`${e.target.value}T00:00:00`) })
                }
                required
                disabled={submitting}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="time">{t("Time *")}</Label>
              <Input
                id="time"
                type="time"
                value={formData.time || ""}
                onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                required
                disabled={submitting}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="duration">{t("Duration (min)")}</Label>
              <Input
                id="duration"
                type="number"
                value={formData.duration || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    duration: parseInt(e.target.value),
                  })
                }
                disabled
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="price">{t("Price ($)")}</Label>
            <Input
              id="price"
              type="number"
              step="0.01"
              value={formData.price || ""}
              onChange={(e) =>
                setFormData({ ...formData, price: parseFloat(e.target.value) })
              }
              disabled
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">{t("Notes (Optional)")}</Label>
            <Input
              id="notes"
              value={formData.notes || ""}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder={t("Any special requests or notes")}
              disabled={submitting}
            />
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title={t("Delete appointment")}
        description={t("This removes the appointment permanently from your calendar.")}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              {t("Keep")}
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  {t("Deleting...")}
                </>
              ) : (
                t("Delete")
              )}
            </Button>
          </>
        }
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-destructive mt-0.5 shrink-0" />
          <div className="space-y-1 text-sm">
            <p className="font-medium">
              {deleteTarget?.clientName || t("This appointment")} —{" "}
              {deleteTarget?.date
                ? new Date(deleteTarget.date).toLocaleDateString()
                : ""}{" "}
              {deleteTarget?.time}
            </p>
            <p className="text-muted-foreground">
              {t("Completed, cancelled and old appointments can be deleted the same way. This cannot be undone.")}
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
}

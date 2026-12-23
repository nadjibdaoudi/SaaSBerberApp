import { useState, useEffect } from "react";
import { DataTable, Column } from "../app/components/ui/data-table";
import { Modal } from "../app/components/ui/modal";
import { Button } from "../app/components/ui/button";
import { Input } from "../app/components/ui/input";
import { Label } from "../app/components/ui/label";
import { Badge } from "../app/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../app/components/ui/select";
import { Plus, Edit, Trash2, UserCog, Mail, Phone, Calendar, Award, Loader2 } from "lucide-react";
import { employeesService, Employee } from "../services/supabase/employees.service";
import { servicesService, Service } from "../services/supabase/services.service";
import { useToast } from "../hooks/useToast";
import { ToastContainer } from "./ToastContainer";
import { useI18n } from "../i18n";

const SCHEDULE_DAYS = [
  { value: 0, label: "Sun" },
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
];

function defaultSchedule() {
  return Object.fromEntries(
    SCHEDULE_DAYS.map((day) => [
      String(day.value),
      { start: "09:00", end: "19:00", available: true },
    ])
  );
}

export function EmployeesSupabase() {
  const { t } = useI18n();
  const roleLabel: Record<string, string> = {
    admin: "Admin",
    manager: "Manager",
    stylist: "Stylist",
    technician: "Technician",
    receptionist: "Receptionist",
  };
  const employeeStatusLabel: Record<string, string> = {
    active: "Active",
    "on-leave": "On Leave",
    inactive: "Inactive",
  };
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [formData, setFormData] = useState<Partial<Employee>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const { toasts, showToast, removeToast } = useToast();

  useEffect(() => {
    setLoading(true);

    const unsubscribeEmployees = employeesService.subscribeToEmployees((data, error) => {
      if (error) {
        console.error("Failed to load employees:", error);
        showToast(error.message, "error");
        setLoading(false);
        return;
      }
      setEmployees(data);
      setLoading(false);
    });

    const unsubscribeServices = servicesService.subscribeToServices((data, error) => {
      if (error) {
        console.error("Failed to load services:", error);
        showToast(error.message, "error");
        return;
      }
      setServices(data.filter((svc) => svc.active));
    });

    return () => {
      unsubscribeEmployees();
      unsubscribeServices();
    };
  }, []);

  const roles = ["admin", "manager", "stylist", "technician", "receptionist"] as const;

  const columns: Column<Employee>[] = [
    {
      key: "name",
      label: t("Employee"),
      sortable: true,
      render: (employee) => (
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
            <UserCog className="w-5 h-5 text-primary" />
          </div>
          <div>
            <div className="font-medium">{employee.name}</div>
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <Mail className="w-3 h-3" />
              {employee.email}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "role",
      label: t("Role"),
      sortable: true,
      render: (employee) => (
        <Badge variant="outline" className="capitalize">
          {t(roleLabel[employee.role] || employee.role)}
        </Badge>
      ),
    },
    {
      key: "serviceIds",
      label: t("Assigned Services"),
      render: (employee) => {
        const assignedServices = services.filter((svc) =>
          employee.serviceIds.includes(svc.id || "")
        );
        return (
          <div className="flex flex-wrap gap-1">
            {assignedServices.slice(0, 2).map((svc) => (
              <Badge key={svc.id} variant="secondary" className="text-xs">
                {svc.name}
              </Badge>
            ))}
            {assignedServices.length > 2 && (
              <Badge variant="secondary" className="text-xs">
                +{assignedServices.length - 2}
              </Badge>
            )}
            {assignedServices.length === 0 && (
              <span className="text-xs text-muted-foreground">{t("No services")}</span>
            )}
          </div>
        );
      },
    },
    {
      key: "appointmentsCount",
      label: t("Appointments"),
      sortable: true,
      render: (employee) => (
        <div className="flex items-center gap-1">
          <Calendar className="w-4 h-4 text-muted-foreground" />
          <span className="font-medium">{employee.appointmentsCount || 0}</span>
        </div>
      ),
    },
    {
      key: "rating",
      label: t("Rating"),
      sortable: true,
      render: (employee) => (
        <div className="flex items-center gap-1">
          <Award className="w-4 h-4 text-yellow-500" />
          <span className="font-medium">
            {employee.rating > 0 ? employee.rating.toFixed(1) : "—"}
          </span>
        </div>
      ),
    },
    {
      key: "commission",
      label: t("Commission"),
      render: (employee) => (
        <div className="text-xs text-muted-foreground">
          <div>{t("Svc:")} <span className="font-medium text-foreground">{employee.commissionRateServices || 0}%</span></div>
          <div>{t("Prod:")} <span className="font-medium text-foreground">{employee.commissionRateProducts || 0}%</span></div>
        </div>
      ),
    },
    {
      key: "status",
      label: t("Status"),
      render: (employee) => {
        const statusConfig = {
          active: "bg-green-500/10 text-green-600 border-green-500/20",
          "on-leave": "bg-yellow-500/10 text-yellow-600 border-yellow-500/20",
          inactive: "bg-gray-500/10 text-gray-600 border-gray-500/20",
        };
        return (
          <Badge variant="outline" className={statusConfig[employee.status]}>
            {t(employeeStatusLabel[employee.status] || employee.status)}
          </Badge>
        );
      },
    },
    {
      key: "actions",
      label: t("Actions"),
      render: (employee) => (
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              handleEdit(employee);
            }}
          >
            <Edit className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(employee);
            }}
          >
            <Trash2 className="w-4 h-4 text-red-600" />
          </Button>
        </div>
      ),
    },
  ];

  const handleEdit = (employee: Employee) => {
    setEditingEmployee(employee);
    setFormData({
      ...employee,
      specialties: employee.specialties || [],
    });
    setIsModalOpen(true);
  };

  const handleDelete = async (employee: Employee) => {
    if (!confirm(t('Are you sure you want to remove "{name}"?', { name: employee.name }))) return;

    try {
      await employeesService.deleteEmployee(employee.id!);
      showToast(t("Employee removed successfully"), "success");
    } catch (error) {
      console.error("Error deleting employee:", error);
      showToast(t("Failed to remove employee"), "error");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      if (editingEmployee) {
        await employeesService.updateEmployee(editingEmployee.id!, formData);
        showToast(t("Employee updated successfully"), "success");
      } else {
        await employeesService.addEmployee({
          name: formData.name || "",
          email: formData.email || "",
          phone: formData.phone || "",
          role: formData.role || "receptionist",
          status: formData.status || "active",
          serviceIds: formData.serviceIds || [],
          specialties: formData.specialties || [],
          hireDate: formData.hireDate || new Date(),
          appointmentsCount: 0,
          rating: 0,
          baseSalary: Number(formData.baseSalary || 0),
          commissionRateServices: Number(formData.commissionRateServices || 0),
          commissionRateProducts: Number(formData.commissionRateProducts || 0),
          schedule: formData.schedule,
        });
        showToast(t("Employee added successfully"), "success");
      }
      setIsModalOpen(false);
      setEditingEmployee(null);
      setFormData({});
    } catch (error) {
      console.error("Error saving employee:", error);
      showToast(t("Failed to save employee"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const openAddModal = () => {
    setEditingEmployee(null);
    setFormData({ serviceIds: [], specialties: [], status: "active", baseSalary: 0, commissionRateServices: 0, commissionRateProducts: 0, rating: 0 });
    setIsModalOpen(true);
  };

  const toggleServiceAssignment = (serviceId: string) => {
    const current = formData.serviceIds || [];
    setFormData({
      ...formData,
      serviceIds: current.includes(serviceId)
        ? current.filter((id) => id !== serviceId)
        : [...current, serviceId],
    });
  };

  const updateScheduleDay = (
    day: number,
    patch: { start?: string; end?: string; available?: boolean }
  ) => {
    setFormData((previous) => {
      const current = previous.schedule ?? defaultSchedule();
      const key = String(day);
      return {
        ...previous,
        schedule: {
          ...current,
          [key]: {
            ...(current[key] ?? { start: "09:00", end: "19:00", available: true }),
            ...patch,
          },
        },
      };
    });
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
        <h1 className="text-3xl font-bold text-foreground">{t("Employees")}</h1>
        <p className="text-muted-foreground mt-1">
          {t("Manage your team, roles, and performance")}
        </p>
      </div>

      <DataTable
        data={employees}
        columns={columns}
        searchPlaceholder={t("Search employees...")}
        actions={
          <Button onClick={openAddModal}>
            <Plus className="w-4 h-4 mr-2" />
            {t("Add Employee")}
          </Button>
        }
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => !submitting && setIsModalOpen(false)}
        title={editingEmployee ? t("Edit Employee") : t("Add New Employee")}
        description={t("Manage employee details and role")}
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
                  {t("Saving...")}
                </>
              ) : editingEmployee ? (
                t("Update Employee")
              ) : (
                t("Create Employee")
              )}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">{t("Full Name *")}</Label>
            <Input
              id="name"
              value={formData.name || ""}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              disabled={submitting}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="email">{t("Email *")}</Label>
              <Input
                id="email"
                type="email"
                value={formData.email || ""}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                required
                disabled={submitting}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">{t("Phone *")}</Label>
              <Input
                id="phone"
                type="tel"
                value={formData.phone || ""}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                required
                disabled={submitting}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="role">{t("Role *")}</Label>
              <Select
                value={formData.role || ""}
                onValueChange={(value: Employee["role"]) =>
                  setFormData({ ...formData, role: value })
                }
                disabled={submitting}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("Select role")} />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((role) => (
                    <SelectItem key={role} value={role} className="capitalize">
                      {t(roleLabel[role] || role)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="hireDate">{t("Hire Date")}</Label>
              <Input
                id="hireDate"
                type="date"
                value={
                  formData.hireDate
                    ? new Date(formData.hireDate).toISOString().split("T")[0]
                    : new Date().toISOString().split("T")[0]
                }
                onChange={(e) =>
                  setFormData({ ...formData, hireDate: new Date(`${e.target.value}T00:00:00`) })
                }
                disabled={submitting}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="status">{t("Status")}</Label>
            <Select
              value={formData.status || "active"}
              onValueChange={(value: Employee["status"]) =>
                setFormData({ ...formData, status: value })
              }
              disabled={submitting}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">{t("Active")}</SelectItem>
                <SelectItem value="on-leave">{t("On Leave")}</SelectItem>
                <SelectItem value="inactive">{t("Inactive")}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <Label>{t("Work schedule")}</Label>
              {formData.schedule ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setFormData({ ...formData, schedule: null })}
                  disabled={submitting}
                >
                  {t("Use shop hours")}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFormData({ ...formData, schedule: defaultSchedule() })}
                  disabled={submitting}
                >
                  {t("Set custom hours")}
                </Button>
              )}
            </div>

            {formData.schedule ? (
              <div className="space-y-2 p-3 border rounded-lg">
                {SCHEDULE_DAYS.map((day) => {
                  const entry = formData.schedule?.[String(day.value)] ?? {
                    start: "09:00",
                    end: "19:00",
                    available: false,
                  };
                  return (
                    <div
                      key={day.value}
                      className="grid grid-cols-[44px_1fr_1fr_auto] items-center gap-2"
                    >
                      <span className="text-xs font-medium text-muted-foreground">
                        {t(day.label)}
                      </span>
                      <Input
                        type="time"
                        aria-label={t("{day} start", { day: t(day.label) })}
                        value={entry.start}
                        onChange={(e) =>
                          updateScheduleDay(day.value, { start: e.target.value })
                        }
                        disabled={submitting || !entry.available}
                        className="h-9"
                      />
                      <Input
                        type="time"
                        aria-label={t("{day} end", { day: t(day.label) })}
                        value={entry.end}
                        onChange={(e) =>
                          updateScheduleDay(day.value, { end: e.target.value })
                        }
                        disabled={submitting || !entry.available}
                        className="h-9"
                      />
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          updateScheduleDay(day.value, { available: !entry.available })
                        }
                        className={`px-3 py-1.5 rounded-md border text-xs font-medium transition-colors ${
                          entry.available
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400"
                        }`}
                      >
                        {entry.available ? t("On") : t("Off")}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                {t("This employee follows the shop opening hours from Settings.")}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="baseSalary">{t("Base Salary (monthly)")}</Label>
              <Input id="baseSalary" type="number" min="0" step="0.01" value={formData.baseSalary ?? 0} onChange={(e) => setFormData({ ...formData, baseSalary: parseFloat(e.target.value) || 0 })} disabled={submitting} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="commissionRateServices">{t("Service Commission %")}</Label>
              <Input id="commissionRateServices" type="number" min="0" max="100" step="0.01" value={formData.commissionRateServices ?? 0} onChange={(e) => setFormData({ ...formData, commissionRateServices: parseFloat(e.target.value) || 0 })} disabled={submitting} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="commissionRateProducts">{t("Product Commission %")}</Label>
              <Input id="commissionRateProducts" type="number" min="0" max="100" step="0.01" value={formData.commissionRateProducts ?? 0} onChange={(e) => setFormData({ ...formData, commissionRateProducts: parseFloat(e.target.value) || 0 })} disabled={submitting} />
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t("Assign Services")}</Label>
            <div className="flex flex-wrap gap-2 p-3 border rounded-lg min-h-[60px]">
              {services.length === 0 ? (
                <span className="text-sm text-muted-foreground">
                  {t("No services available")}
                </span>
              ) : (
                services.map((svc) => (
                  <Badge
                    key={svc.id}
                    variant={
                      formData.serviceIds?.includes(svc.id || "")
                        ? "default"
                        : "outline"
                    }
                    className="cursor-pointer"
                    onClick={() => !submitting && toggleServiceAssignment(svc.id || "")}
                  >
                    {svc.name}
                  </Badge>
                ))
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="specialties">{t("Specialties (comma-separated)")}</Label>
            <Input
              id="specialties"
              value={formData.specialties?.join(", ") || ""}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  specialties: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                })
              }
              placeholder={t("e.g., Hair Coloring, Styling")}
              disabled={submitting}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}

import { useState, useEffect } from "react";
import { DataTable, Column } from "../app/components/ui/data-table";
import { Modal } from "../app/components/ui/modal";
import { Button } from "../app/components/ui/button";
import { Input } from "../app/components/ui/input";
import { Label } from "../app/components/ui/label";
import { Badge } from "../app/components/ui/badge";
import { Textarea } from "../app/components/ui/textarea";
import { Plus, Edit, Trash2, Briefcase, Clock, Loader2 } from "lucide-react";
import { servicesService, Service } from "../services/supabase/services.service";
import { employeesService, Employee } from "../services/supabase/employees.service";
import { useToast } from "../hooks/useToast";
import { ToastContainer } from "./ToastContainer";
import { useI18n } from "../i18n";

export function ServicesSupabase() {
  const { t } = useI18n();
  const [services, setServices] = useState<Service[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [formData, setFormData] = useState<Partial<Service>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const { toasts, showToast, removeToast } = useToast();

  // Subscribe to real-time updates
  useEffect(() => {
    setLoading(true);

    // Subscribe to services
    const unsubscribeServices = servicesService.subscribeToServices((data, error) => {
      if (error) {
        console.error("Failed to load services:", error);
        showToast(error.message, "error");
        setLoading(false);
        return;
      }
      setServices(data);
      setLoading(false);
    });

    // Subscribe to employees for assignment
    const unsubscribeEmployees = employeesService.subscribeToEmployees((data, error) => {
      if (error) {
        console.error("Failed to load employees:", error);
        showToast(error.message, "error");
        return;
      }
      setEmployees(data.filter((emp) => emp.status === "active"));
    });

    return () => {
      unsubscribeServices();
      unsubscribeEmployees();
    };
  }, []);

  const columns: Column<Service>[] = [
    {
      key: "name",
      label: t("Service Name"),
      sortable: true,
      render: (service) => (
        <div className="flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-muted-foreground" />
          <div>
            <span className="font-medium">{service.name}</span>
            <p className="text-xs text-muted-foreground mt-0.5">
              {service.description}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "category",
      label: t("Category"),
      sortable: true,
      render: (service) => <Badge variant="outline">{service.category}</Badge>,
    },
    {
      key: "price",
      label: t("Price"),
      sortable: true,
      render: (service) => (
        <span className="font-medium">${service.price.toFixed(2)}</span>
      ),
    },
    {
      key: "duration",
      label: t("Duration"),
      sortable: true,
      render: (service) => (
        <div className="flex items-center gap-1">
          <Clock className="w-4 h-4 text-muted-foreground" />
          <span>{t("{duration} min", { duration: service.duration })}</span>
        </div>
      ),
    },
    {
      key: "employeeIds",
      label: t("Assigned Staff"),
      render: (service) => {
        const assignedEmployees = employees.filter((emp) =>
          service.employeeIds.includes(emp.id || "")
        );
        return (
          <div className="flex flex-wrap gap-1">
            {assignedEmployees.slice(0, 2).map((emp) => (
              <Badge key={emp.id} variant="secondary" className="text-xs">
                {emp.name}
              </Badge>
            ))}
            {assignedEmployees.length > 2 && (
              <Badge variant="secondary" className="text-xs">
                +{assignedEmployees.length - 2}
              </Badge>
            )}
            {assignedEmployees.length === 0 && (
              <span className="text-xs text-muted-foreground">{t("No staff assigned")}</span>
            )}
          </div>
        );
      },
    },
    {
      key: "active",
      label: t("Status"),
      render: (service) => (
        <Badge
          variant="outline"
          className={
            service.active
              ? "bg-green-500/10 text-green-600 border-green-500/20"
              : "bg-gray-500/10 text-gray-600 border-gray-500/20"
          }
        >
          {service.active ? t("Active") : t("Inactive")}
        </Badge>
      ),
    },
    {
      key: "actions",
      label: t("Actions"),
      render: (service) => (
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              handleEdit(service);
            }}
          >
            <Edit className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(service);
            }}
          >
            <Trash2 className="w-4 h-4 text-red-600" />
          </Button>
        </div>
      ),
    },
  ];

  const handleEdit = (service: Service) => {
    setEditingService(service);
    setFormData(service);
    setIsModalOpen(true);
  };

  const handleDelete = async (service: Service) => {
    if (!confirm(t('Are you sure you want to delete "{name}"?', { name: service.name }))) return;

    try {
      await servicesService.deleteService(service.id!);
      showToast(t("Service deleted successfully"), "success");
    } catch (error) {
      console.error("Error deleting service:", error);
      showToast(t("Failed to delete service"), "error");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      if (editingService) {
        await servicesService.updateService(editingService.id!, formData);
        showToast(t("Service updated successfully"), "success");
      } else {
        await servicesService.addService({
          name: formData.name || "",
          description: formData.description || "",
          price: formData.price || 0,
          duration: formData.duration || 30,
          category: formData.category || "",
          employeeIds: formData.employeeIds || [],
          active: formData.active ?? true,
        });
        showToast(t("Service created successfully"), "success");
      }
      setIsModalOpen(false);
      setEditingService(null);
      setFormData({});
    } catch (error) {
      console.error("Error saving service:", error);
      showToast(t("Failed to save service"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const openAddModal = () => {
    setEditingService(null);
    setFormData({ active: true, employeeIds: [] });
    setIsModalOpen(true);
  };

  const toggleEmployeeAssignment = (employeeId: string) => {
    const current = formData.employeeIds || [];
    setFormData({
      ...formData,
      employeeIds: current.includes(employeeId)
        ? current.filter((id) => id !== employeeId)
        : [...current, employeeId],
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
        <h1 className="text-3xl font-bold text-foreground">{t("Services")}</h1>
        <p className="text-muted-foreground mt-1">
          {t("Manage your service offerings, pricing, and staff assignments")}
        </p>
      </div>

      <DataTable
        data={services}
        columns={columns}
        searchPlaceholder={t("Search services...")}
        actions={
          <Button onClick={openAddModal}>
            <Plus className="w-4 h-4 mr-2" />
            {t("Add Service")}
          </Button>
        }
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => !submitting && setIsModalOpen(false)}
        title={editingService ? t("Edit Service") : t("Add New Service")}
        description={t("Configure service details and pricing")}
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
              ) : editingService ? (
                t("Update Service")
              ) : (
                t("Create Service")
              )}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">{t("Service Name *")}</Label>
            <Input
              id="name"
              value={formData.name || ""}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              disabled={submitting}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">{t("Description")}</Label>
            <Textarea
              id="description"
              value={formData.description || ""}
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              rows={3}
              disabled={submitting}
            />
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="price">{t("Price ($) *")}</Label>
              <Input
                id="price"
                type="number"
                step="0.01"
                value={formData.price || ""}
                onChange={(e) =>
                  setFormData({ ...formData, price: parseFloat(e.target.value) })
                }
                required
                disabled={submitting}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="duration">{t("Duration (min) *")}</Label>
              <Input
                id="duration"
                type="number"
                value={formData.duration || ""}
                onChange={(e) =>
                  setFormData({ ...formData, duration: parseInt(e.target.value) })
                }
                required
                disabled={submitting}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="category">{t("Category *")}</Label>
              <Input
                id="category"
                value={formData.category || ""}
                onChange={(e) =>
                  setFormData({ ...formData, category: e.target.value })
                }
                required
                disabled={submitting}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t("Assign Staff")}</Label>
            <div className="flex flex-wrap gap-2 p-3 border rounded-lg min-h-[60px]">
              {employees.length === 0 ? (
                <span className="text-sm text-muted-foreground">
                  {t("No employees available")}
                </span>
              ) : (
                employees.map((emp) => (
                  <Badge
                    key={emp.id}
                    variant={
                      formData.employeeIds?.includes(emp.id || "")
                        ? "default"
                        : "outline"
                    }
                    className="cursor-pointer"
                    onClick={() => !submitting && toggleEmployeeAssignment(emp.id || "")}
                  >
                    {emp.name}
                  </Badge>
                ))
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="active"
              checked={formData.active ?? true}
              onChange={(e) =>
                setFormData({ ...formData, active: e.target.checked })
              }
              className="w-4 h-4 rounded border-border"
              disabled={submitting}
            />
            <Label htmlFor="active" className="cursor-pointer">
              {t("Service is active")}
            </Label>
          </div>
        </form>
      </Modal>
    </div>
  );
}

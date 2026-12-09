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

export function EmployeesSupabase() {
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
      label: "Employee",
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
      label: "Role",
      sortable: true,
      render: (employee) => (
        <Badge variant="outline" className="capitalize">
          {employee.role}
        </Badge>
      ),
    },
    {
      key: "serviceIds",
      label: "Assigned Services",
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
              <span className="text-xs text-muted-foreground">No services</span>
            )}
          </div>
        );
      },
    },
    {
      key: "appointmentsCount",
      label: "Appointments",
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
      label: "Rating",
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
      label: "Commission",
      render: (employee) => (
        <div className="text-xs text-muted-foreground">
          <div>Svc: <span className="font-medium text-foreground">{employee.commissionRateServices || 0}%</span></div>
          <div>Prod: <span className="font-medium text-foreground">{employee.commissionRateProducts || 0}%</span></div>
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (employee) => {
        const statusConfig = {
          active: "bg-green-500/10 text-green-600 border-green-500/20",
          "on-leave": "bg-yellow-500/10 text-yellow-600 border-yellow-500/20",
          inactive: "bg-gray-500/10 text-gray-600 border-gray-500/20",
        };
        return (
          <Badge variant="outline" className={statusConfig[employee.status]}>
            {employee.status}
          </Badge>
        );
      },
    },
    {
      key: "actions",
      label: "Actions",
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
    if (!confirm(`Are you sure you want to remove "${employee.name}"?`)) return;

    try {
      await employeesService.deleteEmployee(employee.id!);
      showToast("Employee removed successfully", "success");
    } catch (error) {
      console.error("Error deleting employee:", error);
      showToast("Failed to remove employee", "error");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      if (editingEmployee) {
        await employeesService.updateEmployee(editingEmployee.id!, formData);
        showToast("Employee updated successfully", "success");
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
        });
        showToast("Employee added successfully", "success");
      }
      setIsModalOpen(false);
      setEditingEmployee(null);
      setFormData({});
    } catch (error) {
      console.error("Error saving employee:", error);
      showToast("Failed to save employee", "error");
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
        <h1 className="text-3xl font-bold text-foreground">Employees</h1>
        <p className="text-muted-foreground mt-1">
          Manage your team, roles, and performance
        </p>
      </div>

      <DataTable
        data={employees}
        columns={columns}
        searchPlaceholder="Search employees..."
        actions={
          <Button onClick={openAddModal}>
            <Plus className="w-4 h-4 mr-2" />
            Add Employee
          </Button>
        }
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => !submitting && setIsModalOpen(false)}
        title={editingEmployee ? "Edit Employee" : "Add New Employee"}
        description="Manage employee details and role"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setIsModalOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : editingEmployee ? (
                "Update Employee"
              ) : (
                "Create Employee"
              )}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Full Name *</Label>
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
              <Label htmlFor="email">Email *</Label>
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
              <Label htmlFor="phone">Phone *</Label>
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
              <Label htmlFor="role">Role *</Label>
              <Select
                value={formData.role || ""}
                onValueChange={(value: Employee["role"]) =>
                  setFormData({ ...formData, role: value })
                }
                disabled={submitting}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((role) => (
                    <SelectItem key={role} value={role} className="capitalize">
                      {role}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="hireDate">Hire Date</Label>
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
            <Label htmlFor="status">Status</Label>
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
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="on-leave">On Leave</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="baseSalary">Base Salary (monthly)</Label>
              <Input id="baseSalary" type="number" min="0" step="0.01" value={formData.baseSalary ?? 0} onChange={(e) => setFormData({ ...formData, baseSalary: parseFloat(e.target.value) || 0 })} disabled={submitting} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="commissionRateServices">Service Commission %</Label>
              <Input id="commissionRateServices" type="number" min="0" max="100" step="0.01" value={formData.commissionRateServices ?? 0} onChange={(e) => setFormData({ ...formData, commissionRateServices: parseFloat(e.target.value) || 0 })} disabled={submitting} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="commissionRateProducts">Product Commission %</Label>
              <Input id="commissionRateProducts" type="number" min="0" max="100" step="0.01" value={formData.commissionRateProducts ?? 0} onChange={(e) => setFormData({ ...formData, commissionRateProducts: parseFloat(e.target.value) || 0 })} disabled={submitting} />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Assign Services</Label>
            <div className="flex flex-wrap gap-2 p-3 border rounded-lg min-h-[60px]">
              {services.length === 0 ? (
                <span className="text-sm text-muted-foreground">
                  No services available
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
            <Label htmlFor="specialties">Specialties (comma-separated)</Label>
            <Input
              id="specialties"
              value={formData.specialties?.join(", ") || ""}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  specialties: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                })
              }
              placeholder="e.g., Hair Coloring, Styling"
              disabled={submitting}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}

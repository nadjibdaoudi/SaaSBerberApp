import { useState } from "react";
import { DataTable, Column } from "./ui/data-table";
import { Modal } from "./ui/modal";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Plus, Edit, Trash2, UserCog, Mail, Phone, Calendar, Award } from "lucide-react";

interface Employee {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: "Manager" | "Stylist" | "Technician" | "Receptionist";
  hireDate: string;
  status: "active" | "on-leave" | "inactive";
  specialties: string[];
  appointmentsCount: number;
  rating: number;
}

export function Employees() {
  const [employees, setEmployees] = useState<Employee[]>([
    {
      id: "1",
      name: "Sarah Johnson",
      email: "sarah.j@company.com",
      phone: "+1 (555) 111-2222",
      role: "Stylist",
      hireDate: "2022-03-15",
      status: "active",
      specialties: ["Hair Coloring", "Styling"],
      appointmentsCount: 156,
      rating: 4.9,
    },
    {
      id: "2",
      name: "Mike Davis",
      email: "mike.d@company.com",
      phone: "+1 (555) 222-3333",
      role: "Manager",
      hireDate: "2021-01-10",
      status: "active",
      specialties: ["Management", "Customer Service"],
      appointmentsCount: 89,
      rating: 4.8,
    },
    {
      id: "3",
      name: "Emma Wilson",
      email: "emma.w@company.com",
      phone: "+1 (555) 333-4444",
      role: "Technician",
      hireDate: "2023-06-20",
      status: "active",
      specialties: ["Manicure", "Pedicure"],
      appointmentsCount: 234,
      rating: 5.0,
    },
    {
      id: "4",
      name: "Lisa Brown",
      email: "lisa.b@company.com",
      phone: "+1 (555) 444-5555",
      role: "Stylist",
      hireDate: "2022-11-05",
      status: "on-leave",
      specialties: ["Facial", "Skincare"],
      appointmentsCount: 123,
      rating: 4.7,
    },
    {
      id: "5",
      name: "John Smith",
      email: "john.s@company.com",
      phone: "+1 (555) 555-6666",
      role: "Receptionist",
      hireDate: "2023-09-01",
      status: "active",
      specialties: ["Reception", "Scheduling"],
      appointmentsCount: 0,
      rating: 4.5,
    },
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [formData, setFormData] = useState<Partial<Employee>>({});

  const roles = ["Manager", "Stylist", "Technician", "Receptionist"];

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
        <Badge variant="outline">{employee.role}</Badge>
      ),
    },
    {
      key: "specialties",
      label: "Specialties",
      render: (employee) => (
        <div className="flex flex-wrap gap-1">
          {employee.specialties.slice(0, 2).map((spec, idx) => (
            <Badge key={idx} variant="secondary" className="text-xs">
              {spec}
            </Badge>
          ))}
          {employee.specialties.length > 2 && (
            <Badge variant="secondary" className="text-xs">
              +{employee.specialties.length - 2}
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: "appointmentsCount",
      label: "Appointments",
      sortable: true,
      render: (employee) => (
        <div className="flex items-center gap-1">
          <Calendar className="w-4 h-4 text-muted-foreground" />
          <span className="font-medium">{employee.appointmentsCount}</span>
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
          <span className="font-medium">{employee.rating.toFixed(1)}</span>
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
              handleDelete(employee.id);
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
    setFormData(employee);
    setIsModalOpen(true);
  };

  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to remove this employee?")) {
      setEmployees(employees.filter((e) => e.id !== id));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingEmployee) {
      setEmployees(
        employees.map((e) =>
          e.id === editingEmployee.id ? { ...e, ...formData } as Employee : e
        )
      );
    } else {
      const newEmployee: Employee = {
        id: Date.now().toString(),
        name: formData.name || "",
        email: formData.email || "",
        phone: formData.phone || "",
        role: formData.role || "Receptionist",
        hireDate: formData.hireDate || new Date().toISOString().split("T")[0],
        status: "active",
        specialties: formData.specialties || [],
        appointmentsCount: 0,
        rating: 5.0,
      };
      setEmployees([...employees, newEmployee]);
    }
    setIsModalOpen(false);
    setEditingEmployee(null);
    setFormData({});
  };

  const openAddModal = () => {
    setEditingEmployee(null);
    setFormData({ specialties: [] });
    setIsModalOpen(true);
  };

  return (
    <div className="space-y-6">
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
        onClose={() => setIsModalOpen(false)}
        title={editingEmployee ? "Edit Employee" : "Add New Employee"}
        description="Manage employee details and role"
        footer={
          <>
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmit}>
              {editingEmployee ? "Update" : "Create"} Employee
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Full Name</Label>
            <Input
              id="name"
              value={formData.name || ""}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={formData.email || ""}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                type="tel"
                value={formData.phone || ""}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="role">Role</Label>
              <Select
                value={formData.role || ""}
                onValueChange={(value: any) => setFormData({ ...formData, role: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((role) => (
                    <SelectItem key={role} value={role}>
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
                value={formData.hireDate || ""}
                onChange={(e) => setFormData({ ...formData, hireDate: e.target.value })}
                required
              />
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
                  specialties: e.target.value.split(",").map((s) => s.trim()),
                })
              }
              placeholder="e.g., Hair Coloring, Styling"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}

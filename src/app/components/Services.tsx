import { useState } from "react";
import { DataTable, Column } from "./ui/data-table";
import { Modal } from "./ui/modal";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { Textarea } from "./ui/textarea";
import { Plus, Edit, Trash2, Briefcase, Clock } from "lucide-react";

interface Service {
  id: string;
  name: string;
  description: string;
  price: number;
  duration: number; // in minutes
  category: string;
  employees: string[];
  active: boolean;
}

export function Services() {
  const [services, setServices] = useState<Service[]>([
    {
      id: "1",
      name: "Haircut & Styling",
      description: "Professional haircut with styling consultation",
      price: 45.0,
      duration: 60,
      category: "Hair",
      employees: ["Sarah Johnson", "Mike Davis"],
      active: true,
    },
    {
      id: "2",
      name: "Hair Coloring",
      description: "Full hair coloring service with premium products",
      price: 120.0,
      duration: 120,
      category: "Hair",
      employees: ["Sarah Johnson"],
      active: true,
    },
    {
      id: "3",
      name: "Manicure",
      description: "Classic manicure with polish",
      price: 35.0,
      duration: 45,
      category: "Nails",
      employees: ["Emma Wilson"],
      active: true,
    },
    {
      id: "4",
      name: "Facial Treatment",
      description: "Deep cleansing facial with moisturizing",
      price: 80.0,
      duration: 90,
      category: "Skincare",
      employees: ["Lisa Brown"],
      active: true,
    },
    {
      id: "5",
      name: "Massage Therapy",
      description: "Relaxing full body massage",
      price: 95.0,
      duration: 60,
      category: "Wellness",
      employees: ["John Smith"],
      active: false,
    },
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [formData, setFormData] = useState<Partial<Service>>({});

  const categories = ["Hair", "Nails", "Skincare", "Wellness", "Spa"];
  const availableEmployees = [
    "Sarah Johnson",
    "Mike Davis",
    "Emma Wilson",
    "Lisa Brown",
    "John Smith",
  ];

  const columns: Column<Service>[] = [
    {
      key: "name",
      label: "Service Name",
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
      label: "Category",
      sortable: true,
      render: (service) => <Badge variant="outline">{service.category}</Badge>,
    },
    {
      key: "price",
      label: "Price",
      sortable: true,
      render: (service) => (
        <span className="font-medium">${service.price.toFixed(2)}</span>
      ),
    },
    {
      key: "duration",
      label: "Duration",
      sortable: true,
      render: (service) => (
        <div className="flex items-center gap-1">
          <Clock className="w-4 h-4 text-muted-foreground" />
          <span>{service.duration} min</span>
        </div>
      ),
    },
    {
      key: "employees",
      label: "Assigned Staff",
      render: (service) => (
        <div className="flex flex-wrap gap-1">
          {service.employees.slice(0, 2).map((emp, idx) => (
            <Badge key={idx} variant="secondary" className="text-xs">
              {emp}
            </Badge>
          ))}
          {service.employees.length > 2 && (
            <Badge variant="secondary" className="text-xs">
              +{service.employees.length - 2}
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: "active",
      label: "Status",
      render: (service) => (
        <Badge
          variant="outline"
          className={
            service.active
              ? "bg-green-500/10 text-green-600 border-green-500/20"
              : "bg-gray-500/10 text-gray-600 border-gray-500/20"
          }
        >
          {service.active ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    {
      key: "actions",
      label: "Actions",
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
              handleDelete(service.id);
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

  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this service?")) {
      setServices(services.filter((s) => s.id !== id));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingService) {
      setServices(
        services.map((s) =>
          s.id === editingService.id ? { ...s, ...formData } as Service : s
        )
      );
    } else {
      const newService: Service = {
        id: Date.now().toString(),
        name: formData.name || "",
        description: formData.description || "",
        price: formData.price || 0,
        duration: formData.duration || 30,
        category: formData.category || "",
        employees: formData.employees || [],
        active: formData.active ?? true,
      };
      setServices([...services, newService]);
    }
    setIsModalOpen(false);
    setEditingService(null);
    setFormData({});
  };

  const openAddModal = () => {
    setEditingService(null);
    setFormData({ active: true, employees: [] });
    setIsModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Services</h1>
        <p className="text-muted-foreground mt-1">
          Manage your service offerings, pricing, and staff assignments
        </p>
      </div>

      <DataTable
        data={services}
        columns={columns}
        searchPlaceholder="Search services..."
        actions={
          <Button onClick={openAddModal}>
            <Plus className="w-4 h-4 mr-2" />
            Add Service
          </Button>
        }
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingService ? "Edit Service" : "Add New Service"}
        description="Configure service details and pricing"
        footer={
          <>
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmit}>
              {editingService ? "Update" : "Create"} Service
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Service Name</Label>
            <Input
              id="name"
              value={formData.name || ""}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description || ""}
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              rows={3}
            />
          </div>

          <div className="grid grid-cols-3 gap-4">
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
            <div className="space-y-2">
              <Label htmlFor="category">Category</Label>
              <Input
                id="category"
                value={formData.category || ""}
                onChange={(e) =>
                  setFormData({ ...formData, category: e.target.value })
                }
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Assigned Staff</Label>
            <div className="flex flex-wrap gap-2">
              {availableEmployees.map((emp) => (
                <Badge
                  key={emp}
                  variant={
                    formData.employees?.includes(emp) ? "default" : "outline"
                  }
                  className="cursor-pointer"
                  onClick={() => {
                    const current = formData.employees || [];
                    setFormData({
                      ...formData,
                      employees: current.includes(emp)
                        ? current.filter((e) => e !== emp)
                        : [...current, emp],
                    });
                  }}
                >
                  {emp}
                </Badge>
              ))}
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
            />
            <Label htmlFor="active" className="cursor-pointer">
              Service is active
            </Label>
          </div>
        </form>
      </Modal>
    </div>
  );
}

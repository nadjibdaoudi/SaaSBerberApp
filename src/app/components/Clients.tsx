import { useState } from "react";
import { DataTable, Column } from "./ui/data-table";
import { Modal } from "./ui/modal";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Plus, Edit, Trash2, User, Mail, Phone, MapPin, Calendar, DollarSign } from "lucide-react";

interface Client {
  id: string;
  name: string;
  email: string;
  phone: string;
  address?: string;
  joinDate: string;
  totalSpent: number;
  appointmentsCount: number;
  lastVisit?: string;
  status: "active" | "inactive" | "vip";
}

export function Clients() {
  const [clients, setClients] = useState<Client[]>([
    {
      id: "1",
      name: "Sarah Johnson",
      email: "sarah.j@email.com",
      phone: "+1 (555) 123-4567",
      address: "123 Main St, New York, NY 10001",
      joinDate: "2024-01-15",
      totalSpent: 1250.5,
      appointmentsCount: 12,
      lastVisit: "2024-05-01",
      status: "vip",
    },
    {
      id: "2",
      name: "Michael Brown",
      email: "m.brown@email.com",
      phone: "+1 (555) 234-5678",
      joinDate: "2024-02-20",
      totalSpent: 450.0,
      appointmentsCount: 5,
      lastVisit: "2024-04-28",
      status: "active",
    },
    {
      id: "3",
      name: "Emma Wilson",
      email: "emma.w@email.com",
      phone: "+1 (555) 345-6789",
      address: "456 Oak Ave, Brooklyn, NY 11201",
      joinDate: "2023-11-10",
      totalSpent: 2100.75,
      appointmentsCount: 24,
      lastVisit: "2024-04-30",
      status: "vip",
    },
    {
      id: "4",
      name: "James Davis",
      email: "james.d@email.com",
      phone: "+1 (555) 456-7890",
      joinDate: "2024-03-05",
      totalSpent: 180.0,
      appointmentsCount: 2,
      lastVisit: "2024-03-22",
      status: "active",
    },
    {
      id: "5",
      name: "Lisa Anderson",
      email: "lisa.a@email.com",
      phone: "+1 (555) 567-8901",
      joinDate: "2023-08-15",
      totalSpent: 75.0,
      appointmentsCount: 1,
      lastVisit: "2023-08-20",
      status: "inactive",
    },
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [formData, setFormData] = useState<Partial<Client>>({});

  const columns: Column<Client>[] = [
    {
      key: "name",
      label: "Client",
      sortable: true,
      render: (client) => (
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
            <User className="w-5 h-5 text-primary" />
          </div>
          <div>
            <div className="font-medium">{client.name}</div>
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <Mail className="w-3 h-3" />
              {client.email}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "phone",
      label: "Contact",
      render: (client) => (
        <div className="flex items-center gap-1 text-sm">
          <Phone className="w-4 h-4 text-muted-foreground" />
          {client.phone}
        </div>
      ),
    },
    {
      key: "appointmentsCount",
      label: "Appointments",
      sortable: true,
      render: (client) => (
        <div className="flex items-center gap-1">
          <Calendar className="w-4 h-4 text-muted-foreground" />
          <span className="font-medium">{client.appointmentsCount}</span>
        </div>
      ),
    },
    {
      key: "totalSpent",
      label: "Total Spent",
      sortable: true,
      render: (client) => (
        <div className="flex items-center gap-1">
          <DollarSign className="w-4 h-4 text-muted-foreground" />
          <span className="font-medium">${client.totalSpent.toFixed(2)}</span>
        </div>
      ),
    },
    {
      key: "lastVisit",
      label: "Last Visit",
      sortable: true,
      render: (client) => (
        <span className="text-sm">{client.lastVisit || "Never"}</span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (client) => {
        const statusConfig = {
          vip: "bg-purple-500/10 text-purple-600 border-purple-500/20",
          active: "bg-green-500/10 text-green-600 border-green-500/20",
          inactive: "bg-gray-500/10 text-gray-600 border-gray-500/20",
        };
        return (
          <Badge variant="outline" className={statusConfig[client.status]}>
            {client.status.toUpperCase()}
          </Badge>
        );
      },
    },
    {
      key: "actions",
      label: "Actions",
      render: (client) => (
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              handleEdit(client);
            }}
          >
            <Edit className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(client.id);
            }}
          >
            <Trash2 className="w-4 h-4 text-red-600" />
          </Button>
        </div>
      ),
    },
  ];

  const handleEdit = (client: Client) => {
    setEditingClient(client);
    setFormData(client);
    setIsModalOpen(true);
  };

  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this client?")) {
      setClients(clients.filter((c) => c.id !== id));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingClient) {
      setClients(
        clients.map((c) =>
          c.id === editingClient.id ? { ...c, ...formData } as Client : c
        )
      );
    } else {
      const newClient: Client = {
        id: Date.now().toString(),
        name: formData.name || "",
        email: formData.email || "",
        phone: formData.phone || "",
        address: formData.address,
        joinDate: new Date().toISOString().split("T")[0],
        totalSpent: 0,
        appointmentsCount: 0,
        status: "active",
      };
      setClients([...clients, newClient]);
    }
    setIsModalOpen(false);
    setEditingClient(null);
    setFormData({});
  };

  const openAddModal = () => {
    setEditingClient(null);
    setFormData({});
    setIsModalOpen(true);
  };

  // Calculate stats
  const stats = {
    total: clients.length,
    active: clients.filter((c) => c.status === "active").length,
    vip: clients.filter((c) => c.status === "vip").length,
    totalRevenue: clients.reduce((sum, c) => sum + c.totalSpent, 0),
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Clients</h1>
        <p className="text-muted-foreground mt-1">
          Manage your customer database and track their activity
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Clients</p>
                <p className="text-2xl font-bold">{stats.total}</p>
              </div>
              <User className="w-8 h-8 text-primary opacity-20" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Active</p>
                <p className="text-2xl font-bold">{stats.active}</p>
              </div>
              <div className="w-8 h-8 rounded-full bg-green-500/20" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">VIP Clients</p>
                <p className="text-2xl font-bold">{stats.vip}</p>
              </div>
              <div className="w-8 h-8 rounded-full bg-purple-500/20" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Revenue</p>
                <p className="text-2xl font-bold">${stats.totalRevenue.toFixed(0)}</p>
              </div>
              <DollarSign className="w-8 h-8 text-primary opacity-20" />
            </div>
          </CardContent>
        </Card>
      </div>

      <DataTable
        data={clients}
        columns={columns}
        searchPlaceholder="Search clients..."
        onRowClick={(client) => setSelectedClient(client)}
        actions={
          <Button onClick={openAddModal}>
            <Plus className="w-4 h-4 mr-2" />
            Add Client
          </Button>
        }
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingClient ? "Edit Client" : "Add New Client"}
        description="Update client information"
        footer={
          <>
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmit}>
              {editingClient ? "Update" : "Create"} Client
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

          <div className="space-y-2">
            <Label htmlFor="address">Address (Optional)</Label>
            <Input
              id="address"
              value={formData.address || ""}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}

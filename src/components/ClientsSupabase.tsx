import { useState, useEffect } from "react";
import { DataTable, Column } from "../app/components/ui/data-table";
import { Modal } from "../app/components/ui/modal";
import { Button } from "../app/components/ui/button";
import { Input } from "../app/components/ui/input";
import { Label } from "../app/components/ui/label";
import { Badge } from "../app/components/ui/badge";
import { Card, CardContent } from "../app/components/ui/card";
import { Plus, Edit, Trash2, User, Mail, Phone, DollarSign, Calendar, Loader2, ArrowLeft } from "lucide-react";
import { clientsService, Client } from "../services/supabase/clients.service";
import { appointmentsService, Appointment } from "../services/supabase/appointments.service";
import { useToast } from "../hooks/useToast";
import { ToastContainer } from "./ToastContainer";
import { useI18n } from "../i18n";

export function ClientsSupabase() {
  const { t } = useI18n();
  const clientStatusLabel: Record<string, string> = {
    vip: "VIP",
    active: "Active",
    inactive: "Inactive",
  };
  const appointmentStatusLabel: Record<string, string> = {
    pending: "Pending",
    confirmed: "Confirmed",
    completed: "Completed",
    cancelled: "Cancelled",
  };
  const [clients, setClients] = useState<Client[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [formData, setFormData] = useState<Partial<Client>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [clientAppointments, setClientAppointments] = useState<Appointment[]>([]);

  const { toasts, showToast, removeToast } = useToast();

  useEffect(() => {
    setLoading(true);
    const unsubscribe = clientsService.subscribeToClients((data, error) => {
      if (error) {
        console.error("Failed to load clients:", error);
        showToast(error.message, "error");
        setLoading(false);
        return;
      }
      setClients(data);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Load client appointments when viewing details
  useEffect(() => {
    if (selectedClient?.id) {
      appointmentsService
        .getAppointmentsByClient(selectedClient.id)
        .then(setClientAppointments);
    }
  }, [selectedClient]);

  const columns: Column<Client>[] = [
    {
      key: "name",
      label: t("Client"),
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
      label: t("Contact"),
      render: (client) => (
        <div className="flex items-center gap-1 text-sm">
          <Phone className="w-4 h-4 text-muted-foreground" />
          {client.phone}
        </div>
      ),
    },
    {
      key: "appointmentsCount",
      label: t("Appointments"),
      sortable: true,
      render: (client) => (
        <div className="flex items-center gap-1">
          <Calendar className="w-4 h-4 text-muted-foreground" />
          <span className="font-medium">{client.appointmentsCount || 0}</span>
        </div>
      ),
    },
    {
      key: "totalSpent",
      label: t("Total Spent"),
      sortable: true,
      render: (client) => (
        <div className="flex items-center gap-1">
          <DollarSign className="w-4 h-4 text-muted-foreground" />
          <span className="font-medium">${(client.totalSpent || 0).toFixed(2)}</span>
        </div>
      ),
    },
    {
      key: "lastVisit",
      label: t("Last Visit"),
      sortable: true,
      render: (client) => (
        <span className="text-sm">
          {client.lastVisit
            ? new Date(client.lastVisit).toLocaleDateString()
            : t("Never")}
        </span>
      ),
    },
    {
      key: "status",
      label: t("Status"),
      render: (client) => {
        const statusConfig = {
          vip: "bg-purple-500/10 text-purple-600 border-purple-500/20",
          active: "bg-green-500/10 text-green-600 border-green-500/20",
          inactive: "bg-gray-500/10 text-gray-600 border-gray-500/20",
        };
        return (
          <Badge variant="outline" className={statusConfig[client.status]}>
            {t(clientStatusLabel[client.status] || client.status).toUpperCase()}
          </Badge>
        );
      },
    },
    {
      key: "actions",
      label: t("Actions"),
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
              handleDelete(client);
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

  const handleDelete = async (client: Client) => {
    if (!confirm(t('Are you sure you want to delete "{name}"?', { name: client.name }))) return;

    try {
      await clientsService.deleteClient(client.id!);
      showToast(t("Client deleted successfully"), "success");
    } catch (error) {
      console.error("Error deleting client:", error);
      showToast(t("Failed to delete client"), "error");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      if (editingClient) {
        await clientsService.updateClient(editingClient.id!, formData);
        showToast(t("Client updated successfully"), "success");
      } else {
        await clientsService.addClient({
          name: formData.name || "",
          email: formData.email || "",
          phone: formData.phone || "",
          address: formData.address,
          status: formData.status || "active",
          totalSpent: 0,
          appointmentsCount: 0,
          joinDate: new Date(),
          notes: formData.notes,
        });
        showToast(t("Client created successfully"), "success");
      }
      setIsModalOpen(false);
      setEditingClient(null);
      setFormData({});
    } catch (error) {
      console.error("Error saving client:", error);
      const message = String((error as { message?: string })?.message || "");
      showToast(
        message.includes("clients_shop_phone_digits_key")
          ? t("A client with this phone number already exists")
          : t("Failed to save client"),
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openAddModal = () => {
    setEditingClient(null);
    setFormData({ status: "active" });
    setIsModalOpen(true);
  };

  // Calculate stats
  const stats = {
    total: clients.length,
    active: clients.filter((c) => c.status === "active").length,
    vip: clients.filter((c) => c.status === "vip").length,
    totalRevenue: clients.reduce((sum, c) => sum + (c.totalSpent || 0), 0),
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  // Client Details View
  if (selectedClient) {
    return (
      <div className="space-y-6">
        <ToastContainer toasts={toasts} onRemove={removeToast} />

        <div className="flex items-center gap-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSelectedClient(null)}
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            {t("Back to Clients")}
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-foreground">{selectedClient.name}</h1>
            <p className="text-muted-foreground mt-1">{t("Client Details & History")}</p>
          </div>
        </div>

        {/* Client Info Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">{t("Total Spent")}</p>
              <p className="text-2xl font-bold">${(selectedClient.totalSpent || 0).toFixed(2)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">{t("Appointments")}</p>
              <p className="text-2xl font-bold">{selectedClient.appointmentsCount || 0}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">{t("Status")}</p>
              <Badge variant="outline" className="mt-2">{t(clientStatusLabel[selectedClient.status] || selectedClient.status).toUpperCase()}</Badge>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">{t("Last Visit")}</p>
              <p className="text-sm font-medium mt-2">
                {selectedClient.lastVisit
                  ? new Date(selectedClient.lastVisit).toLocaleDateString()
                  : t("Never")}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Contact Information */}
        <Card>
          <CardContent className="p-6">
            <h3 className="font-semibold mb-4">{t("Contact Information")}</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">{t("Email")}</p>
                <p className="font-medium">{selectedClient.email}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{t("Phone")}</p>
                <p className="font-medium">{selectedClient.phone}</p>
              </div>
              {selectedClient.address && (
                <div className="col-span-2">
                  <p className="text-sm text-muted-foreground">{t("Address")}</p>
                  <p className="font-medium">{selectedClient.address}</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Appointment History */}
        <Card>
          <CardContent className="p-6">
            <h3 className="font-semibold mb-4">{t("Appointment History")}</h3>
            {clientAppointments.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">{t("No appointments yet")}</p>
            ) : (
              <div className="space-y-3">
                {clientAppointments.map((apt) => (
                  <div
                    key={apt.id}
                    className="flex items-center justify-between p-3 border rounded-lg"
                  >
                    <div>
                      <p className="font-medium">{apt.serviceName || t("Service")}</p>
                      <p className="text-sm text-muted-foreground">
                        {t("{date} at {time}", {
                          date: apt.date ? new Date(apt.date).toLocaleDateString() : "",
                          time: apt.time,
                        })}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium">${apt.price.toFixed(2)}</p>
                      <Badge variant="outline" className="text-xs">
                        {t(appointmentStatusLabel[apt.status] || apt.status)}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // Main Clients List View
  return (
    <div className="space-y-6">
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      <div>
        <h1 className="text-3xl font-bold text-foreground">{t("Clients")}</h1>
        <p className="text-muted-foreground mt-1">
          {t("Manage your customer database and track their activity")}
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">{t("Total Clients")}</p>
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
                <p className="text-sm text-muted-foreground">{t("Active")}</p>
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
                <p className="text-sm text-muted-foreground">{t("VIP Clients")}</p>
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
                <p className="text-sm text-muted-foreground">{t("Total Revenue")}</p>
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
        searchPlaceholder={t("Search clients...")}
        onRowClick={(client) => setSelectedClient(client)}
        actions={
          <Button onClick={openAddModal}>
            <Plus className="w-4 h-4 mr-2" />
            {t("Add Client")}
          </Button>
        }
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => !submitting && setIsModalOpen(false)}
        title={editingClient ? t("Edit Client") : t("Add New Client")}
        description={t("Update client information")}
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
              ) : editingClient ? (
                t("Update Client")
              ) : (
                t("Create Client")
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

          <div className="space-y-2">
            <Label htmlFor="address">{t("Address (Optional)")}</Label>
            <Input
              id="address"
              value={formData.address || ""}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              disabled={submitting}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="status">{t("Status")}</Label>
            <select
              id="status"
              value={formData.status || "active"}
              onChange={(e) =>
                setFormData({ ...formData, status: e.target.value as Client["status"] })
              }
              className="w-full px-3 py-2 border rounded-md"
              disabled={submitting}
            >
              <option value="active">{t("Active")}</option>
              <option value="inactive">{t("Inactive")}</option>
              <option value="vip">{t("VIP")}</option>
            </select>
          </div>
        </form>
      </Modal>
    </div>
  );
}

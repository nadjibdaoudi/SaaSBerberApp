import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { DataTable, Column } from "./ui/data-table";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Plus, Search, Edit, Trash2, Tag, Gift, Percent } from "lucide-react";
import { offersService, Offer } from "../../services/supabase/offers.service";
import { Modal } from "./ui/modal";
import { Switch } from "./ui/switch";
import { Label } from "./ui/label";
import { useToast } from "../../hooks/useToast";
import { ToastContainer } from "../../components/ToastContainer";
import { useShopContext } from "../../contexts/ShopContext";

export function Offers() {
  const { shop } = useShopContext();
  const [offers, setOffers] = useState<Offer[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState<Offer | null>(null);
  const [formData, setFormData] = useState<Partial<Offer>>({});
  const [saving, setSaving] = useState(false);
  const { toasts, showToast, removeToast } = useToast();

  const currency = shop?.currency || "DZD";
  const formatMoney = (value: number) =>
    new Intl.NumberFormat("en-DZ", { style: "currency", currency }).format(value);

  useEffect(() => {
    const unsubscribe = offersService.subscribeToOffers((data, error) => {
      if (error) {
        console.error("Failed to load offers:", error);
        showToast(error.message, "error");
        return;
      }
      setOffers(data);
    });
    return () => unsubscribe();
  }, [showToast]);

  const filteredOffers = useMemo(() => {
    return offers.filter(o => 
      o.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
      o.description.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [offers, searchQuery]);

  const activeOffersCount = offers.filter(o => o.active).length;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const name = formData.name?.trim();
    if (!name) {
      showToast("Offer name is required", "warning");
      return;
    }
    if ((formData.value ?? 0) < 0) {
      showToast("Offer value cannot be negative", "warning");
      return;
    }
    if (formData.valueType === "percentage" && (formData.value ?? 0) > 100) {
      showToast("A percentage offer cannot exceed 100%", "warning");
      return;
    }
    if (formData.endDate && formData.startDate && formData.endDate < formData.startDate) {
      showToast("The end date must be after the start date", "warning");
      return;
    }

    const payload: Partial<Offer> = {
      name,
      description: formData.description?.trim() || "",
      type: formData.type || "discount",
      value: formData.value ?? 0,
      valueType: formData.valueType || "percentage",
      startDate: formData.startDate || new Date(),
      endDate: formData.endDate,
      active: formData.active ?? true,
    };

    try {
      setSaving(true);
      if (editingOffer && editingOffer.id) {
        await offersService.updateOffer(editingOffer.id, payload);
        showToast("Offer updated successfully", "success");
      } else {
        await offersService.addOffer(payload as Omit<Offer, "id">);
        showToast("Offer created successfully", "success");
      }
      setIsModalOpen(false);
      setEditingOffer(null);
      setFormData({});
    } catch (error: any) {
      console.error("Failed to save offer:", error);
      showToast(error.message || "Failed to save offer", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this offer?")) return;

    try {
      await offersService.deleteOffer(id);
      showToast("Offer deleted successfully", "success");
    } catch (error: any) {
      console.error("Failed to delete offer:", error);
      showToast(error.message || "Failed to delete offer", "error");
    }
  };

  const toggleActive = async (id: string, current: boolean) => {
    try {
      await offersService.updateOffer(id, { active: !current });
      showToast(!current ? "Offer activated" : "Offer paused", "success");
    } catch (error: any) {
      console.error("Failed to toggle offer:", error);
      showToast(error.message || "Failed to update offer", "error");
    }
  };

  const columns: Column<Offer>[] = [
    {
      label: "Offer Name",
      key: "name",
      render: (item) => (
        <div>
          <div className="font-medium">{item.name}</div>
          <div className="text-xs text-muted-foreground line-clamp-1">{item.description}</div>
        </div>
      ),
    },
    {
      label: "Type",
      key: "type",
      render: (item) => (
        <Badge variant="outline" className="capitalize">
          {item.type === 'discount' && <Percent className="mr-1 h-3 w-3" />}
          {item.type === 'package' && <Gift className="mr-1 h-3 w-3" />}
          {item.type === 'loyalty' && <Tag className="mr-1 h-3 w-3" />}
          {item.type}
        </Badge>
      ),
    },
    {
      label: "Value",
      key: "value",
      render: (item) => (
        <div className="font-semibold">
          {item.valueType === 'percentage' ? `${item.value}%` : formatMoney(item.value)}
        </div>
      ),
    },
    {
      label: "Status",
      key: "active",
      render: (item) => (
        <div className="flex items-center space-x-2" onClick={(e) => e.stopPropagation()}>
          <Switch 
            checked={item.active} 
            onCheckedChange={() => toggleActive(item.id!, item.active)} 
          />
          <Label className={item.active ? "text-primary" : "text-muted-foreground"}>
            {item.active ? "Active" : "Inactive"}
          </Label>
        </div>
      ),
    },
    {
      label: "Actions",
      key: "id",
      render: (item) => (
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setEditingOffer(item);
              setFormData(item);
              setIsModalOpen(true);
            }}
          >
            <Edit className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="text-destructive hover:text-destructive hover:bg-destructive/10"
            onClick={() => handleDelete(item.id!)}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Offers & Loyalty</h1>
          <p className="text-muted-foreground mt-1">Manage promotions, packages, and loyalty programs.</p>
        </div>
        <Button onClick={() => {
          setEditingOffer(null);
          setFormData({ active: true, type: 'discount', valueType: 'percentage', startDate: new Date() });
          setIsModalOpen(true);
        }}>
          <Plus className="mr-2 h-4 w-4" /> Create Offer
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Offers</CardTitle>
            <Tag className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeOffersCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Currently running</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <CardTitle>All Offers</CardTitle>
            <div className="relative w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search offers..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <DataTable columns={columns} data={filteredOffers} />
        </CardContent>
      </Card>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingOffer ? "Edit Offer" : "Create Offer"}
      >
        <form onSubmit={handleSave} className="space-y-4 pt-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Name</label>
            <Input
              required
              value={formData.name || ""}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="e.g. Summer Special"
            />
          </div>
          
          <div className="space-y-2">
            <label className="text-sm font-medium">Description</label>
            <Input
              required
              value={formData.description || ""}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Offer Type</label>
              <Select
                value={formData.type || ""}
                onValueChange={(value: any) => setFormData({ ...formData, type: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="discount">Discount</SelectItem>
                  <SelectItem value="package">Package</SelectItem>
                  <SelectItem value="loyalty">Loyalty</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-2">
              <label className="text-sm font-medium">Value Type</label>
              <Select
                value={formData.valueType || ""}
                onValueChange={(value: any) => setFormData({ ...formData, valueType: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="percentage">Percentage (%)</SelectItem>
                  <SelectItem value="fixed">Fixed Amount ({currency})</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          
          <div className="space-y-2">
            <label className="text-sm font-medium">Discount Value</label>
            <Input
              required
              type="number"
              min="0"
              step="any"
              value={formData.value || ""}
              onChange={(e) => setFormData({ ...formData, value: parseFloat(e.target.value) })}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Start Date</label>
              <Input
                required
                type="date"
                value={formData.startDate ? formData.startDate.toISOString().slice(0, 10) : ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    startDate: new Date(`${e.target.value}T00:00:00`),
                  })
                }
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">End Date (Optional)</label>
              <Input
                type="date"
                value={formData.endDate ? formData.endDate.toISOString().slice(0, 10) : ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    endDate: e.target.value
                      ? new Date(`${e.target.value}T00:00:00`)
                      : undefined,
                  })
                }
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="text-sm font-medium">Active</p>
              <p className="text-xs text-muted-foreground">Only active offers are visible to clients.</p>
            </div>
            <Switch
              checked={formData.active ?? true}
              onCheckedChange={(checked) => setFormData({ ...formData, active: checked })}
            />
          </div>

          <div className="flex justify-end gap-2 mt-6">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : editingOffer ? "Save Changes" : "Create Offer"}
            </Button>
          </div>
        </form>
      </Modal>

      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </div>
  );
}

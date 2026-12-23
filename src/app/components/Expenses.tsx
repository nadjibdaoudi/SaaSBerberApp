import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { DataTable, Column } from "./ui/data-table";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { DollarSign, Plus, Search, Calendar as CalendarIcon, TrendingDown, Edit, Trash2 } from "lucide-react";
import { expensesService, Expense } from "../../services/supabase/expenses.service";
import { Modal } from "./ui/modal";
import { useToast } from "../../hooks/useToast";
import { ToastContainer } from "../../components/ToastContainer";
import { useShopContext } from "../../contexts/ShopContext";
import { useI18n } from "../../i18n";

export function Expenses() {
  const { shop } = useShopContext();
  const { t } = useI18n();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [formData, setFormData] = useState<Partial<Expense>>({});
  const [saving, setSaving] = useState(false);
  const { toasts, showToast, removeToast } = useToast();

  const currency = shop?.currency || "DZD";
  const formatMoney = (value: number) =>
    new Intl.NumberFormat("en-DZ", { style: "currency", currency }).format(value);

  useEffect(() => {
    const unsubscribe = expensesService.subscribeToExpenses((data, error) => {
      if (error) {
        console.error("Failed to load expenses:", error);
        showToast(error.message, "error");
        return;
      }
      setExpenses(data);
    });
    return () => unsubscribe();
  }, [showToast]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter(e => 
      e.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
      e.category.toLowerCase().includes(searchQuery.toLowerCase())
    ).sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [expenses, searchQuery]);

  const totalExpenses = expenses.reduce((acc, curr) => acc + curr.amount, 0);

  const categories = ["Utilities", "Supplies", "Facilities", "Marketing", "Salaries", "Other"];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const title = formData.title?.trim();
    if (!title) {
      showToast(t("Expense title is required"), "warning");
      return;
    }
    if ((formData.amount ?? 0) <= 0) {
      showToast(t("Amount must be greater than zero"), "warning");
      return;
    }

    const payload: Partial<Expense> = {
      title,
      category: formData.category?.trim() || "Other",
      amount: formData.amount,
      date: formData.date || new Date(),
      description: formData.description?.trim() || undefined,
    };

    try {
      setSaving(true);
      if (editingExpense && editingExpense.id) {
        await expensesService.updateExpense(editingExpense.id, payload);
        showToast(t("Expense updated successfully"), "success");
      } else {
        await expensesService.addExpense(payload as Omit<Expense, "id">);
        showToast(t("Expense added successfully"), "success");
      }
      setIsModalOpen(false);
      setEditingExpense(null);
      setFormData({});
    } catch (error: any) {
      console.error("Failed to save expense:", error);
      showToast(error.message || t("Failed to save expense"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("Are you sure you want to delete this expense?"))) return;

    try {
      await expensesService.deleteExpense(id);
      showToast(t("Expense deleted successfully"), "success");
    } catch (error: any) {
      console.error("Failed to delete expense:", error);
      showToast(error.message || t("Failed to delete expense"), "error");
    }
  };

  const columns: Column<Expense>[] = [
    {
      label: t("Title"),
      key: "title",
      render: (item) => (
        <div>
          <div className="font-medium">{item.title}</div>
          {item.description && <div className="text-xs text-muted-foreground line-clamp-1">{item.description}</div>}
        </div>
      ),
    },
    {
      label: t("Category"),
      key: "category",
      render: (item) => <Badge variant="secondary">{t(item.category)}</Badge>,
    },
    {
      label: t("Date"),
      key: "date",
      render: (item) => item.date.toLocaleDateString(),
    },
    {
      label: t("Amount"),
      key: "amount",
      render: (item) => <div className="font-semibold">{formatMoney(item.amount)}</div>,
    },
    {
      label: t("Actions"),
      key: "id",
      render: (item) => (
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setEditingExpense(item);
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
          <h1 className="text-3xl font-bold text-foreground">{t("Expenses")}</h1>
          <p className="text-muted-foreground mt-1">{t("Track and manage your business expenses.")}</p>
        </div>
        <Button onClick={() => {
          setEditingExpense(null);
          setFormData({ date: new Date() });
          setIsModalOpen(true);
        }}>
          <Plus className="mr-2 h-4 w-4" /> {t("Add Expense")}
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t("Total Expenses")}</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatMoney(totalExpenses)}</div>
            <p className="text-xs text-muted-foreground mt-1">{t("All time")}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <CardTitle>{t("Expense History")}</CardTitle>
            <div className="relative w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t("Search expenses...")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <DataTable columns={columns} data={filteredExpenses} />
        </CardContent>
      </Card>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingExpense ? t("Edit Expense") : t("Add Expense")}
      >
        <form onSubmit={handleSave} className="space-y-4 pt-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">{t("Title")}</label>
            <Input
              required
              value={formData.title || ""}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder={t("e.g. Monthly Rent")}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("Amount ({currency})", { currency })}</label>
              <Input
                required
                type="number"
                min="0"
                step="0.01"
                value={formData.amount || ""}
                onChange={(e) => setFormData({ ...formData, amount: parseFloat(e.target.value) })}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("Category")}</label>
              <Select
                value={formData.category || ""}
                onValueChange={(value) => setFormData({ ...formData, category: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("Select...")} />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c} value={c}>{t(c)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">{t("Date")}</label>
            <Input
              required
              type="date"
              value={formData.date ? formData.date.toISOString().slice(0, 10) : ""}
              onChange={(e) =>
                setFormData({ ...formData, date: new Date(`${e.target.value}T00:00:00`) })
              }
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">{t("Description (Optional)")}</label>
            <Input
              value={formData.description || ""}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 mt-6">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? t("Saving...") : editingExpense ? t("Save Changes") : t("Add Expense")}
            </Button>
          </div>
        </form>
      </Modal>

      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </div>
  );
}

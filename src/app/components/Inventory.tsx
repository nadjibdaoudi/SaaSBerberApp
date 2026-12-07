import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { DataTable, Column } from "./ui/data-table";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Package, AlertTriangle, ArrowDownToLine, ArrowUpToLine } from "lucide-react";
import { productsService, Product } from "../../services/supabase/products.service";
import { Modal } from "./ui/modal";
import { useToast } from "../../hooks/useToast";
import { ToastContainer } from "../../components/ToastContainer";

export function Inventory() {
  const [products, setProducts] = useState<Product[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [adjustmentAmount, setAdjustmentAmount] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const { toasts, showToast, removeToast } = useToast();

  useEffect(() => {
    const unsubscribe = productsService.subscribeToProducts((data, error) => {
      if (error) {
        console.error("Failed to load inventory:", error);
        showToast(error.message, "error");
        return;
      }
      setProducts(data);
    });
    return () => unsubscribe();
  }, [showToast]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) =>
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [products, searchQuery]);

  const totalItems = products.reduce((acc, p) => acc + p.stock, 0);
  const lowStockCount = products.filter(p => p.stock > 0 && p.stock < 10).length;
  const outOfStockCount = products.filter(p => p.stock === 0).length;

  const handleAdjustStock = async () => {
    if (!selectedProduct?.id) return;
    if (adjustmentAmount === 0) {
      showToast("Enter a non-zero adjustment amount", "warning");
      return;
    }

    const newStock = Math.max(0, selectedProduct.stock + adjustmentAmount);
    const newStatus = newStock === 0 ? "out-of-stock" : newStock < 10 ? "low-stock" : "in-stock";

    try {
      setSaving(true);
      await productsService.updateProduct(selectedProduct.id, {
        stock: newStock,
        status: newStatus,
      });
      showToast(`Stock updated to ${newStock}`, "success");
      setIsAdjustModalOpen(false);
      setSelectedProduct(null);
      setAdjustmentAmount(0);
    } catch (error: any) {
      console.error("Failed to adjust stock:", error);
      showToast(error.message || "Failed to adjust stock", "error");
    } finally {
      setSaving(false);
    }
  };

  const columns: Column<Product>[] = [
    {
      label: "Product",
      key: "name",
      render: (item) => (
        <div>
          <div className="font-medium">{item.name}</div>
          <div className="text-sm text-muted-foreground">{item.sku}</div>
        </div>
      ),
    },
    {
      label: "Category",
      key: "category",
    },
    {
      label: "Stock",
      key: "stock",
      render: (item) => (
        <div className="flex items-center gap-2">
          <span className="font-medium">{item.stock}</span>
          {item.stock === 0 ? (
            <Badge variant="destructive" className="h-5">Out of Stock</Badge>
          ) : item.stock < 10 ? (
            <Badge variant="secondary" className="h-5 bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-100">Low Stock</Badge>
          ) : null}
        </div>
      ),
    },
    {
      label: "Status",
      key: "status",
      render: (item) => (
        <Badge
          variant={item.status === "in-stock" ? "default" : item.status === "low-stock" ? "secondary" : "destructive"}
        >
          {item.status.replace("-", " ")}
        </Badge>
      ),
    },
    {
      label: "Actions",
      key: "id",
      render: (item) => (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setSelectedProduct(item);
            setAdjustmentAmount(0);
            setIsAdjustModalOpen(true);
          }}
        >
          Adjust Stock
        </Button>
      ),
    },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Inventory Management</h1>
          <p className="text-muted-foreground mt-1">Track and manage your product stock levels.</p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Items in Stock</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalItems}</div>
            <p className="text-xs text-muted-foreground mt-1">Across all products</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Low Stock Alerts</CardTitle>
            <AlertTriangle className="h-4 w-4 text-yellow-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{lowStockCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Products below threshold</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Out of Stock</CardTitle>
            <AlertTriangle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{outOfStockCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Products needing restock</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <CardTitle>Inventory List</CardTitle>
            <div className="w-72">
              <Input
                placeholder="Search by name or SKU..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <DataTable columns={columns} data={filteredProducts} />
        </CardContent>
      </Card>

      <Modal
        isOpen={isAdjustModalOpen}
        onClose={() => setIsAdjustModalOpen(false)}
        title="Adjust Stock"
      >
        <div className="space-y-4 pt-4">
          {selectedProduct && (
            <div className="p-3 bg-muted rounded-md mb-4">
              <p className="font-medium">{selectedProduct.name}</p>
              <p className="text-sm text-muted-foreground">Current Stock: {selectedProduct.stock}</p>
            </div>
          )}
          
          <div className="space-y-2">
            <label className="text-sm font-medium">Adjustment Amount (+/-)</label>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                onClick={() => setAdjustmentAmount(prev => prev - 1)}
              >
                -
              </Button>
              <Input
                type="number"
                value={adjustmentAmount}
                onChange={(e) => setAdjustmentAmount(parseInt(e.target.value) || 0)}
                className="text-center"
              />
              <Button
                variant="outline"
                size="icon"
                onClick={() => setAdjustmentAmount(prev => prev + 1)}
              >
                +
              </Button>
            </div>
            <p className="text-xs text-muted-foreground text-center mt-1">
              New stock will be: {selectedProduct ? Math.max(0, selectedProduct.stock + adjustmentAmount) : 0}
            </p>
          </div>

          <div className="flex justify-end gap-2 mt-6">
            <Button variant="outline" onClick={() => setIsAdjustModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void handleAdjustStock()} disabled={saving}>
              {saving ? "Saving..." : "Confirm Adjustment"}
            </Button>
          </div>
        </div>
      </Modal>

      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </div>
  );
}

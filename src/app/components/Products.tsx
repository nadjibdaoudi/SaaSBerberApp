import { useState, useEffect } from "react";
import { DataTable, Column } from "./ui/data-table";
import { Modal } from "./ui/modal";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Badge } from "./ui/badge";
import { Plus, Edit, Trash2, Package, AlertCircle } from "lucide-react";
import { Product, productsService } from "../../services/supabase/products.service";
import { useToast } from "../../hooks/useToast";
import { ToastContainer } from "../../components/ToastContainer";
import { useShopContext } from "../../contexts/ShopContext";

export function Products() {
  const { shop } = useShopContext();
  const [products, setProducts] = useState<Product[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formData, setFormData] = useState<Partial<Product>>({});
  const [saving, setSaving] = useState(false);
  const { toasts, showToast, removeToast } = useToast();

  const currency = shop?.currency || "DZD";
  const formatMoney = (value: number) =>
    new Intl.NumberFormat("en-DZ", { style: "currency", currency }).format(value);

  useEffect(() => {
    const unsubscribe = productsService.subscribeToProducts((data, error) => {
      if (error) {
        console.error("Failed to load products:", error);
        showToast(error.message, "error");
        return;
      }
      setProducts(data);
    });
    return () => unsubscribe();
  }, [showToast]);

  const categories = ["Hair Care", "Tools", "Styling", "Equipment", "Accessories"];

  const columns: Column<Product>[] = [
    {
      key: "sku",
      label: "SKU",
      sortable: true,
    },
    {
      key: "name",
      label: "Product Name",
      sortable: true,
      render: (product) => (
        <div className="flex items-center gap-2">
          <Package className="w-4 h-4 text-muted-foreground" />
          <span className="font-medium">{product.name}</span>
        </div>
      ),
    },
    {
      key: "category",
      label: "Category",
      sortable: true,
      render: (product) => (
        <Badge variant="outline">{product.category}</Badge>
      ),
    },
    {
      key: "price",
      label: "Price",
      sortable: true,
      render: (product) => (
        <div>
          <span className="font-medium">{formatMoney(product.price)}</span>
          {product.discount ? (
            <Badge variant="default" className="ml-2 bg-green-500">
              -{product.discount}%
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      key: "stock",
      label: "Stock",
      sortable: true,
      render: (product) => (
        <div className="flex items-center gap-2">
          <span>{product.stock}</span>
          {product.stock < 10 && product.stock > 0 && (
            <AlertCircle className="w-4 h-4 text-yellow-600" />
          )}
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (product) => {
        const statusConfig = {
          "in-stock": "bg-green-500/10 text-green-600 border-green-500/20",
          "low-stock": "bg-yellow-500/10 text-yellow-600 border-yellow-500/20",
          "out-of-stock": "bg-red-500/10 text-red-600 border-red-500/20",
        };
        return (
          <Badge variant="outline" className={statusConfig[product.status]}>
            {product.status.replace("-", " ")}
          </Badge>
        );
      },
    },
    {
      key: "actions",
      label: "Actions",
      render: (product) => (
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              handleEdit(product);
            }}
          >
            <Edit className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(product.id);
            }}
          >
            <Trash2 className="w-4 h-4 text-red-600" />
          </Button>
        </div>
      ),
    },
  ];

  const handleEdit = (product: Product) => {
    setEditingProduct(product);
    setFormData(product);
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this product?")) return;

    try {
      await productsService.deleteProduct(id);
      showToast("Product deleted successfully", "success");
    } catch (error: any) {
      console.error("Failed to delete product:", error);
      showToast(error.message || "Failed to delete product", "error");
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (saving) return;

    const name = formData.name?.trim();
    const sku = formData.sku?.trim();
    if (!name || !sku) {
      showToast("Product name and SKU are required", "warning");
      return;
    }
    if ((formData.price ?? 0) < 0 || (formData.stock ?? 0) < 0) {
      showToast("Price and stock cannot be negative", "warning");
      return;
    }

    const stock = Math.max(0, Math.floor(formData.stock ?? 0));
    const status = stock === 0 ? "out-of-stock" : stock < 10 ? "low-stock" : "in-stock";
    const payload: Partial<Product> = {
      ...formData,
      name,
      sku,
      stock,
      status,
      discount: formData.discount ? Math.min(100, Math.max(0, formData.discount)) : undefined,
    };

    try {
      setSaving(true);
      if (editingProduct && editingProduct.id) {
        await productsService.updateProduct(editingProduct.id, payload);
        showToast("Product updated successfully", "success");
      } else {
        await productsService.addProduct(payload as Omit<Product, "id">);
        showToast("Product created successfully", "success");
      }
      setIsModalOpen(false);
      setEditingProduct(null);
      setFormData({});
    } catch (error: any) {
      console.error("Failed to save product:", error);
      showToast(error.message || "Failed to save product", "error");
    } finally {
      setSaving(false);
    }
  };

  const openAddModal = () => {
    setEditingProduct(null);
    setFormData({});
    setIsModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Products</h1>
        <p className="text-muted-foreground mt-1">
          Manage your product inventory, pricing, and stock levels
        </p>
      </div>

      <DataTable
        data={products}
        columns={columns}
        searchPlaceholder="Search products..."
        actions={
          <Button onClick={openAddModal}>
            <Plus className="w-4 h-4 mr-2" />
            Add Product
          </Button>
        }
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingProduct ? "Edit Product" : "Add New Product"}
        description="Fill in the product details below"
        footer={
          <>
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void handleSubmit()} disabled={saving}>
              {saving ? "Saving..." : editingProduct ? "Update Product" : "Create Product"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name">Product Name</Label>
              <Input
                id="name"
                value={formData.name || ""}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sku">SKU</Label>
              <Input
                id="sku"
                value={formData.sku || ""}
                onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="category">Category</Label>
            <Select
              value={formData.category || ""}
              onValueChange={(value) => setFormData({ ...formData, category: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="price">Price ({currency})</Label>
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
              <Label htmlFor="stock">Stock</Label>
              <Input
                id="stock"
                type="number"
                value={formData.stock || ""}
                onChange={(e) =>
                  setFormData({ ...formData, stock: parseInt(e.target.value) })
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="discount">Discount (%)</Label>
              <Input
                id="discount"
                type="number"
                value={formData.discount || ""}
                onChange={(e) =>
                  setFormData({ ...formData, discount: parseInt(e.target.value) || undefined })
                }
              />
            </div>
          </div>
        </form>
      </Modal>

      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </div>
  );
}

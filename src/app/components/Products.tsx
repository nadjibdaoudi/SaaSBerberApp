import { useState } from "react";
import { DataTable, Column } from "./ui/data-table";
import { Modal } from "./ui/modal";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Badge } from "./ui/badge";
import { Plus, Edit, Trash2, Package, AlertCircle } from "lucide-react";

interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  sku: string;
  status: "in-stock" | "low-stock" | "out-of-stock";
  discount?: number;
}

export function Products() {
  const [products, setProducts] = useState<Product[]>([
    {
      id: "1",
      name: "Premium Hair Treatment",
      category: "Hair Care",
      price: 89.99,
      stock: 45,
      sku: "HT-001",
      status: "in-stock",
    },
    {
      id: "2",
      name: "Professional Scissors Set",
      category: "Tools",
      price: 149.99,
      stock: 5,
      sku: "TS-002",
      status: "low-stock",
    },
    {
      id: "3",
      name: "Organic Shampoo",
      category: "Hair Care",
      price: 24.99,
      stock: 0,
      sku: "SH-003",
      status: "out-of-stock",
    },
    {
      id: "4",
      name: "Styling Gel",
      category: "Styling",
      price: 18.99,
      stock: 78,
      sku: "SG-004",
      status: "in-stock",
      discount: 10,
    },
    {
      id: "5",
      name: "Hair Dryer Pro",
      category: "Equipment",
      price: 299.99,
      stock: 12,
      sku: "HD-005",
      status: "in-stock",
    },
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formData, setFormData] = useState<Partial<Product>>({});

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
          <span className="font-medium">${product.price.toFixed(2)}</span>
          {product.discount && (
            <Badge variant="default" className="ml-2 bg-green-500">
              -{product.discount}%
            </Badge>
          )}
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

  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this product?")) {
      setProducts(products.filter((p) => p.id !== id));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingProduct) {
      setProducts(
        products.map((p) =>
          p.id === editingProduct.id ? { ...p, ...formData } as Product : p
        )
      );
    } else {
      const newProduct: Product = {
        id: Date.now().toString(),
        name: formData.name || "",
        category: formData.category || "",
        price: formData.price || 0,
        stock: formData.stock || 0,
        sku: formData.sku || "",
        status: (formData.stock || 0) === 0 ? "out-of-stock" : (formData.stock || 0) < 10 ? "low-stock" : "in-stock",
        discount: formData.discount,
      };
      setProducts([...products, newProduct]);
    }
    setIsModalOpen(false);
    setEditingProduct(null);
    setFormData({});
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
            <Button onClick={handleSubmit}>
              {editingProduct ? "Update" : "Create"} Product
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
    </div>
  );
}

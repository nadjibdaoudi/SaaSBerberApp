import type { DbRow } from "./_shared";
import { createShopCrudService, parseDate } from "./_shared";

export interface Product {
  id?: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  sku: string;
  status: "in-stock" | "low-stock" | "out-of-stock";
  discount?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

function mapProduct(row: DbRow): Product {
  return {
    id: row.id,
    name: row.name ?? "",
    category: row.category ?? "",
    price: Number(row.price ?? 0),
    stock: Number(row.stock ?? 0),
    sku: row.sku ?? "",
    status: row.status ?? "in-stock",
    discount: row.discount === null || row.discount === undefined ? undefined : Number(row.discount),
    createdAt: parseDate(row.created_at),
    updatedAt: parseDate(row.updated_at),
  };
}

function productToDb(input: Partial<Product>): DbRow {
  const row: DbRow = {};
  if (input.name !== undefined) row.name = input.name.trim();
  if (input.category !== undefined) row.category = input.category.trim();
  if (input.price !== undefined) row.price = input.price;
  if (input.stock !== undefined) row.stock = input.stock;
  if (input.sku !== undefined) row.sku = input.sku.trim();
  if (input.status !== undefined) row.status = input.status;
  if (input.discount !== undefined) row.discount = input.discount;
  return row;
}

const crud = createShopCrudService<Product>({
  table: "products",
  label: "products",
  map: mapProduct,
  toDb: productToDb,
  orders: [{ column: "name" }],
});

export const productsService = {
  getProducts: crud.list,
  getProduct: crud.get,
  addProduct: crud.add,
  updateProduct: crud.update,
  deleteProduct: crud.remove,
  subscribeToProducts: crud.subscribe,
};

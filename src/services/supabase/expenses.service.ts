import type { DbRow } from "./_shared";
import { createShopCrudService, parseDate, toDateOnly } from "./_shared";

export interface Expense {
  id?: string;
  title: string;
  category: string;
  amount: number;
  date: Date;
  description?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

function mapExpense(row: DbRow): Expense {
  return {
    id: row.id,
    title: row.title ?? "",
    category: row.category ?? "Other",
    amount: Number(row.amount ?? 0),
    date: parseDate(row.date) ?? new Date(),
    description: row.description ?? undefined,
    createdAt: parseDate(row.created_at),
    updatedAt: parseDate(row.updated_at),
  };
}

function expenseToDb(input: Partial<Expense>): DbRow {
  const row: DbRow = {};
  if (input.title !== undefined) row.title = input.title.trim();
  if (input.category !== undefined) row.category = input.category.trim();
  if (input.amount !== undefined) row.amount = input.amount;
  if (input.date !== undefined) row.date = toDateOnly(input.date);
  if (input.description !== undefined) row.description = input.description.trim() || null;
  return row;
}

const crud = createShopCrudService<Expense>({
  table: "expenses",
  label: "expenses",
  map: mapExpense,
  toDb: expenseToDb,
  orders: [{ column: "date", ascending: false }],
});

export const expensesService = {
  getExpenses: crud.list,
  getExpense: crud.get,
  addExpense: crud.add,
  updateExpense: crud.update,
  deleteExpense: crud.remove,
  subscribeToExpenses: crud.subscribe,
};

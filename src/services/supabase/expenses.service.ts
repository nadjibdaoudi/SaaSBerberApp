import { supabase } from '../../lib/supabase';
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

let expenses: Expense[] = [
  { id: "1", title: "Rent", category: "Facilities", amount: 1500, date: new Date(new Date().setDate(new Date().getDate() - 5)), description: "Monthly shop rent" },
  { id: "2", title: "Electricity Bill", category: "Utilities", amount: 120, date: new Date(new Date().setDate(new Date().getDate() - 3)) },
  { id: "3", title: "Shampoo & Conditioners Restock", category: "Supplies", amount: 450, date: new Date() },
];

let nextId = 4;
const listeners: Set<(expenses: Expense[]) => void> = new Set();

const notify = () => listeners.forEach((cb) => cb([...expenses]));

export const expensesService = {
  subscribeToExpenses: (callback: (data: any[]) => void) => {
    supabase.from('expenses').select('*').then(({ data, error }) => {
      if (error) console.error('Error fetching expenses:', error);
      if (data) callback(data);
    });
    
    const channel = supabase.channel('custom-all-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, (payload) => {
        supabase.from('expenses').select('*').then(({ data }) => {
          if (data) callback(data);
        });
      })
      .subscribe();
      
    return () => {
      supabase.removeChannel(channel);
    };
  },
  getExpensess: async (): Promise<any[]> => {
    const { data, error } = await supabase.from('expenses').select('*');
    if (error) throw error;
    return data || [];
  },
  getExpenses: async (id: string): Promise<any | null> => {
    const { data, error } = await supabase.from('expenses').select('*').eq('id', id).single();
    if (error) throw error;
    return data;
  },
  addExpenses: async (item: any): Promise<string> => {
    const { data, error } = await supabase.from('expenses').insert([item]).select().single();
    if (error) throw error;
    return data.id;
  },
  updateExpenses: async (id: string, item: any): Promise<void> => {
    const { error } = await supabase.from('expenses').update(item).eq('id', id);
    if (error) throw error;
  },
  deleteExpenses: async (id: string): Promise<void> => {
    const { error } = await supabase.from('expenses').delete().eq('id', id);
    if (error) throw error;
  },
};

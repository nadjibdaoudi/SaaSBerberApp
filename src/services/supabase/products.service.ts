import { supabase } from '../../lib/supabase';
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

let products: Product[] = [
  { id: "1", name: "Premium Hair Treatment", category: "Hair Care", price: 89.99, stock: 45, sku: "HT-001", status: "in-stock" },
  { id: "2", name: "Professional Scissors Set", category: "Tools", price: 149.99, stock: 5, sku: "TS-002", status: "low-stock" },
  { id: "3", name: "Organic Shampoo", category: "Hair Care", price: 24.99, stock: 0, sku: "SH-003", status: "out-of-stock" },
  { id: "4", name: "Styling Gel", category: "Styling", price: 18.99, stock: 78, sku: "SG-004", status: "in-stock", discount: 10 },
  { id: "5", name: "Hair Dryer Pro", category: "Equipment", price: 299.99, stock: 12, sku: "HD-005", status: "in-stock" },
];

let nextId = 10;
const listeners: Set<(products: Product[]) => void> = new Set();

const notify = () => listeners.forEach((cb) => cb([...products]));

export const productsService = {
  subscribeToProducts: (callback: (data: any[]) => void) => {
    supabase.from('products').select('*').then(({ data, error }) => {
      if (error) console.error('Error fetching products:', error);
      if (data) callback(data);
    });
    
    const channel = supabase.channel('custom-all-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, (payload) => {
        supabase.from('products').select('*').then(({ data }) => {
          if (data) callback(data);
        });
      })
      .subscribe();
      
    return () => {
      supabase.removeChannel(channel);
    };
  },
  getProductss: async (): Promise<any[]> => {
    const { data, error } = await supabase.from('products').select('*');
    if (error) throw error;
    return data || [];
  },
  getProducts: async (id: string): Promise<any | null> => {
    const { data, error } = await supabase.from('products').select('*').eq('id', id).single();
    if (error) throw error;
    return data;
  },
  addProducts: async (item: any): Promise<string> => {
    const { data, error } = await supabase.from('products').insert([item]).select().single();
    if (error) throw error;
    return data.id;
  },
  updateProducts: async (id: string, item: any): Promise<void> => {
    const { error } = await supabase.from('products').update(item).eq('id', id);
    if (error) throw error;
  },
  deleteProducts: async (id: string): Promise<void> => {
    const { error } = await supabase.from('products').delete().eq('id', id);
    if (error) throw error;
  },
};

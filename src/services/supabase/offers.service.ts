import { supabase } from '../../lib/supabase';
export interface Offer {
  id?: string;
  name: string;
  description: string;
  type: "discount" | "package" | "loyalty";
  value: number; // percentage or fixed amount
  valueType: "percentage" | "fixed";
  startDate: Date;
  endDate?: Date;
  active: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

let offers: Offer[] = [
  { 
    id: "1", 
    name: "Summer Special", 
    description: "Get 20% off on all hair coloring services", 
    type: "discount", 
    value: 20, 
    valueType: "percentage",
    startDate: new Date(),
    endDate: new Date(new Date().setMonth(new Date().getMonth() + 1)),
    active: true
  },
  { 
    id: "2", 
    name: "Father & Son Package", 
    description: "Fixed discount when booking for 2", 
    type: "package", 
    value: 15, 
    valueType: "fixed",
    startDate: new Date(),
    active: true
  },
];

let nextId = 3;
const listeners: Set<(offers: Offer[]) => void> = new Set();

const notify = () => listeners.forEach((cb) => cb([...offers]));

export const offersService = {
  subscribeToOffers: (callback: (data: any[]) => void) => {
    supabase.from('offers').select('*').then(({ data, error }) => {
      if (error) console.error('Error fetching offers:', error);
      if (data) callback(data);
    });
    
    const channel = supabase.channel('custom-all-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'offers' }, (payload) => {
        supabase.from('offers').select('*').then(({ data }) => {
          if (data) callback(data);
        });
      })
      .subscribe();
      
    return () => {
      supabase.removeChannel(channel);
    };
  },
  getOfferss: async (): Promise<any[]> => {
    const { data, error } = await supabase.from('offers').select('*');
    if (error) throw error;
    return data || [];
  },
  getOffers: async (id: string): Promise<any | null> => {
    const { data, error } = await supabase.from('offers').select('*').eq('id', id).single();
    if (error) throw error;
    return data;
  },
  addOffers: async (item: any): Promise<string> => {
    const { data, error } = await supabase.from('offers').insert([item]).select().single();
    if (error) throw error;
    return data.id;
  },
  updateOffers: async (id: string, item: any): Promise<void> => {
    const { error } = await supabase.from('offers').update(item).eq('id', id);
    if (error) throw error;
  },
  deleteOffers: async (id: string): Promise<void> => {
    const { error } = await supabase.from('offers').delete().eq('id', id);
    if (error) throw error;
  },
};

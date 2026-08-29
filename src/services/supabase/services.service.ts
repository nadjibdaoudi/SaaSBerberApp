import { supabase } from '../../lib/supabase';
export interface Service {
  id?: string;
  name: string;
  description: string;
  price: number;
  duration: number;
  category: string;
  employeeIds: string[];
  active: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

let services: Service[] = [
  { id: "s1", name: "Haircut & Style", description: "Precision cut and blowout", price: 65, duration: 60, category: "Hair", employeeIds: ["e1", "e3"], active: true },
  { id: "s2", name: "Color & Highlights", description: "Full color or partial highlights", price: 120, duration: 120, category: "Hair", employeeIds: ["e1", "e3"], active: true },
  { id: "s3", name: "Classic Manicure", description: "Shape, buff, and polish", price: 35, duration: 45, category: "Nails", employeeIds: ["e2"], active: true },
  { id: "s4", name: "Gel Nails", description: "Long-lasting gel application", price: 55, duration: 60, category: "Nails", employeeIds: ["e2"], active: true },
  { id: "s5", name: "Blowout", description: "Wash and blowdry", price: 45, duration: 45, category: "Hair", employeeIds: ["e1", "e3"], active: true },
];

let nextId = 30;
const listeners: Set<(services: Service[]) => void> = new Set();

const notify = () => listeners.forEach((cb) => cb([...services]));

export const servicesService = {
  subscribeToServices: (callback: (data: any[]) => void) => {
    supabase.from('services').select('*').then(({ data, error }) => {
      if (error) console.error('Error fetching services:', error);
      if (data) callback(data);
    });
    
    const channel = supabase.channel('custom-all-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'services' }, (payload) => {
        supabase.from('services').select('*').then(({ data }) => {
          if (data) callback(data);
        });
      })
      .subscribe();
      
    return () => {
      supabase.removeChannel(channel);
    };
  },
  getServicess: async (): Promise<any[]> => {
    const { data, error } = await supabase.from('services').select('*');
    if (error) throw error;
    return data || [];
  },
  getServices: async (id: string): Promise<any | null> => {
    const { data, error } = await supabase.from('services').select('*').eq('id', id).single();
    if (error) throw error;
    return data;
  },
  addServices: async (item: any): Promise<string> => {
    const { data, error } = await supabase.from('services').insert([item]).select().single();
    if (error) throw error;
    return data.id;
  },
  updateServices: async (id: string, item: any): Promise<void> => {
    const { error } = await supabase.from('services').update(item).eq('id', id);
    if (error) throw error;
  },
  deleteServices: async (id: string): Promise<void> => {
    const { error } = await supabase.from('services').delete().eq('id', id);
    if (error) throw error;
  },
};

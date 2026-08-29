import { supabase } from '../../lib/supabase';
export interface Client {
  id?: string;
  name: string;
  email: string;
  phone: string;
  address?: string;
  status: "active" | "inactive" | "vip";
  totalSpent: number;
  appointmentsCount: number;
  lastVisit?: Date;
  joinDate: Date;
  notes?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

let clients: Client[] = [
  { id: "c1", name: "Sofia Martinez", email: "sofia@example.com", phone: "555-0101", status: "vip", totalSpent: 1240, appointmentsCount: 12, joinDate: new Date("2023-01-15"), lastVisit: new Date("2024-06-10") },
  { id: "c2", name: "James Liu", email: "james@example.com", phone: "555-0102", status: "active", totalSpent: 420, appointmentsCount: 5, joinDate: new Date("2023-05-20"), lastVisit: new Date("2024-05-28") },
  { id: "c3", name: "Amara Osei", email: "amara@example.com", phone: "555-0103", status: "active", totalSpent: 760, appointmentsCount: 8, joinDate: new Date("2023-03-10"), lastVisit: new Date("2024-06-01") },
  { id: "c4", name: "Noah Petrov", email: "noah@example.com", phone: "555-0104", status: "inactive", totalSpent: 90, appointmentsCount: 1, joinDate: new Date("2024-01-05") },
];

let nextId = 10;
const listeners: Set<(clients: Client[]) => void> = new Set();

const notify = () => listeners.forEach((cb) => cb([...clients]));

export const clientsService = {
  subscribeToClients: (callback: (data: any[]) => void) => {
    supabase.from('clients').select('*').then(({ data, error }) => {
      if (error) console.error('Error fetching clients:', error);
      if (data) callback(data);
    });
    
    const channel = supabase.channel('custom-all-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clients' }, (payload) => {
        supabase.from('clients').select('*').then(({ data }) => {
          if (data) callback(data);
        });
      })
      .subscribe();
      
    return () => {
      supabase.removeChannel(channel);
    };
  },
  getClientss: async (): Promise<any[]> => {
    const { data, error } = await supabase.from('clients').select('*');
    if (error) throw error;
    return data || [];
  },
  getClients: async (id: string): Promise<any | null> => {
    const { data, error } = await supabase.from('clients').select('*').eq('id', id).single();
    if (error) throw error;
    return data;
  },
  addClients: async (item: any): Promise<string> => {
    const { data, error } = await supabase.from('clients').insert([item]).select().single();
    if (error) throw error;
    return data.id;
  },
  updateClients: async (id: string, item: any): Promise<void> => {
    const { error } = await supabase.from('clients').update(item).eq('id', id);
    if (error) throw error;
  },
  deleteClients: async (id: string): Promise<void> => {
    const { error } = await supabase.from('clients').delete().eq('id', id);
    if (error) throw error;
  },
};

import { supabase } from '../../lib/supabase';
export interface Employee {
  id?: string;
  name: string;
  email: string;
  phone: string;
  role: "admin" | "manager" | "stylist" | "technician" | "receptionist";
  status: "active" | "on-leave" | "inactive";
  serviceIds: string[];
  specialties: string[];
  hireDate: Date;
  appointmentsCount: number;
  rating: number;
  schedule?: { [day: string]: { start: string; end: string; available: boolean } };
  createdAt?: Date;
  updatedAt?: Date;
}

let employees: Employee[] = [
  { id: "e1", name: "Lucia Chen", email: "lucia@salon.com", phone: "555-0201", role: "stylist", status: "active", serviceIds: ["s1", "s2"], specialties: ["Color", "Highlights"], hireDate: new Date("2022-03-01"), appointmentsCount: 210, rating: 4.9 },
  { id: "e2", name: "Marcus Webb", email: "marcus@salon.com", phone: "555-0202", role: "technician", status: "active", serviceIds: ["s3", "s4"], specialties: ["Nails", "Gel"], hireDate: new Date("2022-08-15"), appointmentsCount: 180, rating: 4.7 },
  { id: "e3", name: "Priya Nair", email: "priya@salon.com", phone: "555-0203", role: "stylist", status: "active", serviceIds: ["s1", "s2", "s5"], specialties: ["Cuts", "Blowouts"], hireDate: new Date("2023-01-10"), appointmentsCount: 95, rating: 4.8 },
  { id: "e4", name: "Jordan Kim", email: "jordan@salon.com", phone: "555-0204", role: "receptionist", status: "active", serviceIds: [], specialties: [], hireDate: new Date("2023-06-01"), appointmentsCount: 0, rating: 5.0 },
];

let nextId = 20;
const listeners: Set<(employees: Employee[]) => void> = new Set();

const notify = () => listeners.forEach((cb) => cb([...employees]));

export const employeesService = {
  subscribeToEmployees: (callback: (data: any[]) => void) => {
    supabase.from('employees').select('*').then(({ data, error }) => {
      if (error) console.error('Error fetching employees:', error);
      if (data) callback(data);
    });
    
    const channel = supabase.channel('custom-all-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'employees' }, (payload) => {
        supabase.from('employees').select('*').then(({ data }) => {
          if (data) callback(data);
        });
      })
      .subscribe();
      
    return () => {
      supabase.removeChannel(channel);
    };
  },
  getEmployeess: async (): Promise<any[]> => {
    const { data, error } = await supabase.from('employees').select('*');
    if (error) throw error;
    return data || [];
  },
  getEmployees: async (id: string): Promise<any | null> => {
    const { data, error } = await supabase.from('employees').select('*').eq('id', id).single();
    if (error) throw error;
    return data;
  },
  addEmployees: async (item: any): Promise<string> => {
    const { data, error } = await supabase.from('employees').insert([item]).select().single();
    if (error) throw error;
    return data.id;
  },
  updateEmployees: async (id: string, item: any): Promise<void> => {
    const { error } = await supabase.from('employees').update(item).eq('id', id);
    if (error) throw error;
  },
  deleteEmployees: async (id: string): Promise<void> => {
    const { error } = await supabase.from('employees').delete().eq('id', id);
    if (error) throw error;
  },
};

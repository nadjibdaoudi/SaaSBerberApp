import { supabase } from '../../lib/supabase';
import { clientsService } from "./clients.service";
import { employeesService } from "./employees.service";

export interface Appointment {
  id?: string;
  clientId: string;
  serviceId: string;
  employeeId: string;
  date: Date;
  time: string;
  duration: number;
  status: "pending" | "confirmed" | "completed" | "cancelled";
  price: number;
  notes?: string;
  clientName?: string;
  serviceName?: string;
  employeeName?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

let appointments: Appointment[] = [
  { id: "a1", clientId: "c1", serviceId: "s2", employeeId: "e1", date: new Date("2024-06-15"), time: "10:00", duration: 120, status: "confirmed", price: 120, notes: "" },
  { id: "a2", clientId: "c2", serviceId: "s1", employeeId: "e3", date: new Date("2024-06-16"), time: "14:00", duration: 60, status: "pending", price: 65, notes: "" },
  { id: "a3", clientId: "c3", serviceId: "s3", employeeId: "e2", date: new Date("2024-06-14"), time: "11:30", duration: 45, status: "completed", price: 35, notes: "" },
  { id: "a4", clientId: "c1", serviceId: "s5", employeeId: "e1", date: new Date("2024-06-17"), time: "09:00", duration: 45, status: "pending", price: 45, notes: "Early morning" },
];

let nextId = 40;
const listeners: Set<(appointments: Appointment[]) => void> = new Set();

const notify = () => listeners.forEach((cb) => cb([...appointments]));

export const appointmentsService = {
  subscribeToAppointments: (callback: (data: any[]) => void) => {
    supabase.from('appointments').select('*').then(({ data, error }) => {
      if (error) console.error('Error fetching appointments:', error);
      if (data) callback(data);
    });
    
    const channel = supabase.channel('custom-all-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments' }, (payload) => {
        supabase.from('appointments').select('*').then(({ data }) => {
          if (data) callback(data);
        });
      })
      .subscribe();
      
    return () => {
      supabase.removeChannel(channel);
    };
  },
  getAppointmentss: async (): Promise<any[]> => {
    const { data, error } = await supabase.from('appointments').select('*');
    if (error) throw error;
    return data || [];
  },
  getAppointments: async (id: string): Promise<any | null> => {
    const { data, error } = await supabase.from('appointments').select('*').eq('id', id).single();
    if (error) throw error;
    return data;
  },
  addAppointments: async (item: any): Promise<string> => {
    const { data, error } = await supabase.from('appointments').insert([item]).select().single();
    if (error) throw error;
    return data.id;
  },
  updateAppointments: async (id: string, item: any): Promise<void> => {
    const { error } = await supabase.from('appointments').update(item).eq('id', id);
    if (error) throw error;
  },
  deleteAppointments: async (id: string): Promise<void> => {
    const { error } = await supabase.from('appointments').delete().eq('id', id);
    if (error) throw error;
  },
};

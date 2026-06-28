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
  subscribeToAppointments: (callback: (appointments: Appointment[]) => void) => {
    listeners.add(callback);
    callback([...appointments]);
    return () => listeners.delete(callback);
  },

  getAppointments: async (): Promise<Appointment[]> => [...appointments],

  getAppointmentsByClient: async (clientId: string): Promise<Appointment[]> =>
    appointments.filter((a) => a.clientId === clientId),

  getAppointmentsByEmployee: async (employeeId: string): Promise<Appointment[]> =>
    appointments.filter((a) => a.employeeId === employeeId),

  addAppointment: async (appointment: Omit<Appointment, "id">): Promise<string> => {
    const id = String(nextId++);
    appointments = [{ ...appointment, id, createdAt: new Date(), updatedAt: new Date() }, ...appointments];
    notify();
    return id;
  },

  updateAppointment: async (id: string, data: Partial<Appointment>): Promise<void> => {
    appointments = appointments.map((a) => a.id === id ? { ...a, ...data, updatedAt: new Date() } : a);
    notify();
  },

  updateAppointmentStatus: async (id: string, status: Appointment["status"]): Promise<void> => {
    appointments = appointments.map((a) => a.id === id ? { ...a, status, updatedAt: new Date() } : a);
    notify();
    if (status === "completed") {
      const apt = appointments.find((a) => a.id === id);
      if (apt) {
        await clientsService.updateClientStats(apt.clientId, apt.price);
        await employeesService.updateEmployeeStats(apt.employeeId);
      }
    }
  },

  deleteAppointment: async (id: string): Promise<void> => {
    appointments = appointments.filter((a) => a.id !== id);
    notify();
  },
};

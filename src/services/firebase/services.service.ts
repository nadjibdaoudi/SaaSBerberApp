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
  subscribeToServices: (callback: (services: Service[]) => void) => {
    listeners.add(callback);
    callback([...services]);
    return () => listeners.delete(callback);
  },

  getServices: async (): Promise<Service[]> => [...services],

  addService: async (service: Omit<Service, "id">): Promise<string> => {
    const id = String(nextId++);
    services = [{ ...service, id, createdAt: new Date(), updatedAt: new Date() }, ...services];
    notify();
    return id;
  },

  updateService: async (id: string, data: Partial<Service>): Promise<void> => {
    services = services.map((s) => s.id === id ? { ...s, ...data, updatedAt: new Date() } : s);
    notify();
  },

  deleteService: async (id: string): Promise<void> => {
    services = services.filter((s) => s.id !== id);
    notify();
  },
};

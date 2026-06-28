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
  subscribeToClients: (callback: (clients: Client[]) => void) => {
    listeners.add(callback);
    callback([...clients]);
    return () => listeners.delete(callback);
  },

  getClients: async (): Promise<Client[]> => [...clients],

  getClient: async (id: string): Promise<Client | null> =>
    clients.find((c) => c.id === id) || null,

  addClient: async (client: Omit<Client, "id">): Promise<string> => {
    const id = String(nextId++);
    clients = [{ ...client, id, createdAt: new Date(), updatedAt: new Date() }, ...clients];
    notify();
    return id;
  },

  updateClient: async (id: string, data: Partial<Client>): Promise<void> => {
    clients = clients.map((c) => c.id === id ? { ...c, ...data, updatedAt: new Date() } : c);
    notify();
  },

  deleteClient: async (id: string): Promise<void> => {
    clients = clients.filter((c) => c.id !== id);
    notify();
  },

  updateClientStats: async (clientId: string, price: number): Promise<void> => {
    clients = clients.map((c) =>
      c.id === clientId
        ? { ...c, totalSpent: c.totalSpent + price, appointmentsCount: c.appointmentsCount + 1, lastVisit: new Date() }
        : c
    );
    notify();
  },
};

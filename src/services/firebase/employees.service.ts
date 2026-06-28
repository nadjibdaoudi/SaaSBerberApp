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
  subscribeToEmployees: (callback: (employees: Employee[]) => void) => {
    listeners.add(callback);
    callback([...employees]);
    return () => listeners.delete(callback);
  },

  getEmployees: async (): Promise<Employee[]> => [...employees],

  getEmployee: async (id: string): Promise<Employee | null> =>
    employees.find((e) => e.id === id) || null,

  addEmployee: async (employee: Omit<Employee, "id">): Promise<string> => {
    const id = String(nextId++);
    employees = [{ ...employee, id, createdAt: new Date(), updatedAt: new Date() }, ...employees];
    notify();
    return id;
  },

  updateEmployee: async (id: string, data: Partial<Employee>): Promise<void> => {
    employees = employees.map((e) => e.id === id ? { ...e, ...data, updatedAt: new Date() } : e);
    notify();
  },

  deleteEmployee: async (id: string): Promise<void> => {
    employees = employees.filter((e) => e.id !== id);
    notify();
  },

  updateEmployeeStats: async (employeeId: string): Promise<void> => {
    employees = employees.map((e) =>
      e.id === employeeId ? { ...e, appointmentsCount: e.appointmentsCount + 1 } : e
    );
    notify();
  },
};

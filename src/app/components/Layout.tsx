import { useState } from "react";
import { Sidebar } from "./Sidebar";
import { NewDashboard } from "./NewDashboard";
import { Products } from "./Products";
import { ServicesFirebase } from "../../components/ServicesFirebase";
import { ClientsFirebase } from "../../components/ClientsFirebase";
import { EmployeesFirebase } from "../../components/EmployeesFirebase";
import { AppointmentsFirebase } from "../../components/AppointmentsFirebase";
import { Reports } from "./Reports";
import { Pricing } from "./Pricing";
import { Login } from "./Login";
import { Register } from "./Register";

const Settings = () => (
  <div className="p-6">
    <h1 className="text-3xl font-bold mb-4">Settings & Profile</h1>
    <p className="text-muted-foreground">Configure your business settings and manage your profile</p>
  </div>
);

const POS = () => (
  <div className="p-6">
    <h1 className="text-3xl font-bold mb-4">POS / Checkout</h1>
    <p className="text-muted-foreground">Point of sale system - Coming soon</p>
  </div>
);

const Inventory = () => (
  <div className="p-6">
    <h1 className="text-3xl font-bold mb-4">Inventory Management</h1>
    <p className="text-muted-foreground">Track your product stock - Coming soon</p>
  </div>
);

const Expenses = () => (
  <div className="p-6">
    <h1 className="text-3xl font-bold mb-4">Expenses</h1>
    <p className="text-muted-foreground">Track daily shop expenses - Coming soon</p>
  </div>
);

const Offers = () => (
  <div className="p-6">
    <h1 className="text-3xl font-bold mb-4">Offers & Loyalty</h1>
    <p className="text-muted-foreground">Manage packages and promotions - Coming soon</p>
  </div>
);

export function Layout() {
  const [currentPage, setCurrentPage] = useState("pricing");

  const renderContent = () => {
    switch (currentPage) {
      case "dashboard":
        return <NewDashboard />;
      case "appointments":
        return <AppointmentsFirebase />;
      case "pos":
        return <POS />;
      case "employees":
        return <EmployeesFirebase />;
      case "clients":
        return <ClientsFirebase />;
      case "services":
        return <ServicesFirebase />;
      case "products":
        return <Products />;
      case "inventory":
        return <Inventory />;
      case "expenses":
        return <Expenses />;
      case "offers":
        return <Offers />;
      case "reports":
        return <Reports />;
      case "settings":
        return <Settings />;
      case "pricing":
        return <Pricing onNavigate={setCurrentPage} />;
      case "login":
        return <Login onNavigate={setCurrentPage} />;
      case "register":
        return <Register onNavigate={setCurrentPage} />;
      default:
        return <NewDashboard />;
    }
  };

  // Pages that don't need sidebar
  const authPages = ["login", "register", "pricing"];
  const showSidebar = !authPages.includes(currentPage);

  return (
    <div className="flex h-screen bg-background">
      {showSidebar && (
        <div className="flex-shrink-0">
          <Sidebar currentPage={currentPage} onPageChange={setCurrentPage} />
        </div>
      )}
      <main className={`flex-1 overflow-auto ${showSidebar ? 'p-6' : ''}`}>
        {renderContent()}
      </main>
    </div>
  );
}
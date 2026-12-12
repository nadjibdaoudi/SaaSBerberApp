import { useState, useEffect } from "react";
import { Sidebar } from "./Sidebar";
import { NewDashboard } from "./NewDashboard";
import { Products } from "./Products";
import { ServicesSupabase } from "../../components/ServicesSupabase";
import { ClientsSupabase } from "../../components/ClientsSupabase";
import { EmployeesSupabase } from "../../components/EmployeesSupabase";
import { AppointmentsSupabase } from "../../components/AppointmentsSupabase";
import { Reports } from "./Reports";
import { Payroll } from "./Payroll";
import { Pricing } from "./Pricing";
import { Login } from "./Login";
import { Register } from "./Register";
import { POS } from "./POS";
import { Inventory } from "./Inventory";
import { Expenses } from "./Expenses";
import { Offers } from "./Offers";
import { Settings } from "./Settings";
import { Subscription } from "./Subscription";
import { ShopSetup } from "./ShopSetup";
import { ResetPassword } from "./ResetPassword";
import { supabase } from "../../lib/supabase";
import { useShopContext } from "../../contexts/ShopContext";
import { subscriptionsService } from "../../services/supabase/subscriptions.service";
import { clearPendingPlan, getPendingPlan } from "../../lib/pendingPlan";
import { Loader2 } from "lucide-react";

export function Layout() {
  const [currentPage, setCurrentPage] = useState("login");
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [isRecovery, setIsRecovery] = useState(
    () => typeof window !== "undefined" && window.location.hash.includes("type=recovery")
  );
  const { shop, loading: shopLoading, fetchShop } = useShopContext();

  // If the owner picked a paid plan on the pricing/signup screen, send the
  // upgrade request once the shop exists. Payment is still confirmed manually.
  useEffect(() => {
    if (!isAuthenticated || !shop?.id) return;

    const plan = getPendingPlan();
    if (!plan) return;
    if (plan === "trial") {
      clearPendingPlan();
      return;
    }

    let active = true;
    subscriptionsService
      .requestPlan(plan)
      .then(() => {
        if (active) clearPendingPlan();
      })
      .catch((error: any) => {
        if (!active) return;
        const message = String(error?.message || "").toLowerCase();
        if (message.includes("pending") || message.includes("already active")) {
          clearPendingPlan();
        } else {
          console.warn("Could not send the selected subscription plan:", error);
        }
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, shop?.id]);

  useEffect(() => {
    if (!supabase) return;

    // Check existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      const isAuth = !!session;
      setIsAuthenticated(isAuth);
      if (isAuth) {
        setCurrentPage((prev) => (prev === "login" || prev === "register" || prev === "pricing" ? "dashboard" : prev));
      }
    });

    // Listen for auth changes (such as login, register, logout, OAuth redirect)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        setIsRecovery(true);
      }
      const isAuth = !!session;
      setIsAuthenticated(isAuth);
      if (isAuth) {
        setCurrentPage((prev) => (prev === "login" || prev === "register" || prev === "pricing" ? "dashboard" : prev));
      } else {
        setCurrentPage("login");
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const authPages = ["login", "register", "pricing"];
  const isAuthRoute = authPages.includes(currentPage);

  if (isRecovery) {
    return (
      <ResetPassword
        onDone={() => {
          setIsRecovery(false);
          setCurrentPage("dashboard");
        }}
        onCancel={() => {
          setIsRecovery(false);
          setCurrentPage("login");
        }}
      />
    );
  }

  // If user is authenticated, not on login/register/pricing, but has no shop yet
  if (isAuthenticated && !isAuthRoute) {
    if (shopLoading && !shop) {
      return (
        <div className="flex h-screen w-full items-center justify-center bg-background">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Loading workspace...</p>
          </div>
        </div>
      );
    }

    if (!shop) {
      return (
        <ShopSetup
          onCompleted={() => {
            fetchShop();
            setCurrentPage("dashboard");
          }}
        />
      );
    }
  }

  const renderContent = () => {
    switch (currentPage) {
      case "dashboard":
        return <NewDashboard />;
      case "appointments":
        return <AppointmentsSupabase />;
      case "pos":
        return <POS />;
      case "employees":
        return <EmployeesSupabase />;
      case "clients":
        return <ClientsSupabase />;
      case "services":
        return <ServicesSupabase />;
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
      case "payroll":
        return <Payroll />;
      case "settings":
        return <Settings onNavigate={setCurrentPage} />;
      case "subscription":
        return <Subscription />;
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

  const showSidebar = !isAuthRoute && isAuthenticated;

  return (
    <div className="flex h-screen bg-background">
      {showSidebar && (
        <div className="flex-shrink-0">
          <Sidebar currentPage={currentPage} onPageChange={setCurrentPage} />
        </div>
      )}
      <main className={`flex-1 overflow-auto ${showSidebar ? "p-6" : ""}`}>
        {renderContent()}
      </main>
    </div>
  );
}

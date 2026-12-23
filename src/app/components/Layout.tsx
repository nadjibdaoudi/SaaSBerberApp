import { useState, useEffect, useRef } from "react";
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
import { onboardingService } from "../../services/supabase/onboarding.service";
import { clearPendingPlan, getPendingPlan } from "../../lib/pendingPlan";
import { useI18n } from "../../i18n";
import { Loader2 } from "lucide-react";

export function Layout() {
  const { t } = useI18n();
  const [currentPage, setCurrentPage] = useState("login");
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [isRecovery, setIsRecovery] = useState(
    () => typeof window !== "undefined" && window.location.hash.includes("type=recovery")
  );
  const { shop, loading: shopLoading, fetchShop } = useShopContext();
  const ensureAttempted = useRef(false);
  const wizardOpened = useRef<string | null>(null);
  const [ensureBusy, setEnsureBusy] = useState(false);
  const [ensureError, setEnsureError] = useState<string | null>(null);

  // Create the shop from the signup draft on the first authenticated load.
  // This is what completes onboarding after an email-confirmation redirect.
  useEffect(() => {
    if (!isAuthenticated) {
      ensureAttempted.current = false;
      setEnsureError(null);
      return;
    }

    if (shopLoading || shop || ensureAttempted.current) return;

    ensureAttempted.current = true;
    let active = true;
    setEnsureBusy(true);
    setEnsureError(null);

    onboardingService
      .ensureShopForCurrentUser()
      .then((created) => {
        if (!active) return;
        if (created) void fetchShop();
      })
      .catch((error: any) => {
        if (!active) return;
        console.error("Automatic shop creation failed:", error);
        setEnsureError(
          error?.message ||
            t("We could not create your shop automatically. Please retry below.")
        );
      })
      .finally(() => {
        if (active) setEnsureBusy(false);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, shop, shopLoading, fetchShop]);

  // Open the setup wizard once for a shop that has not finished onboarding.
  // If the owner leaves it, the dashboard checklist is the way back in.
  useEffect(() => {
    if (!shop?.id || shop.onboarding_completed_at) return;
    if (wizardOpened.current === shop.id) return;

    const key = `barberhub_wizard_seen:${shop.id}`;
    let seen = false;
    try {
      seen = window.localStorage.getItem(key) === "1";
    } catch {
      seen = false;
    }
    if (seen) return;

    try {
      window.localStorage.setItem(key, "1");
    } catch {
      // Ignore storage errors.
    }

    wizardOpened.current = shop.id;
    setCurrentPage("setup");
  }, [shop?.id, shop?.onboarding_completed_at]);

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
    if ((shopLoading || ensureBusy) && !shop) {
      return (
        <div className="flex h-screen w-full items-center justify-center bg-background">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">
              {ensureBusy ? t("Creating your shop...") : t("Loading workspace...")}
            </p>
          </div>
        </div>
      );
    }

    if (!shop) {
      return (
        <ShopSetup
          initialError={ensureError}
          onCompleted={() => {
            fetchShop();
            setCurrentPage("dashboard");
          }}
        />
      );
    }
  }

  const handleSetupCompleted = () => {
    void fetchShop();
    setCurrentPage("dashboard");
  };

  const renderContent = () => {
    switch (currentPage) {
      case "dashboard":
        return <NewDashboard onNavigate={setCurrentPage} />;
      case "setup":
        return (
          <ShopSetup
            initialError={ensureError}
            onCompleted={handleSetupCompleted}
            onCancel={() => setCurrentPage("dashboard")}
          />
        );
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
        return <NewDashboard onNavigate={setCurrentPage} />;
    }
  };

  const showSidebar = !isAuthRoute && isAuthenticated && currentPage !== "setup";
  const isFullBleed = currentPage === "setup" || isAuthRoute;

  return (
    <div className="flex h-screen bg-background">
      {showSidebar && (
        <div className="flex-shrink-0">
          <Sidebar currentPage={currentPage} onPageChange={setCurrentPage} />
        </div>
      )}
      <main className={`flex-1 overflow-auto ${isFullBleed ? "" : "p-6"}`}>
        {renderContent()}
      </main>
    </div>
  );
}

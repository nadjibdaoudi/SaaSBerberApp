import { useEffect, useState } from "react";
import { cn } from "./ui/utils";
import { useProfile } from "../../hooks/useProfile";
import { useShopContext } from "../../contexts/ShopContext";
import { useI18n } from "../../i18n";
import {
  LayoutDashboard,
  Package,
  Briefcase,
  Users,
  UserCheck,
  Calendar,
  FileText,
  Settings,
  Zap,
  X,
  CreditCard,
  Archive,
  TrendingDown,
  Tag,
  BarChart3,
  Wallet,
  Scissors,
  ChevronLeft,
  ChevronRight
} from "lucide-react";

interface SidebarProps {
  currentPage: string;
  onPageChange: (page: string) => void;
}

export function Sidebar({ currentPage, onPageChange }: SidebarProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const { profile } = useProfile();
  const { shop } = useShopContext();
  const { t } = useI18n();

  const shopTitle = shop?.name || "Barber Hub";
  const shopSubtitle = shop?.city ? `${shop.city}, ${shop.country || t("Algeria")}` : t("Salon Management");
  const shopLogoUrl = shop?.logo_url || "";

  useEffect(() => {
    setLogoFailed(false);
  }, [shopLogoUrl]);

  const displayName = profile?.full_name || "Liam Gallagher";
  const displayRole = t("Shop Owner");
  const displayAvatar = profile?.avatar_url || "";

  const getInitials = (name: string) => {
    if (!name) return "LG";
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const handleNavigationClick = (pageId: string) => {
    if (!isExpanded) {
      setIsExpanded(true);
      // Delay the page change to allow expansion animation
      setTimeout(() => onPageChange(pageId), 150);
    } else {
      onPageChange(pageId);
    }
  };

  const navigationGroups = [
    {
      label: "OPERATIONS",
      items: [
        {
          id: "dashboard",
          name: "Dashboard",
          icon: LayoutDashboard,
          description: "Overview & stats"
        },
        {
          id: "appointments",
          name: "Calendar",
          icon: Calendar,
          description: "Booking system"
        },
        {
          id: "pos",
          name: "POS / Checkout",
          icon: CreditCard,
          description: "Point of sale"
        }
      ]
    },
    {
      label: "MANAGEMENT",
      items: [
        {
          id: "employees",
          name: "Barbers & Staff",
          icon: Scissors,
          description: "Team management"
        },
        {
          id: "clients",
          name: "Customers",
          icon: UserCheck,
          description: "Client database"
        },
        {
          id: "services",
          name: "Services",
          icon: Briefcase,
          description: "Service offerings"
        },
        {
          id: "products",
          name: "Products",
          icon: Package,
          description: "Product catalog"
        },
        {
          id: "inventory",
          name: "Inventory",
          icon: Archive,
          description: "Stock tracking"
        }
      ]
    },
    {
      label: "FINANCE & MARKETING",
      items: [
        {
          id: "expenses",
          name: "Expenses",
          icon: TrendingDown,
          description: "Daily expenses"
        },
        {
          id: "offers",
          name: "Offers & Loyalty",
          icon: Tag,
          description: "Packages & promotions"
        },
        {
          id: "reports",
          name: "Reports",
          icon: BarChart3,
          description: "Analytics & insights"
        },
        {
          id: "payroll",
          name: "Payroll",
          icon: Wallet,
          description: "Salaries & commissions"
        }
      ]
    },
    {
      label: "SYSTEM",
      items: [
        {
          id: "settings",
          name: "Settings",
          icon: Settings,
          description: "Preferences"
        },
        {
          id: "subscription",
          name: "Subscription",
          icon: Zap,
          description: "Billing & Plans"
        }
      ]
    }
  ];

  return (
    <div className="ms-6 my-6">
      <div 
        className={cn(
          "flex flex-col h-[calc(100vh-3rem)] transition-all duration-300 ease-in-out rounded-3xl",
          "bg-gradient-to-b from-sidebar via-sidebar to-sidebar-accent shadow-2xl border border-sidebar-border/20 overflow-hidden",
          isExpanded ? "w-64" : "w-20"
        )}
      >
        {/* Header with Logo */}
        <div className="p-6 flex flex-col items-center relative">
          {/* Toggle button - always visible */}
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="absolute top-4 end-4 w-8 h-8 bg-sidebar-accent/50 hover:bg-sidebar-primary/80 rounded-full flex items-center justify-center transition-all duration-200 hover:scale-110 group/toggle"
            title={isExpanded ? t("Collapse sidebar") : t("Expand sidebar")}
          >
            {isExpanded ? (
              <ChevronLeft className="w-4 h-4 text-sidebar-foreground/80 group-hover/toggle:text-sidebar-primary-foreground transition-colors" />
            ) : (
              <ChevronRight className="w-4 h-4 text-sidebar-foreground/80 group-hover/toggle:text-sidebar-primary-foreground transition-colors" />
            )}
          </button>
          
          <div className="w-12 h-12 bg-gradient-to-br from-sidebar-primary to-sidebar-primary/80 rounded-full flex items-center justify-center shadow-lg overflow-hidden">
            {shopLogoUrl && !logoFailed ? (
              <img
                src={shopLogoUrl}
                alt={shopTitle}
                className="w-full h-full object-cover"
                onError={() => setLogoFailed(true)}
              />
            ) : (
              <Scissors className="w-6 h-6 text-sidebar-primary-foreground" />
            )}
          </div>
          {isExpanded && (
            <div className="mt-3 text-center max-w-[190px] px-1">
              <h2 className="text-sidebar-foreground font-semibold text-base whitespace-nowrap truncate" title={shopTitle}>
                {shopTitle}
              </h2>
              <p className="text-sidebar-foreground/80 text-xs whitespace-nowrap truncate mt-0.5" title={shopSubtitle}>
                {shopSubtitle}
              </p>
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-4 py-4 overflow-y-auto">
          <div className="space-y-6">
            {navigationGroups.map((group, groupIndex) => (
              <div key={groupIndex} className="space-y-2">
                {/* Group Header - only show when expanded */}
                {isExpanded && (
                  <div className="px-4 py-1">
                    <h3 className="text-sidebar-foreground/60 text-[10px] font-semibold tracking-wider uppercase">
                      {t(group.label)}
                    </h3>
                  </div>
                )}

                {/* Divider for collapsed state */}
                {!isExpanded && groupIndex > 0 && (
                  <div className="h-px bg-sidebar-border/20 mx-auto w-8 my-3" />
                )}

                {/* Group Items */}
                <div className="space-y-1.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = currentPage === item.id;

                    return (
                      <div key={item.id} className="relative group">
                        <button
                          onClick={() => handleNavigationClick(item.id)}
                          className={cn(
                            "transition-all duration-300 flex items-center relative overflow-hidden",
                            "hover:scale-105 hover:shadow-lg",
                            isExpanded
                              ? "w-full px-4 py-2.5 justify-start rounded-2xl"
                              : "w-12 h-12 justify-center mx-auto rounded-full",
                            isActive
                              ? "bg-gradient-to-br from-sidebar-primary to-sidebar-primary/80 shadow-lg shadow-sidebar-primary/30 scale-[1.02]"
                              : "bg-gradient-to-br from-sidebar-accent to-sidebar-accent/80 hover:from-sidebar-primary/80 hover:to-sidebar-primary/60"
                          )}
                        >
                          <Icon className={cn(
                            "transition-colors duration-300 flex-shrink-0",
                            "w-5 h-5",
                            isActive
                              ? "text-sidebar-primary-foreground"
                              : "text-sidebar-accent-foreground/90 group-hover:text-sidebar-primary-foreground"
                          )} />

                          {isExpanded && (
                            <div className="ml-3 overflow-hidden">
                              <div className={cn(
                                "font-medium text-sm whitespace-nowrap transition-colors duration-300",
                                isActive
                                  ? "text-sidebar-primary-foreground"
                                  : "text-sidebar-accent-foreground/90 group-hover:text-sidebar-primary-foreground"
                              )}>
                                {t(item.name)}
                              </div>
                              {isActive && (
                                <div className="text-xs text-sidebar-primary-foreground/70 mt-0.5 whitespace-nowrap">
                                  {t(item.description)}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Active indicator */}
                          {isActive && !isExpanded && (
                            <>
                              <div className="absolute inset-0 rounded-full bg-sidebar-primary opacity-20 animate-pulse" />
                              <div className="absolute -end-2 top-1/2 -translate-y-1/2 w-1 h-6 bg-sidebar-primary rounded-l-full" />
                            </>
                          )}

                          {/* Active indicator for expanded state */}
                          {isActive && isExpanded && (
                            <div className="absolute end-2 top-1/2 -translate-y-1/2 w-2 h-2 bg-sidebar-primary-foreground rounded-full animate-pulse" />
                          )}
                        </button>

                        {/* Tooltip for collapsed state */}
                        {!isExpanded && (
                          <div className="absolute start-full ms-4 px-3 py-2 bg-gradient-to-br from-sidebar-primary to-sidebar-primary/90 text-sidebar-primary-foreground rounded-xl opacity-0 group-hover:opacity-100 transition-all duration-300 pointer-events-none whitespace-nowrap z-50 shadow-lg transform translate-x-2 group-hover:translate-x-0">
                            <div className="font-medium text-sm">{t(item.name)}</div>
                            <div className="text-xs opacity-75 mt-1">{t(item.description)}</div>
                            {/* Tooltip arrow */}
                            <div className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1 w-2 h-2 bg-sidebar-primary rotate-45" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </nav>

        {/* User Profile Section */}
        <div className="p-4 flex justify-center">
          <div className="relative group">
            <div 
              className="w-12 h-12 bg-gradient-to-br from-sidebar-primary to-sidebar-primary/80 rounded-full flex items-center justify-center shadow-lg hover:scale-110 transition-all duration-300 cursor-pointer overflow-hidden"
              onClick={() => onPageChange("settings")}
              title={t("View Profile Settings")}
            >
              {displayAvatar ? (
                <img
                  src={displayAvatar}
                  alt={displayName}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = "none";
                  }}
                />
              ) : (
                <span className="text-sidebar-primary-foreground font-semibold text-base">
                  {getInitials(displayName)}
                </span>
              )}
            </div>
            
            {/* Profile tooltip for collapsed state */}
            {!isExpanded && (
              <div className="absolute start-full ms-4 px-3 py-2 bg-gradient-to-br from-sidebar-primary to-sidebar-primary/90 text-sidebar-primary-foreground rounded-xl opacity-0 group-hover:opacity-100 transition-all duration-300 pointer-events-none whitespace-nowrap z-50 shadow-lg transform translate-x-2 group-hover:translate-x-0">
                <div className="font-medium text-sm">{displayName}</div>
                <div className="text-xs opacity-75 mt-1">{displayRole}</div>
                {/* Tooltip arrow */}
                <div className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1 w-2 h-2 bg-sidebar-primary rotate-45" />
              </div>
            )}

            {/* Profile info for expanded state */}
            {isExpanded && (
              <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 text-center pointer-events-none">
                <div className="text-sidebar-foreground font-medium text-sm whitespace-nowrap max-w-[180px] truncate">
                  {displayName}
                </div>
                <div className="text-sidebar-foreground/80 text-xs whitespace-nowrap">
                  {displayRole}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
import { useState, useEffect, useMemo } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Separator } from "./ui/separator";
import { ScrollArea } from "./ui/scroll-area";
import { Modal } from "./ui/modal";
import { Search, ShoppingCart, Plus, Minus, Trash2, CreditCard, Banknote, CheckCircle2 } from "lucide-react";

import { productsService, Product } from "../../services/supabase/products.service";
import { servicesService, Service } from "../../services/supabase/services.service";
import { clientsService, Client } from "../../services/supabase/clients.service";
import { employeesService, Employee } from "../../services/supabase/employees.service";
import { salesService, Sale } from "../../services/supabase/sales.service";
import { useShopContext } from "../../contexts/ShopContext";
import { useI18n } from "../../i18n";

type CartItemType = "product" | "service";

interface CartItem {
  id: string;
  type: CartItemType;
  name: string;
  price: number;
  quantity: number;
  stock?: number;
  employeeId?: string;
}

export function POS() {
  const { t } = useI18n();
  const { shop } = useShopContext();
  const [products, setProducts] = useState<Product[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"services" | "products">("services");

  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedClient, setSelectedClient] = useState<string>("");
  const [selectedEmployee, setSelectedEmployee] = useState<string>("none");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card">("card");
  const [paymentStatus, setPaymentStatus] = useState<"paid" | "unpaid">("paid");
  const [checkingOut, setCheckingOut] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Sale | null>(null);

  const currency = shop?.currency || "DZD";
  const taxRatePercent = Number(shop?.tax_rate ?? 19);
  const taxRate = Number.isFinite(taxRatePercent) ? taxRatePercent / 100 : 0.19;
  const formatMoney = (value: number) =>
    new Intl.NumberFormat("en-DZ", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);

  useEffect(() => {
    const onError = (error?: Error) => {
      if (error) setLoadError(error.message);
    };

    const unsubProducts = productsService.subscribeToProducts((data, error) => {
      onError(error);
      if (!error) setProducts(data);
    });
    const unsubServices = servicesService.subscribeToServices((data, error) => {
      onError(error);
      if (!error) setServices(data);
    });
    const unsubClients = clientsService.subscribeToClients((data, error) => {
      onError(error);
      if (!error) setClients(data);
    });
    const unsubEmployees = employeesService.subscribeToEmployees((data, error) => {
      onError(error);
      if (!error) setEmployees(data.filter((e) => e.status === "active"));
    });

    return () => {
      unsubProducts();
      unsubServices();
      unsubClients();
      unsubEmployees();
    };
  }, []);

  const filteredServices = useMemo(
    () => services.filter((s) => s.active && s.name.toLowerCase().includes(searchQuery.toLowerCase())),
    [services, searchQuery]
  );

  const filteredProducts = useMemo(
    () =>
      products.filter(
        (p) =>
          p.stock > 0 &&
          p.status !== "out-of-stock" &&
          p.name.toLowerCase().includes(searchQuery.toLowerCase())
      ),
    [products, searchQuery]
  );

  const addToCart = (item: Product | Service, type: CartItemType) => {
    const existing = cart.find((i) => i.id === item.id && i.type === type && (i.employeeId || "") === (selectedEmployee && selectedEmployee !== "none" ? selectedEmployee : ""));
    const stock = type === "product" ? (item as Product).stock : undefined;

    if (stock !== undefined && (existing?.quantity ?? 0) + 1 > stock) {
      setNotice(t("Only {count} left in stock for {name}.", { count: stock, name: item.name }));
      return;
    }

    setNotice(null);
    const price =
      type === "product"
        ? (item as Product).price * (1 - ((item as Product).discount || 0) / 100)
        : item.price;

    const employeeId = selectedEmployee && selectedEmployee !== "none" ? selectedEmployee : undefined;

    if (existing) {
      setCart((prev) =>
        prev.map((i) =>
          i.id === item.id && i.type === type && (i.employeeId || "") === (employeeId || "") ? { ...i, quantity: i.quantity + 1 } : i
        )
      );
      return;
    }

    setCart((prev) => [
      ...prev,
      {
        id: item.id!,
        type,
        name: item.name,
        price,
        quantity: 1,
        stock,
        employeeId,
      },
    ]);
  };

  const updateQuantity = (id: string, type: CartItemType, employeeId: string | undefined, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (!(item.id === id && item.type === type && (item.employeeId || "") === (employeeId || ""))) return item;
          const next = Math.max(0, item.quantity + delta);
          if (delta > 0 && item.stock !== undefined && next > item.stock) {
            setNotice(t("Only {count} left in stock for {name}.", { count: item.stock, name: item.name }));
            return item;
          }
          return { ...item, quantity: next };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const removeFromCart = (id: string, type: CartItemType, employeeId: string | undefined) => {
    setCart((prev) => prev.filter((item) => !(item.id === id && item.type === type && (item.employeeId || "") === (employeeId || ""))));
  };

  const subtotal = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const tax = Math.round(subtotal * taxRate * 100) / 100;
  const total = subtotal + tax;

  const handleCheckout = async () => {
    if (cart.length === 0) return;

    try {
      setCheckingOut(true);
      setNotice(null);

      const sale = await salesService.createSale({
        clientId: selectedClient && selectedClient !== "walk-in" ? selectedClient : null,
        paymentMethod,
        paymentStatus,
        items: cart.map((item) => ({
          type: item.type,
          id: item.id,
          quantity: item.quantity,
          employeeId: item.employeeId || null,
        })),
      });

      setReceipt(sale);
      setCart([]);
      setSelectedClient("");
      setPaymentStatus("paid");
    } catch (error: any) {
      console.error("Checkout failed:", error);
      setNotice(error.message || t("Could not record the sale."));
    } finally {
      setCheckingOut(false);
    }
  };

  const receiptClient = clients.find((c) => c.id === receipt?.clientId);

  return (
    <div className="h-[calc(100vh-2rem)] flex gap-6">
      {/* Left Pane - Catalog */}
      <div className="flex-1 flex flex-col gap-4 min-w-[500px]">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-foreground">{t("Point of Sale")}</h1>
            <p className="text-muted-foreground mt-1">{t("Select items to add to cart")}</p>
          </div>
          <div className="relative w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder={t("Search services or products...")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>

        {loadError && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600">
            {loadError}
          </div>
        )}

        <div className="flex gap-2 p-1 bg-muted/50 rounded-lg w-fit">
          <Button
            variant={activeTab === "services" ? "default" : "ghost"}
            className="w-32"
            onClick={() => setActiveTab("services")}
          >
            {t("Services")}
          </Button>
          <Button
            variant={activeTab === "products" ? "default" : "ghost"}
            className="w-32"
            onClick={() => setActiveTab("products")}
          >
            {t("Products")}
          </Button>
        </div>

        <ScrollArea className="flex-1 bg-card rounded-xl border p-4 shadow-sm">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {activeTab === "services" &&
              filteredServices.map((service) => (
                <Card
                  key={service.id}
                  className="cursor-pointer hover:border-primary/50 transition-colors"
                  onClick={() => addToCart(service, "service")}
                >
                  <CardHeader className="p-4 pb-2">
                    <div className="flex justify-between items-start gap-2">
                      <CardTitle className="text-base line-clamp-2">{service.name}</CardTitle>
                      <Badge variant="secondary" className="shrink-0">
                        {service.category}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 pt-0">
                    <div className="flex justify-between items-center mt-2">
                      <span className="font-semibold text-lg">{formatMoney(service.price)}</span>
                      <span className="text-sm text-muted-foreground">{t("{duration}m", { duration: service.duration })}</span>
                    </div>
                  </CardContent>
                </Card>
              ))}

            {activeTab === "products" &&
              filteredProducts.map((product) => (
                <Card
                  key={product.id}
                  className="cursor-pointer hover:border-primary/50 transition-colors"
                  onClick={() => addToCart(product, "product")}
                >
                  <CardHeader className="p-4 pb-2">
                    <div className="flex justify-between items-start gap-2">
                      <CardTitle className="text-base line-clamp-2">{product.name}</CardTitle>
                      <Badge variant="secondary" className="shrink-0">
                        {product.category}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 pt-0">
                    <div className="flex justify-between items-center mt-2">
                      <div>
                        <span className="font-semibold text-lg">
                          {formatMoney(product.price * (1 - (product.discount || 0) / 100))}
                        </span>
                        {product.discount ? (
                          <span className="ml-2 text-xs text-muted-foreground line-through">
                            {formatMoney(product.price)}
                          </span>
                        ) : null}
                      </div>
                      <span className="text-sm text-muted-foreground">{t("{count} in stock", { count: product.stock })}</span>
                    </div>
                  </CardContent>
                </Card>
              ))}

            {((activeTab === "services" && filteredServices.length === 0) ||
              (activeTab === "products" && filteredProducts.length === 0)) && (
              <div className="col-span-full py-12 text-center text-muted-foreground">
                {t("No items found matching your search.")}
              </div>
            )}
          </div>
        </ScrollArea>
      </div>

      {/* Right Pane - Cart */}
      <Card className="w-[400px] flex flex-col h-full shadow-lg border-primary/10">
        <CardHeader className="pb-4 bg-muted/30">
          <div className="flex items-center gap-2 mb-4">
            <ShoppingCart className="w-5 h-5 text-primary" />
            <CardTitle>{t("Current Sale")}</CardTitle>
          </div>

          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">
              {t("Select Client (Optional)")}
            </Label>
            <Select value={selectedClient} onValueChange={setSelectedClient}>
              <SelectTrigger className="bg-background">
                <SelectValue placeholder={t("Walk-in Customer")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="walk-in">{t("Walk-in Customer")}</SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={c.id!}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 mt-3">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">
              {t("Barber (for commission)")}
            </Label>
            <Select value={selectedEmployee} onValueChange={setSelectedEmployee}>
              <SelectTrigger className="bg-background">
                <SelectValue placeholder={t("No barber / unassigned")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("No barber / unassigned")}</SelectItem>
                {employees.map((e) => (
                  <SelectItem key={e.id} value={e.id!}>
                    {e.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <Separator />

        <ScrollArea className="flex-1 p-4">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-muted-foreground space-y-3 mt-20">
              <ShoppingCart className="w-12 h-12 opacity-20" />
              <p>{t("Your cart is empty")}</p>
            </div>
          ) : (
            <div className="space-y-4">
              {cart.map((item) => (
                <div
                  key={`${item.type}-${item.id}`}
                  className="flex items-start justify-between gap-3 p-3 bg-muted/30 rounded-lg border border-transparent hover:border-border transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{item.name}</p>
                    <p className="text-muted-foreground text-xs capitalize">{item.type === "product" ? t("Product") : t("Service")}{item.employeeId ? ` • ${employees.find(e=>e.id===item.employeeId)?.name || t("Barber")}` : ''}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-6 w-6 rounded-full"
                        onClick={() => updateQuantity(item.id, item.type, item.employeeId, -1)}
                      >
                        <Minus className="w-3 h-3" />
                      </Button>
                      <span className="text-sm font-medium w-4 text-center">{item.quantity}</span>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-6 w-6 rounded-full"
                        onClick={() => updateQuantity(item.id, item.type, item.employeeId, 1)}
                      >
                        <Plus className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className="font-semibold">{formatMoney(item.price * item.quantity)}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-red-500 hover:text-red-600 hover:bg-red-50"
                      onClick={() => removeFromCart(item.id, item.type, item.employeeId)}
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>

        <div className="bg-muted/30 p-4 space-y-4">
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("Subtotal")}</span>
              <span>{formatMoney(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("VAT ({rate}%)", { rate: taxRatePercent })}</span>
              <span>{formatMoney(tax)}</span>
            </div>
            <Separator className="my-2" />
            <div className="flex justify-between text-lg font-bold">
              <span>{t("Total")}</span>
              <span>{formatMoney(total)}</span>
            </div>
          </div>

          {notice && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600">
              {notice}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <Button
              variant={paymentMethod === "cash" ? "default" : "outline"}
              className="w-full"
              onClick={() => setPaymentMethod("cash")}
            >
              <Banknote className="w-4 h-4 mr-2" />
              {t("Cash")}
            </Button>
            <Button
              variant={paymentMethod === "card" ? "default" : "outline"}
              className="w-full"
              onClick={() => setPaymentMethod("card")}
            >
              <CreditCard className="w-4 h-4 mr-2" />
              {t("Card")}
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant={paymentStatus === "paid" ? "default" : "outline"} className="w-full" onClick={() => setPaymentStatus("paid")}>{t("Paid")}</Button>
            <Button variant={paymentStatus === "unpaid" ? "default" : "outline"} className="w-full" onClick={() => setPaymentStatus("unpaid")}>{t("Unpaid")}</Button>
          </div>

          <Button
            size="lg"
            className="w-full text-lg h-14"
            disabled={cart.length === 0 || checkingOut}
            onClick={handleCheckout}
          >
            {checkingOut ? t("Recording...") : t("Charge {amount}", { amount: formatMoney(total) })}
          </Button>
        </div>
      </Card>

      <Modal
        isOpen={!!receipt}
        onClose={() => setReceipt(null)}
        title={t("Sale recorded")}
        description={receipt ? t("Receipt {id}", { id: receipt.id.slice(0, 8).toUpperCase() }) : undefined}
        footer={
          <Button onClick={() => setReceipt(null)}>
            <CheckCircle2 className="w-4 h-4 mr-2" />
            {t("New sale")}
          </Button>
        }
      >
        {receipt && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">{t("Client")}</span>
              <span className="font-medium">{receiptClient?.name || t("Walk-in Customer")}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">{t("Payment")}</span>
              <span className="font-medium capitalize">{receipt.paymentMethod === "cash" ? t("Cash") : t("Card")}</span>
            </div>
            <Separator />
            <div className="space-y-3">
              {receipt.items.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3 text-sm">
                  <div>
                    <p className="font-medium">{item.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.quantity} × {formatMoney(item.unitPrice)}
                    </p>
                  </div>
                  <span className="font-semibold">{formatMoney(item.lineTotal)}</span>
                </div>
              ))}
            </div>
            <Separator />
            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("Subtotal")}</span>
                <span>{formatMoney(receipt.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("VAT")}</span>
                <span>{formatMoney(receipt.tax)}</span>
              </div>
              <div className="flex justify-between text-lg font-bold pt-2">
                <span>{t("Total")}</span>
                <span>{formatMoney(receipt.total)}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

import { useState, useEffect, useMemo } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "./ui/card";
import { Separator } from "./ui/separator";
import { ScrollArea } from "./ui/scroll-area";
import { Search, ShoppingCart, User, Plus, Minus, Trash2, CreditCard, Banknote } from "lucide-react";

import { productsService, Product } from "../../services/supabase/products.service";
import { servicesService, Service } from "../../services/supabase/services.service";
import { clientsService, Client } from "../../services/supabase/clients.service";

type CartItemType = "product" | "service";

interface CartItem {
  id: string;
  type: CartItemType;
  name: string;
  price: number;
  quantity: number;
  discount?: number;
}

export function POS() {
  const [products, setProducts] = useState<Product[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [clients, setClients] = useState<Client[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"services" | "products">("services");
  
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedClient, setSelectedClient] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card">("card");
  const [checkingOut, setCheckingOut] = useState(false);

  useEffect(() => {
    const unsubProducts = productsService.subscribeToProducts(setProducts);
    const unsubServices = servicesService.subscribeToServices(setServices);
    const unsubClients = clientsService.subscribeToClients(setClients);
    
    return () => {
      unsubProducts();
      unsubServices();
      unsubClients();
    };
  }, []);

  const filteredServices = useMemo(() => {
    return services.filter(s => 
      s.active && s.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [services, searchQuery]);

  const filteredProducts = useMemo(() => {
    return products.filter(p => 
      p.status !== "out-of-stock" && p.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [products, searchQuery]);

  const addToCart = (item: Product | Service, type: CartItemType) => {
    setCart(prev => {
      const existing = prev.find(i => i.id === item.id && i.type === type);
      if (existing) {
        return prev.map(i => i.id === item.id && i.type === type ? { ...i, quantity: i.quantity + 1 } : i);
      }
      return [...prev, {
        id: item.id!,
        type,
        name: item.name,
        price: item.price,
        quantity: 1,
        // @ts-ignore
        discount: item.discount
      }];
    });
  };

  const updateQuantity = (id: string, type: CartItemType, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.id === id && item.type === type) {
        const newQ = Math.max(0, item.quantity + delta);
        return { ...item, quantity: newQ };
      }
      return item;
    }).filter(item => item.quantity > 0));
  };

  const removeFromCart = (id: string, type: CartItemType) => {
    setCart(prev => prev.filter(item => !(item.id === id && item.type === type)));
  };

  const TAX_RATE = 0.19; // Algerian standard VAT
  const subtotal = cart.reduce((acc, item) => acc + (item.price * item.quantity), 0);
  const tax = subtotal * TAX_RATE;
  const total = subtotal + tax;

  const handleCheckout = async () => {
    if (cart.length === 0) {
      alert("Cart is empty");
      return;
    }

    try {
      setCheckingOut(true);
      if (selectedClient) {
        await clientsService.updateClientStats(selectedClient, total);
      }
      alert(
        `Sale of $${total.toFixed(2)} recorded via ${paymentMethod.toUpperCase()}.`
      );
      setCart([]);
      setSelectedClient("");
    } catch (error: any) {
      console.error("Checkout failed:", error);
      alert(`Could not record the sale: ${error.message || "Unknown error"}`);
    } finally {
      setCheckingOut(false);
    }
  };

  return (
    <div className="h-[calc(100vh-2rem)] flex gap-6">
      {/* Left Pane - Catalog */}
      <div className="flex-1 flex flex-col gap-4 min-w-[500px]">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Point of Sale</h1>
            <p className="text-muted-foreground mt-1">Select items to add to cart</p>
          </div>
          <div className="relative w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input 
              placeholder="Search services or products..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>

        <div className="flex gap-2 p-1 bg-muted/50 rounded-lg w-fit">
          <Button 
            variant={activeTab === "services" ? "default" : "ghost"} 
            className="w-32"
            onClick={() => setActiveTab("services")}
          >
            Services
          </Button>
          <Button 
            variant={activeTab === "products" ? "default" : "ghost"} 
            className="w-32"
            onClick={() => setActiveTab("products")}
          >
            Products
          </Button>
        </div>

        <ScrollArea className="flex-1 bg-card rounded-xl border p-4 shadow-sm">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {activeTab === "services" && filteredServices.map(service => (
              <Card 
                key={service.id} 
                className="cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => addToCart(service, "service")}
              >
                <CardHeader className="p-4 pb-2">
                  <div className="flex justify-between items-start gap-2">
                    <CardTitle className="text-base line-clamp-2">{service.name}</CardTitle>
                    <Badge variant="secondary" className="shrink-0">{service.category}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <div className="flex justify-between items-center mt-2">
                    <span className="font-semibold text-lg">${service.price.toFixed(2)}</span>
                    <span className="text-sm text-muted-foreground">{service.duration}m</span>
                  </div>
                </CardContent>
              </Card>
            ))}

            {activeTab === "products" && filteredProducts.map(product => (
              <Card 
                key={product.id} 
                className="cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => addToCart(product, "product")}
              >
                <CardHeader className="p-4 pb-2">
                  <div className="flex justify-between items-start gap-2">
                    <CardTitle className="text-base line-clamp-2">{product.name}</CardTitle>
                    <Badge variant="secondary" className="shrink-0">{product.category}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <div className="flex justify-between items-center mt-2">
                    <span className="font-semibold text-lg">${product.price.toFixed(2)}</span>
                    <span className="text-sm text-muted-foreground">{product.stock} in stock</span>
                  </div>
                </CardContent>
              </Card>
            ))}
            
            {(activeTab === "services" && filteredServices.length === 0) || 
             (activeTab === "products" && filteredProducts.length === 0) ? (
              <div className="col-span-full py-12 text-center text-muted-foreground">
                No items found matching your search.
              </div>
            ) : null}
          </div>
        </ScrollArea>
      </div>

      {/* Right Pane - Cart */}
      <Card className="w-[400px] flex flex-col h-full shadow-lg border-primary/10">
        <CardHeader className="pb-4 bg-muted/30">
          <div className="flex items-center gap-2 mb-4">
            <ShoppingCart className="w-5 h-5 text-primary" />
            <CardTitle>Current Sale</CardTitle>
          </div>
          
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">Select Client (Optional)</Label>
            <Select value={selectedClient} onValueChange={setSelectedClient}>
              <SelectTrigger className="bg-background">
                <SelectValue placeholder="Walk-in Customer" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="walk-in">Walk-in Customer</SelectItem>
                {clients.map(c => (
                  <SelectItem key={c.id} value={c.id!}>{c.name}</SelectItem>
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
              <p>Your cart is empty</p>
            </div>
          ) : (
            <div className="space-y-4">
              {cart.map(item => (
                <div key={`${item.type}-${item.id}`} className="flex items-start justify-between gap-3 p-3 bg-muted/30 rounded-lg border border-transparent hover:border-border transition-colors">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{item.name}</p>
                    <p className="text-muted-foreground text-xs capitalize">{item.type}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <Button variant="outline" size="icon" className="h-6 w-6 rounded-full" onClick={() => updateQuantity(item.id, item.type, -1)}>
                        <Minus className="w-3 h-3" />
                      </Button>
                      <span className="text-sm font-medium w-4 text-center">{item.quantity}</span>
                      <Button variant="outline" size="icon" className="h-6 w-6 rounded-full" onClick={() => updateQuantity(item.id, item.type, 1)}>
                        <Plus className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className="font-semibold">${(item.price * item.quantity).toFixed(2)}</span>
                    <Button variant="ghost" size="icon" className="h-6 w-6 text-red-500 hover:text-red-600 hover:bg-red-50" onClick={() => removeFromCart(item.id, item.type)}>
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
              <span className="text-muted-foreground">Subtotal</span>
              <span>${subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Tax (19%)</span>
              <span>${tax.toFixed(2)}</span>
            </div>
            <Separator className="my-2" />
            <div className="flex justify-between text-lg font-bold">
              <span>Total</span>
              <span>${total.toFixed(2)}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button 
              variant={paymentMethod === "cash" ? "default" : "outline"}
              className="w-full"
              onClick={() => setPaymentMethod("cash")}
            >
              <Banknote className="w-4 h-4 mr-2" />
              Cash
            </Button>
            <Button 
              variant={paymentMethod === "card" ? "default" : "outline"}
              className="w-full"
              onClick={() => setPaymentMethod("card")}
            >
              <CreditCard className="w-4 h-4 mr-2" />
              Card
            </Button>
          </div>

          <Button 
            size="lg" 
            className="w-full text-lg h-14"
            disabled={cart.length === 0 || checkingOut}
            onClick={handleCheckout}
          >
            {checkingOut ? "Recording..." : `Charge $${total.toFixed(2)}`}
          </Button>
        </div>
      </Card>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createKotOrder,
  deleteKotOrder,
  getAddons,
  getCategories,
  getKotWindowStatus,
  getOrderSettings,
  getProducts,
  getRecentKotOrders,
  lookupKotCustomer,
  type Addon,
  type Category,
  type KotCustomerLookupItem,
  type KotPaymentMode,
  type KotWindowStatusResponse,
  type Order,
  type OrderType,
  type Product,
} from "@/lib/api";
import { KitchenBillModal } from "@/components/orders/kitchen-bill-modal";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Banknote,
  Clock,
  History,
  Loader2,
  Mail,
  MapPin,
  Minus,
  Plus,
  Printer,
  QrCode,
  Search,
  Smartphone,
  Store,
  Trash2,
  Truck,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";

interface CartAddonLine {
  addon: Addon;
  quantity: number;
}

interface CartItemLine {
  key: string;
  product: Product;
  quantity: number;
  addons: CartAddonLine[];
}

interface StandaloneAddonLine {
  addon: Addon;
  quantity: number;
}

const NOTE_PRESETS = [
  "Less Spicy",
  "Extra Spicy",
  "No Onion / Garlic",
  "Pack Separately",
];

const POS_DRAFT_STORAGE_KEY = "nt_pos_draft_v1";

const PAYMENT_OPTIONS: Array<{
  value: KotPaymentMode;
  label: string;
  icon: typeof Banknote;
}> = [
  { value: "cash", label: "Cash", icon: Banknote },
  { value: "upi", label: "UPI", icon: QrCode },
];

export default function KotPosPage() {
  // Menu data
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [addons, setAddons] = useState<Addon[]>([]);
  const [defaultDeliveryFee, setDefaultDeliveryFee] = useState<number>(0);
  const [loadingMenu, setLoadingMenu] = useState(true);

  // Filters
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [foodFilter, setFoodFilter] = useState<"all" | "veg" | "non-veg">("all");
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Cart state
  const [orderType, setOrderType] = useState<OrderType>("pickup");
  const [cartItems, setCartItems] = useState<CartItemLine[]>([]);
  const [standaloneAddons, setStandaloneAddons] = useState<StandaloneAddonLine[]>([]);

  // Customer & Delivery state
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [addressStreet, setAddressStreet] = useState("");
  const [addressFlat, setAddressFlat] = useState("");
  const [addressLandmark, setAddressLandmark] = useState("");
  const [addressCity, setAddressCity] = useState("Thane");
  const [addressPincode, setAddressPincode] = useState("");

  // Customer lookup autocomplete
  const [lookupResults, setLookupResults] = useState<KotCustomerLookupItem[]>([]);
  const [showLookupDropdown, setShowLookupDropdown] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);

  // Billing & Payment
  const [paymentMode, setPaymentMode] = useState<KotPaymentMode>("cash");
  const [initialStatus, setInitialStatus] = useState<"preparing" | "placed">("preparing");
  const [deliveryFeeInput, setDeliveryFeeInput] = useState<string>("0");
  const [discountInput, setDiscountInput] = useState<string>("0");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Recent KOTs & Print Modal
  const [recentKots, setRecentKots] = useState<Order[]>([]);
  const [showRecent, setShowRecent] = useState(false);
  const [printOrderId, setPrintOrderId] = useState<string | null>(null);
  const [deleteTargetKot, setDeleteTargetKot] = useState<Order | null>(null);
  const [deleteKotReason, setDeleteKotReason] = useState("");
  const [deletingKot, setDeletingKot] = useState(false);

  // Ordering Window & Slot Sync
  const [syncWithOrderWindow, setSyncWithOrderWindow] = useState(false);
  const [windowStatus, setWindowStatus] = useState<KotWindowStatusResponse | null>(null);
  const [loadingWindowStatus, setLoadingWindowStatus] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState<string>("");
  const [hasHydratedDraft, setHasHydratedDraft] = useState(false);
  const prevOrderTypeRef = useRef<OrderType | null>(null);

  const loadMenuAndRecent = useCallback(async () => {
    setLoadingMenu(true);
    try {
      const [prodRes, catRes, addonRes, settingsRes, recentRes] = await Promise.all([
        getProducts({ limit: 200 }),
        getCategories(),
        getAddons(),
        getOrderSettings(),
        getRecentKotOrders().catch(() => ({ success: true as const, date: "", orders: [] })),
      ]);
      setProducts(prodRes.products || []);
      setCategories(
        [...(catRes.categories || [])].sort((a, b) => a.displayOrder - b.displayOrder),
      );
      setAddons((addonRes.addons || []).filter((a) => a.isAvailable));
      const fee = settingsRes.settings?.deliveryFee ?? 0;
      setDefaultDeliveryFee(fee);
      setRecentKots(recentRes.orders || []);
    } catch (err: unknown) {
      toast.error("Failed to load menu: " + (err instanceof Error ? err.message : "Unknown error"));
    } finally {
      setLoadingMenu(false);
    }
  }, []);

  useEffect(() => {
    loadMenuAndRecent();
  }, [loadMenuAndRecent]);

  const fetchWindowStatus = useCallback(async () => {
    setLoadingWindowStatus(true);
    try {
      const res = await getKotWindowStatus();
      const slotsList = Array.isArray(res.slots) ? res.slots : [];
      setWindowStatus({ ...res, slots: slotsList });
      setSelectedSlotId((prev) => {
        if (prev && slotsList.some((s) => s.id === prev && !s.isFull)) return prev;
        const firstAvailable = slotsList.find((s) => !s.isFull);
        return firstAvailable?.id || "";
      });
    } catch {
      toast.error("Failed to fetch ordering window status");
    } finally {
      setLoadingWindowStatus(false);
    }
  }, []);

  useEffect(() => {
    if (syncWithOrderWindow) {
      fetchWindowStatus();
    }
  }, [syncWithOrderWindow, fetchWindowStatus]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(POS_DRAFT_STORAGE_KEY);
      if (raw) {
        const draft = JSON.parse(raw);
        if (draft.orderType === "pickup" || draft.orderType === "delivery") {
          setOrderType(draft.orderType);
          prevOrderTypeRef.current = draft.orderType;
        }
        if (Array.isArray(draft.cartItems)) setCartItems(draft.cartItems);
        if (Array.isArray(draft.standaloneAddons)) setStandaloneAddons(draft.standaloneAddons);
        if (typeof draft.customerName === "string") setCustomerName(draft.customerName);
        if (typeof draft.customerPhone === "string") setCustomerPhone(draft.customerPhone);
        if (typeof draft.customerEmail === "string") setCustomerEmail(draft.customerEmail);
        if (typeof draft.addressStreet === "string") setAddressStreet(draft.addressStreet);
        if (typeof draft.addressFlat === "string") setAddressFlat(draft.addressFlat);
        if (typeof draft.addressLandmark === "string") setAddressLandmark(draft.addressLandmark);
        if (typeof draft.addressCity === "string") setAddressCity(draft.addressCity);
        if (typeof draft.addressPincode === "string") setAddressPincode(draft.addressPincode);
        if (draft.paymentMode === "cash" || draft.paymentMode === "upi") {
          setPaymentMode(draft.paymentMode);
        }
        if (draft.initialStatus === "preparing" || draft.initialStatus === "placed") {
          setInitialStatus(draft.initialStatus);
        }
        if (typeof draft.deliveryFeeInput === "string") setDeliveryFeeInput(draft.deliveryFeeInput);
        if (typeof draft.discountInput === "string") setDiscountInput(draft.discountInput);
        if (typeof draft.notes === "string") setNotes(draft.notes);
        if (typeof draft.syncWithOrderWindow === "boolean") {
          setSyncWithOrderWindow(draft.syncWithOrderWindow);
        }
        if (typeof draft.selectedSlotId === "string") setSelectedSlotId(draft.selectedSlotId);
      }
    } catch {
      // Ignore malformed localStorage draft
    } finally {
      setHasHydratedDraft(true);
    }
  }, []);

  useEffect(() => {
    if (!hasHydratedDraft) return;
    try {
      localStorage.setItem(
        POS_DRAFT_STORAGE_KEY,
        JSON.stringify({
          orderType,
          cartItems,
          standaloneAddons,
          customerName,
          customerPhone,
          customerEmail,
          addressStreet,
          addressFlat,
          addressLandmark,
          addressCity,
          addressPincode,
          paymentMode,
          initialStatus,
          deliveryFeeInput,
          discountInput,
          notes,
          syncWithOrderWindow,
          selectedSlotId,
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    hasHydratedDraft,
    orderType,
    cartItems,
    standaloneAddons,
    customerName,
    customerPhone,
    customerEmail,
    addressStreet,
    addressFlat,
    addressLandmark,
    addressCity,
    addressPincode,
    paymentMode,
    initialStatus,
    deliveryFeeInput,
    discountInput,
    notes,
    syncWithOrderWindow,
    selectedSlotId,
  ]);

  // Sync delivery fee default when switching orderType
  useEffect(() => {
    if (!hasHydratedDraft) return;
    if (prevOrderTypeRef.current === null) {
      prevOrderTypeRef.current = orderType;
      return;
    }
    if (prevOrderTypeRef.current !== orderType) {
      prevOrderTypeRef.current = orderType;
      setDeliveryFeeInput(orderType === "delivery" ? String(defaultDeliveryFee) : "0");
    }
  }, [orderType, defaultDeliveryFee, hasHydratedDraft]);

  // Keyboard shortcuts: "/" focuses search, "Esc" clears search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if (e.key === "/" && !isInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape" && document.activeElement === searchInputRef.current) {
        setSearch("");
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    

  return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Debounced customer phone/name lookup
  useEffect(() => {
    const query = customerPhone.trim();
    if (query.length < 3) {
      setLookupResults([]);
      setShowLookupDropdown(false);
      return;
    }

    const timer = setTimeout(async () => {
      setLookupLoading(true);
      try {
        const res = await lookupKotCustomer(query);
        setLookupResults(res.customers || []);
        setShowLookupDropdown((res.customers || []).length > 0);
      } catch {
        setLookupResults([]);
      } finally {
        setLookupLoading(false);
      }
    }, 220);

    

  return () => clearTimeout(timer);
  }, [customerPhone]);

  const applyCustomerSuggestion = (
    cust: KotCustomerLookupItem,
    addr?: KotCustomerLookupItem["addresses"][number],
  ) => {
    setCustomerName(cust.name || "");
    setCustomerPhone(cust.phone || "");
    setCustomerEmail(cust.email || "");
    const chosenAddr = addr || cust.addresses[0];
    if (chosenAddr) {
      setAddressStreet(
        [chosenAddr.addressLine1 || chosenAddr.building, chosenAddr.addressLine2 || chosenAddr.street]
          .filter(Boolean)
          .join(", ") || chosenAddr.street,
      );
      setAddressFlat(
        [chosenAddr.flatNumber || chosenAddr.apartment, chosenAddr.wing ? `Wing ${chosenAddr.wing}` : ""]
          .filter(Boolean)
          .join(", "),
      );
      setAddressLandmark(chosenAddr.landmark || "");
      setAddressCity(chosenAddr.city || "Thane");
      setAddressPincode(chosenAddr.pincode || "");
    }
    setShowLookupDropdown(false);
    toast.success(`Loaded ${cust.name}`);
  };

  // Filtered products
  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== "all" && selectedCategory !== "__addons__" && p.categoryId !== selectedCategory) {
        return false;
      }
      if (foodFilter !== "all" && (p.type || "veg") !== foodFilter) {
        return false;
      }
      if (q) {
        

  return (
          p.name.toLowerCase().includes(q) ||
          p.categorySlug.toLowerCase().includes(q) ||
          (p.description || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, selectedCategory, foodFilter, search]);

  const productQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cartItems) {
      map.set(item.product.id, (map.get(item.product.id) || 0) + item.quantity);
    }
    return map;
  }, [cartItems]);

  // Cart manipulation helpers
  const addProductToCart = (product: Product) => {
    if (!product.isAvailable) {
      toast.error(`${product.name} is currently out of stock`);
      return;
    }
    setCartItems((prev) => {
      const idx = prev.findIndex((c) => c.product.id === product.id && c.addons.length === 0);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx]!, quantity: next[idx]!.quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          key: `${product.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          product,
          quantity: 1,
          addons: [],
        },
      ];
    });
  };

  const decrementProduct = (productId: string) => {
    setCartItems((prev) => {
      const idx = prev.findLastIndex((c) => c.product.id === productId);
      if (idx < 0) return prev;
      const target = prev[idx]!;
      if (target.quantity <= 1) {
        return prev.filter((_, i) => i !== idx);
      }
      const next = [...prev];
      next[idx] = { ...target, quantity: target.quantity - 1 };
      return next;
    });
  };

  const updateLineQty = (key: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((line) => (line.key === key ? { ...line, quantity: line.quantity + delta } : line))
        .filter((line) => line.quantity > 0),
    );
  };

  const toggleLineAddon = (lineKey: string, addon: Addon, delta: number) => {
    setCartItems((prev) =>
      prev.map((line) => {
        if (line.key !== lineKey) return line;
        const existingIdx = line.addons.findIndex((a) => a.addon.id === addon.id);
        let nextAddons = [...line.addons];
        if (existingIdx >= 0) {
          const updatedQty = nextAddons[existingIdx]!.quantity + delta;
          if (updatedQty <= 0) {
            nextAddons = nextAddons.filter((_, i) => i !== existingIdx);
          } else {
            nextAddons[existingIdx] = { ...nextAddons[existingIdx]!, quantity: updatedQty };
          }
        } else if (delta > 0) {
          nextAddons.push({ addon, quantity: delta });
        }
        return { ...line, addons: nextAddons };
      }),
    );
  };

  const addStandaloneAddon = (addon: Addon, delta: number) => {
    setStandaloneAddons((prev) => {
      const idx = prev.findIndex((a) => a.addon.id === addon.id);
      if (idx >= 0) {
        const nextQty = prev[idx]!.quantity + delta;
        if (nextQty <= 0) return prev.filter((_, i) => i !== idx);
        const next = [...prev];
        next[idx] = { ...next[idx]!, quantity: nextQty };
        return next;
      }
      if (delta > 0) return [...prev, { addon, quantity: delta }];
      return prev;
    });
  };

  const toggleNotePreset = (preset: string) => {
    setNotes((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return preset;
      if (trimmed.toLowerCase().includes(preset.toLowerCase())) return prev;
      return `${trimmed}, ${preset}`;
    });
  };

  const clearCart = () => {
    setCartItems([]);
    setStandaloneAddons([]);
    setCustomerName("");
    setCustomerPhone("");
    setCustomerEmail("");
    setAddressStreet("");
    setAddressFlat("");
    setAddressLandmark("");
    setAddressPincode("");
    setDiscountInput("0");
    setNotes("");
    setDeliveryFeeInput(orderType === "delivery" ? String(defaultDeliveryFee) : "0");
  };

  // Totals
  const itemTotal = useMemo(() => {
    const itemsSum = cartItems.reduce((sum, line) => {
      const addonsSum = line.addons.reduce((aSum, a) => aSum + a.addon.price * a.quantity, 0);
      return sum + line.product.price * line.quantity + addonsSum;
    }, 0);
    const standaloneSum = standaloneAddons.reduce(
      (sum, a) => sum + a.addon.price * a.quantity,
      0,
    );
    return itemsSum + standaloneSum;
  }, [cartItems, standaloneAddons]);

  const totalCount = useMemo(() => {
    

  return (
      cartItems.reduce((sum, l) => sum + l.quantity, 0) +
      standaloneAddons.reduce((sum, a) => sum + a.quantity, 0)
    );
  }, [cartItems, standaloneAddons]);

  const deliveryFee =
    orderType === "delivery" ? Math.max(0, Number(deliveryFeeInput) || 0) : 0;
  const discount = Math.min(
    Math.max(0, Number(discountInput) || 0),
    itemTotal + deliveryFee,
  );
  const grandTotal = Math.max(0, itemTotal + deliveryFee - discount);

  const handleSubmitKot = async (openPrintAfter: boolean) => {
    if (cartItems.length === 0 && standaloneAddons.length === 0) {
      toast.error("Add at least one item to create a KOT");
      return;
    }

    const emailVal = customerEmail.trim();
    if (!emailVal || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      toast.error("Enter a valid customer email address");
      return;
    }

    if (orderType === "delivery") {
      const cleanPhone = customerPhone.replace(/[\s\-\+\(\)]/g, "");
      if (!/^\d{10,15}$/.test(cleanPhone)) {
        toast.error("Enter a valid 10-digit customer phone number for delivery");
        return;
      }
      if (!addressStreet.trim()) {
        toast.error("Enter a delivery street / building address");
        return;
      }
    }

    if (syncWithOrderWindow) {
      if (windowStatus && !windowStatus.window.isOpen) {
        toast.error(windowStatus.window.message || "Ordering window is currently closed");
        return;
      }
      if (!selectedSlotId) {
        toast.error("Select a dispatch slot");
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await createKotOrder({
        orderType,
        items: cartItems.map((line) => ({
          productId: line.product.id,
          quantity: line.quantity,
          ...(line.addons.length > 0
            ? {
                addons: line.addons.map((a) => ({
                  addonId: a.addon.id,
                  quantity: a.quantity,
                })),
              }
            : {}),
        })),
        ...(standaloneAddons.length > 0
          ? {
              addons: standaloneAddons.map((a) => ({
                addonId: a.addon.id,
                quantity: a.quantity,
              })),
            }
          : {}),
        customer: {
          name: customerName.trim() || undefined,
          phone: customerPhone.trim() || undefined,
          email: customerEmail.trim() || undefined,
        },
        ...(orderType === "delivery"
          ? {
              address: {
                flatNumber: addressFlat.trim() || undefined,
                street: addressStreet.trim(),
                addressLine2: addressStreet.trim(),
                landmark: addressLandmark.trim() || undefined,
                city: addressCity.trim() || "Thane",
                pincode: addressPincode.trim() || undefined,
              },
            }
          : {}),
        paymentMode,
        initialStatus,
        discount,
        deliveryFee,
        notes: notes.trim() || undefined,
        ...(syncWithOrderWindow
          ? {
              syncWithOrderWindow: true,
              dispatchDate: windowStatus?.dispatchDate,
              dispatchSlotId: selectedSlotId,
            }
          : { syncWithOrderWindow: false }),
      });

      toast.success(res.message || `POS order ${res.order.kotNumber || res.order.orderNumber} placed!`);
      setRecentKots((prev) => [res.order, ...prev].slice(0, 25));
      clearCart();
      if (syncWithOrderWindow) {
        fetchWindowStatus();
      }
      if (openPrintAfter) {
        setPrintOrderId(res.order.id);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to place POS order");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteKot = async () => {
    if (!deleteTargetKot || deleteKotReason.trim().length < 5) return;
    setDeletingKot(true);
    try {
      const res = await deleteKotOrder(deleteTargetKot.id, deleteKotReason.trim());
      toast.success(res.message || "POS order deleted & logged");
      setRecentKots((prev) => prev.filter((o) => o.id !== deleteTargetKot.id));
      setDeleteTargetKot(null);
      setDeleteKotReason("");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete POS order");
    } finally {
      setDeletingKot(false);
    }
  };

  

  return (
    <div className="space-y-4">
      {/* ─── Header & Recent KOTs Toggle ──────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
            Counter POS
            <Badge variant="outline" className="font-mono text-[10px] border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              Counter Order
            </Badge>
          </h2>
          <p className="text-xs text-muted-foreground">
            Fast counter billing for Take Away &amp; Delivery. Press <kbd className="px-1 py-0.5 rounded bg-muted text-[10px] font-mono">/</kbd> to search items.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs cursor-pointer select-none">
            <Switch
              checked={syncWithOrderWindow}
              onCheckedChange={(checked) => setSyncWithOrderWindow(checked)}
            />
            <span className="font-medium text-foreground">Sync Ordering Window</span>
            {syncWithOrderWindow && windowStatus && (
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                  windowStatus.window.isOpen
                    ? "bg-emerald-500/15 text-emerald-500"
                    : "bg-destructive/15 text-destructive"
                }`}
              >
                {windowStatus.window.isOpen ? "Open" : "Closed"}
              </span>
            )}
          </label>

          <Button
            variant={showRecent ? "default" : "outline"}
            size="sm"
            onClick={() => setShowRecent((v) => !v)}
            className="gap-1.5 text-xs"
          >
            <History className="h-3.5 w-3.5" />
            Today&apos;s POS Orders ({recentKots.length})
          </Button>
        </div>
      </div>

      {/* ─── Collapsible Recent POS Orders Strip ──────────────────────── */}
      {showRecent && (
        <Card className="border-border/60">
          <CardHeader className="py-2.5 px-4 border-b">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Today&apos;s POS Orders — Click Print KOT to Reprint
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3">
            {recentKots.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-3">
                No counter POS orders placed today yet.
              </p>
            ) : (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {recentKots.map((kot) => (
                  <div
                    key={kot.id}
                    className="min-w-[220px] max-w-[240px] rounded-lg border bg-card p-2.5 flex flex-col justify-between gap-2 shrink-0"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-xs">
                            {kot.kotNumber || kot.orderNumber}
                          </span>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            ({kot.orderNumber})
                          </span>
                        </div>
                        <p className="text-xs font-medium truncate max-w-[140px]">
                          {kot.customer.name}
                        </p>
                      </div>
                      <OrderStatusBadge status={kot.status} />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="flex items-center gap-1">
                        {kot.orderType === "pickup" ? (
                          <Store className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Truck className="h-3 w-3 text-blue-500" />
                        )}
                        {kot.orderType === "pickup" ? "Take Away" : "Delivery"}
                      </span>
                      <span className="font-mono font-bold text-foreground">
                        ₹{kot.totalAmount}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs flex-1 gap-1"
                        onClick={() => setPrintOrderId(kot.id)}
                      >
                        <Printer className="h-3 w-3" />
                        Print KOT
                      </Button>
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-7 w-7 text-destructive hover:bg-destructive/10 shrink-0"
                        onClick={() => setDeleteTargetKot(kot)}
                        title="Delete POS order"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ─── Main Split POS Grid ──────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT: Menu Browser (7 cols on lg) */}
        <div className="lg:col-span-7 space-y-3">
          {/* Search & Diet Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search momos, thukpa, dishes... (/)"
                className="pl-8 pr-8 h-9 text-sm"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center rounded-md border bg-muted/40 p-0.5 text-xs">
              {(["all", "veg", "non-veg"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFoodFilter(f)}
                  className={`px-2.5 py-1 rounded-sm font-medium capitalize transition-colors cursor-pointer ${
                    foodFilter === f
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {f === "all" ? "All" : f === "veg" ? "Veg" : "Non-Veg"}
                </button>
              ))}
            </div>
          </div>

          {/* Category Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <Button
              size="sm"
              variant={selectedCategory === "all" ? "default" : "outline"}
              className="h-7 text-xs shrink-0"
              onClick={() => setSelectedCategory("all")}
            >
              All Items
            </Button>
            {categories.map((cat) => (
              <Button
                key={cat.id}
                size="sm"
                variant={selectedCategory === cat.id ? "default" : "outline"}
                className="h-7 text-xs shrink-0"
                onClick={() => setSelectedCategory(cat.id)}
              >
                {cat.name}
              </Button>
            ))}
            {addons.length > 0 && (
              <Button
                size="sm"
                variant={selectedCategory === "__addons__" ? "default" : "outline"}
                className="h-7 text-xs shrink-0"
                onClick={() => setSelectedCategory("__addons__")}
              >
                Add-ons ({addons.length})
              </Button>
            )}
          </div>

          {/* Menu Cards Grid */}
          {loadingMenu ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {Array.from({ length: 9 }).map((_, i) => (
                <Skeleton key={i} className="h-24 rounded-lg" />
              ))}
            </div>
          ) : selectedCategory === "__addons__" ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {addons.map((addon) => {
                const qty =
                  standaloneAddons.find((a) => a.addon.id === addon.id)?.quantity || 0;
                

  return (
                  <div
                    key={addon.id}
                    onClick={() => addStandaloneAddon(addon, 1)}
                    className={`rounded-lg border p-3 transition-all cursor-pointer select-none flex flex-col justify-between gap-2 ${
                      qty > 0
                        ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                        : "bg-card hover:border-primary/50 hover:bg-muted/30"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="text-xs font-semibold leading-snug line-clamp-2">
                        {addon.name}
                      </span>
                      {qty > 0 && (
                        <Badge className="h-5 min-w-5 px-1.5 font-mono text-[11px] shrink-0">
                          {qty}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold">₹{addon.price}</span>
                      {qty > 0 && (
                        <div
                          className="flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-6 w-6"
                            onClick={() => addStandaloneAddon(addon, -1)}
                          >
                            <Minus className="h-3 w-3" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-6 w-6"
                            onClick={() => addStandaloneAddon(addon, 1)}
                          >
                            <Plus className="h-3 w-3" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : filteredProducts.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-10 text-center text-xs text-muted-foreground">
                No menu items match your search.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {filteredProducts.map((product) => {
                const qty = productQtyMap.get(product.id) || 0;
                const isVeg = (product.type || "veg") === "veg";
                

  return (
                  <div
                    key={product.id}
                    onClick={() => addProductToCart(product)}
                    className={`rounded-lg border p-3 transition-all select-none flex flex-col justify-between gap-2 ${
                      !product.isAvailable
                        ? "opacity-50 cursor-not-allowed bg-muted/40"
                        : qty > 0
                          ? "border-primary bg-primary/5 ring-1 ring-primary/30 cursor-pointer"
                          : "bg-card hover:border-primary/50 hover:bg-muted/30 cursor-pointer active:scale-[0.98]"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`h-2.5 w-2.5 rounded-xs border shrink-0 flex items-center justify-center ${
                              isVeg ? "border-emerald-600" : "border-rose-600"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isVeg ? "bg-emerald-600" : "bg-rose-600"
                              }`}
                            />
                          </span>
                          <span className="text-xs font-semibold leading-snug line-clamp-2">
                            {product.name}
                          </span>
                        </div>
                        {qty > 0 && (
                          <Badge className="h-5 min-w-5 px-1.5 font-mono text-[11px] shrink-0">
                            {qty}
                          </Badge>
                        )}
                      </div>
                      {product.quantity && (
                        <p className="text-[10px] text-muted-foreground">{product.quantity}</p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono text-xs font-bold">₹{product.price}</span>
                      {!product.isAvailable ? (
                        <span className="text-[10px] font-medium text-destructive">
                          Out of stock
                        </span>
                      ) : qty > 0 ? (
                        <div
                          className="flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-6 w-6"
                            onClick={() => decrementProduct(product.id)}
                          >
                            <Minus className="h-3 w-3" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-6 w-6"
                            onClick={() => addProductToCart(product)}
                          >
                            <Plus className="h-3 w-3" />
                          </Button>
                        </div>
                      ) : (
                        <span className="text-[10px] font-medium text-primary">+ Add</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT: Active KOT Ticket & Checkout (5 cols on lg) */}
        <Card className="lg:col-span-5 lg:sticky lg:top-4 border-border/80 shadow-sm">
          <CardHeader className="p-3.5 pb-2.5 border-b space-y-2.5">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                Current Order
                {totalCount > 0 && (
                  <Badge variant="secondary" className="font-mono text-[11px]">
                    {totalCount} item{totalCount === 1 ? "" : "s"}
                  </Badge>
                )}
              </CardTitle>
              {(cartItems.length > 0 || standaloneAddons.length > 0) && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                  onClick={clearCart}
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1" />
                  Clear
                </Button>
              )}
            </div>

            {/* Order Type Toggle: Take Away vs Delivery */}
            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-muted p-1">
              <button
                type="button"
                onClick={() => setOrderType("pickup")}
                className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  orderType === "pickup"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Store className="h-3.5 w-3.5 text-emerald-500" />
                Take Away
              </button>
              <button
                type="button"
                onClick={() => setOrderType("delivery")}
                className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  orderType === "delivery"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Truck className="h-3.5 w-3.5 text-blue-500" />
                Delivery
              </button>
            </div>
          </CardHeader>

          <CardContent className="p-3.5 space-y-3.5">
            {/* Customer & Delivery Details */}
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div className="relative">
                  <Label className="text-[11px] text-muted-foreground mb-1 block">
                    Phone {orderType === "delivery" ? "*" : "(Optional)"}
                  </Label>
                  <div className="relative">
                    <Smartphone className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      onFocus={() => lookupResults.length > 0 && setShowLookupDropdown(true)}
                      placeholder="10-digit phone"
                      className="h-8 pl-7 text-xs font-mono"
                    />
                    {lookupLoading && (
                      <Loader2 className="absolute right-2 top-1/2 -translate-y-1/2 h-3 w-3 animate-spin text-muted-foreground" />
                    )}
                  </div>

                  {/* Customer Autocomplete Dropdown */}
                  {showLookupDropdown && lookupResults.length > 0 && (
                    <div className="absolute z-30 left-0 right-0 mt-1 w-72 rounded-md border bg-popover p-1 shadow-lg">
                      <div className="flex items-center justify-between px-2 py-1 text-[10px] font-semibold text-muted-foreground">
                        <span>Returning Customers</span>
                        <button
                          type="button"
                          onClick={() => setShowLookupDropdown(false)}
                          className="hover:text-foreground"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                      {lookupResults.map((c, idx) => (
                        <button
                          key={`${c.phone}-${idx}`}
                          type="button"
                          onClick={() => applyCustomerSuggestion(c)}
                          className="w-full text-left rounded-sm px-2 py-1.5 text-xs hover:bg-accent transition-colors"
                        >
                          <div className="flex items-center justify-between font-semibold">
                            <span>{c.name}</span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {c.phone}
                            </span>
                          </div>
                          {c.addresses[0] && (
                            <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                              {c.addresses[0].display}
                            </p>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <Label className="text-[11px] text-muted-foreground mb-1 block">
                    Name {orderType === "pickup" ? "(Walk-in default)" : ""}
                  </Label>
                  <div className="relative">
                    <User className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder={orderType === "pickup" ? "Walk-in Customer" : "Customer name"}
                      className="h-8 pl-7 text-xs"
                    />
                  </div>
                </div>
              </div>

              <div>
                <Label className="text-[11px] text-muted-foreground mb-1 block">
                  Email *
                </Label>
                <div className="relative">
                  <Mail className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="customer@example.com"
                    className="h-8 pl-7 text-xs"
                  />
                </div>
              </div>

              {/* Delivery Address Fields */}
              {orderType === "delivery" && (
                <div className="rounded-md border bg-muted/20 p-2.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                    <MapPin className="h-3.5 w-3.5 text-blue-500" />
                    Delivery Address *
                  </div>
                  <Input
                    value={addressStreet}
                    onChange={(e) => setAddressStreet(e.target.value)}
                    placeholder="Building / Society / Street / Area *"
                    className="h-8 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      value={addressFlat}
                      onChange={(e) => setAddressFlat(e.target.value)}
                      placeholder="Flat / Floor / Wing"
                      className="h-8 text-xs"
                    />
                    <Input
                      value={addressLandmark}
                      onChange={(e) => setAddressLandmark(e.target.value)}
                      placeholder="Landmark"
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      value={addressCity}
                      onChange={(e) => setAddressCity(e.target.value)}
                      placeholder="City"
                      className="h-8 text-xs"
                    />
                    <Input
                      value={addressPincode}
                      onChange={(e) => setAddressPincode(e.target.value)}
                      placeholder="Pincode"
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>
              )}
            </div>

            <Separator />

            {/* Cart Items */}
            <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
              {cartItems.length === 0 && standaloneAddons.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted-foreground">
                  Click any dish on the left to add it to the order.
                </div>
              ) : (
                <>
                  {cartItems.map((line) => {
                    const lineAddonsTotal = line.addons.reduce(
                      (s, a) => s + a.addon.price * a.quantity,
                      0,
                    );
                    const lineSubtotal = line.product.price * line.quantity + lineAddonsTotal;
                    

  return (
                      <div
                        key={line.key}
                        className="rounded-md border bg-card p-2 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold truncate">{line.product.name}</p>
                            <p className="text-[10px] text-muted-foreground font-mono">
                              ₹{line.product.price} each
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <Button
                              size="icon"
                              variant="outline"
                              className="h-6 w-6"
                              onClick={() => updateLineQty(line.key, -1)}
                            >
                              <Minus className="h-3 w-3" />
                            </Button>
                            <span className="w-5 text-center font-mono font-bold">
                              {line.quantity}
                            </span>
                            <Button
                              size="icon"
                              variant="outline"
                              className="h-6 w-6"
                              onClick={() => updateLineQty(line.key, 1)}
                            >
                              <Plus className="h-3 w-3" />
                            </Button>
                            <span className="w-14 text-right font-mono font-bold">
                              ₹{lineSubtotal}
                            </span>
                          </div>
                        </div>

                        {/* Attached Addons + Quick Attach Popover */}
                        <div className="flex flex-wrap items-center gap-1">
                          {line.addons.map((a) => (
                            <Badge
                              key={a.addon.id}
                              variant="secondary"
                              className="text-[10px] py-0 px-1.5 gap-1 cursor-pointer"
                              onClick={() => toggleLineAddon(line.key, a.addon, -1)}
                              title="Click to remove 1"
                            >
                              + {a.quantity}x {a.addon.name} (₹{a.addon.price * a.quantity})
                              <X className="h-2.5 w-2.5" />
                            </Badge>
                          ))}
                          {addons.length > 0 && (
                            <Popover>
                              <PopoverTrigger className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium text-primary hover:bg-primary/10 cursor-pointer">
                                <Plus className="h-2.5 w-2.5" />
                                Add-on
                              </PopoverTrigger>
                              <PopoverContent className="w-56 p-2" align="start">
                                <p className="text-[11px] font-semibold mb-1.5">
                                  Attach Add-on
                                </p>
                                <div className="space-y-1 max-h-48 overflow-y-auto">
                                  {addons.map((addon) => {
                                    const currentQty =
                                      line.addons.find((x) => x.addon.id === addon.id)
                                        ?.quantity || 0;
                                    

  return (
                                      <div
                                        key={addon.id}
                                        className="flex items-center justify-between text-xs py-1"
                                      >
                                        <span className="truncate pr-2">
                                          {addon.name} (₹{addon.price})
                                        </span>
                                        <div className="flex items-center gap-1 shrink-0">
                                          {currentQty > 0 && (
                                            <Button
                                              size="icon"
                                              variant="outline"
                                              className="h-5 w-5"
                                              onClick={() =>
                                                toggleLineAddon(line.key, addon, -1)
                                              }
                                            >
                                              <Minus className="h-2.5 w-2.5" />
                                            </Button>
                                          )}
                                          {currentQty > 0 && (
                                            <span className="font-mono text-[11px] w-4 text-center">
                                              {currentQty}
                                            </span>
                                          )}
                                          <Button
                                            size="icon"
                                            variant="outline"
                                            className="h-5 w-5"
                                            onClick={() =>
                                              toggleLineAddon(line.key, addon, 1)
                                            }
                                          >
                                            <Plus className="h-2.5 w-2.5" />
                                          </Button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </PopoverContent>
                            </Popover>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {standaloneAddons.map((a) => (
                    <div
                      key={a.addon.id}
                      className="rounded-md border bg-card p-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold truncate">{a.addon.name}</p>
                        <p className="text-[10px] text-muted-foreground font-mono">
                          Add-on · ₹{a.addon.price} each
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="icon"
                          variant="outline"
                          className="h-6 w-6"
                          onClick={() => addStandaloneAddon(a.addon, -1)}
                        >
                          <Minus className="h-3 w-3" />
                        </Button>
                        <span className="w-5 text-center font-mono font-bold">
                          {a.quantity}
                        </span>
                        <Button
                          size="icon"
                          variant="outline"
                          className="h-6 w-6"
                          onClick={() => addStandaloneAddon(a.addon, 1)}
                        >
                          <Plus className="h-3 w-3" />
                        </Button>
                        <span className="w-14 text-right font-mono font-bold">
                          ₹{a.addon.price * a.quantity}
                        </span>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>

            {/* Kitchen Notes & Presets */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-1">
                {NOTE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => toggleNotePreset(preset)}
                    className="rounded-full border px-2 py-0.5 text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Kitchen / packing note..."
                className="h-8 text-xs"
              />
            </div>

            <Separator />

            {/* Totals & Adjustments */}
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Item Total</span>
                <span className="font-mono">₹{itemTotal}</span>
              </div>

              {orderType === "delivery" && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Delivery Fee (₹)</span>
                  <Input
                    type="number"
                    min={0}
                    value={deliveryFeeInput}
                    onChange={(e) => setDeliveryFeeInput(e.target.value)}
                    className="h-7 w-24 text-right font-mono text-xs"
                  />
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Discount (₹)</span>
                <Input
                  type="number"
                  min={0}
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  className="h-7 w-24 text-right font-mono text-xs"
                />
              </div>

              <div className="flex items-center justify-between pt-1 border-t text-sm font-bold">
                <span>Grand Total</span>
                <span className="font-mono text-base">₹{grandTotal}</span>
              </div>
            </div>

            {/* Payment Mode & Kitchen Status */}
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                {PAYMENT_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = paymentMode === opt.value;
                  

  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPaymentMode(opt.value)}
                      className={`flex flex-col items-center justify-center gap-0.5 rounded-md border py-1.5 text-[11px] font-medium transition-all cursor-pointer ${
                        active
                          ? "border-primary bg-primary/10 text-primary"
                          : "bg-card text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>Send to kitchen as:</span>
                <div className="flex items-center gap-1 rounded border p-0.5 bg-muted/40">
                  <button
                    type="button"
                    onClick={() => setInitialStatus("preparing")}
                    className={`px-2 py-0.5 rounded-sm font-medium cursor-pointer ${
                      initialStatus === "preparing"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground"
                    }`}
                  >
                    Preparing
                  </button>
                  <button
                    type="button"
                    onClick={() => setInitialStatus("placed")}
                    className={`px-2 py-0.5 rounded-sm font-medium cursor-pointer ${
                      initialStatus === "placed"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground"
                    }`}
                  >
                    Placed
                  </button>
                </div>
              </div>
            </div>

            {/* Ordering Window & Dispatch Slot (only when synced) */}
            {syncWithOrderWindow && (
              <div className="rounded-lg border border-border bg-muted/20 p-2.5 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium flex items-center gap-1.5 text-foreground">
                    <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                    Dispatch Slot ({windowStatus?.dispatchDisplayDate || "Scheduled"})
                  </span>
                  {loadingWindowStatus && (
                    <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
                  )}
                </div>

                {windowStatus && !windowStatus.window.isOpen ? (
                  <p className="text-[11px] text-destructive font-medium">
                    {windowStatus.window.message}
                  </p>
                ) : windowStatus && windowStatus.slots.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">
                    No dispatch slots configured for this date.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {(windowStatus?.slots || []).map((slot) => {
                      const active = selectedSlotId === slot.id;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          disabled={slot.isFull}
                          onClick={() => setSelectedSlotId(slot.id)}
                          className={`rounded-md border px-2 py-1.5 text-left text-[11px] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            active
                              ? "border-primary bg-primary/10 text-primary font-medium"
                              : "bg-card text-foreground hover:bg-muted/40"
                          }`}
                        >
                          <div className="truncate">{slot.label}</div>
                          <div className="text-[10px] text-muted-foreground tabular-nums">
                            {slot.isFull ? "Full" : `${slot.availableCapacity} left`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Submit Actions */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              <Button
                className="col-span-2 h-10 font-semibold gap-1.5"
                disabled={
                  submitting ||
                  (cartItems.length === 0 && standaloneAddons.length === 0) ||
                  (syncWithOrderWindow && (!windowStatus?.window.isOpen || !selectedSlotId))
                }
                onClick={() => handleSubmitKot(true)}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Printer className="h-4 w-4" />
                )}
                Place Order &amp; Print
              </Button>
              <Button
                variant="outline"
                className="h-10 text-xs font-semibold"
                disabled={
                  submitting ||
                  (cartItems.length === 0 && standaloneAddons.length === 0) ||
                  (syncWithOrderWindow && (!windowStatus?.window.isOpen || !selectedSlotId))
                }
                onClick={() => handleSubmitKot(false)}
              >
                Save Only
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ─── Thermal KOT / Receipt Print Modal ────────────────────────── */}
      <KitchenBillModal
        orderId={printOrderId}
        open={!!printOrderId}
        onOpenChange={(open) => {
          if (!open) setPrintOrderId(null);
        }}
      />

      {/* ─── Delete POS Order Confirmation ────────────────────────────── */}
      <AlertDialog
        open={!!deleteTargetKot}
        onOpenChange={(open) => {
          if (!open && !deletingKot) {
            setDeleteTargetKot(null);
            setDeleteKotReason("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete POS Order?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove{" "}
              <span className="font-mono font-semibold text-foreground">
                {deleteTargetKot?.kotNumber || deleteTargetKot?.orderNumber}
              </span>{" "}
              (₹{deleteTargetKot?.totalAmount}) from live orders and log the reason for Admin review.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5 py-2">
            <label htmlFor="kot-delete-reason" className="text-xs font-medium text-foreground">
              Mandatory Deletion Reason (min 5 chars)
            </label>
            <Input
              id="kot-delete-reason"
              placeholder="e.g., Customer cancelled at counter before prep..."
              value={deleteKotReason}
              onChange={(e) => setDeleteKotReason(e.target.value)}
              disabled={deletingKot}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingKot}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deletingKot || deleteKotReason.trim().length < 5}
              onClick={(e) => {
                e.preventDefault();
                void handleDeleteKot();
              }}
            >
              {deletingKot ? "Deleting..." : "Delete Order"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

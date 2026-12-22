"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  getProducts,
  getCategories,
  getOrders,
  getMonthlyReports,
  getWeeklyOff,
  getOrderWindows,
  getDispatchWindows,
  getCancelledOrders,
  type Order,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useOrderEvents } from "@/hooks/use-order-events";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { OrderDetailsModal } from "@/components/orders/order-details-modal";
import {
  ShoppingBag,
  IndianRupee,
  UtensilsCrossed,
  FolderOpen,
  ArrowRight,
  Truck,
  BarChart3,
  Clock,
  CalendarOff,
  CalendarDays,
  HelpCircle,
  Ban,
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Flame,
  ChefHat,
  Compass,
  Users,
  PlusCircle,
  Store,
} from "lucide-react";

interface DashboardData {
  productsCount: number;
  categoriesCount: number;
  totalOrdersCount: number;
  activeOrdersCount: number;
  placedCount: number;
  preparingCount: number;
  readyCount: number;
  monthlyRevenue: number;
  avgOrderValue: number;
  paidOrdersCount: number;
  cancelledOrdersCount: number;
  recentOrders: Order[];
  topProducts: Array<{
    productId: string;
    productName: string;
    quantitySold: number;
    revenueGenerated: number;
  }>;
  weeklyOffDays: string[];
  todayOrderWindowSummary: string;
  isTodayWeeklyOff: boolean;
  todayDispatchSlotCount: number;
  todayDispatchSpan: string;
}

export default function DashboardPage() {
  useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderModalOpen, setOrderModalOpen] = useState(false);

  // IST Date & Day
  const { istDateFormatted, istDayKey } = useMemo(() => {
    const now = new Date();
    const istDay = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      weekday: "long",
    }).format(now);
    const istDate = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "full",
    }).format(now);
    return {
      istDateFormatted: istDate,
      istDayKey: istDay.toLowerCase(),
    };
  }, []);

  const fetchDashboardData = useCallback(async () => {
    try {
      const [
        productsRes,
        categoriesRes,
        ordersRes,
        reportsRes,
        weeklyOffRes,
        orderWindowsRes,
        dispatchWindowsRes,
        cancelledRes,
      ] = await Promise.allSettled([
        getProducts({ limit: 1 }),
        getCategories(),
        getOrders({ limit: 6 }),
        getMonthlyReports({ period: "this_month" }),
        getWeeklyOff(),
        getOrderWindows(),
        getDispatchWindows(),
        getCancelledOrders(),
      ]);

      const products = productsRes.status === "fulfilled" ? productsRes.value : null;
      const categories = categoriesRes.status === "fulfilled" ? categoriesRes.value : null;
      const orders = ordersRes.status === "fulfilled" ? ordersRes.value : null;
      const reports = reportsRes.status === "fulfilled" ? reportsRes.value : null;
      const weeklyOff = weeklyOffRes.status === "fulfilled" ? weeklyOffRes.value : null;
      const orderWindows = orderWindowsRes.status === "fulfilled" ? orderWindowsRes.value : null;
      const dispatchWindows = dispatchWindowsRes.status === "fulfilled" ? dispatchWindowsRes.value : null;
      const cancelled = cancelledRes.status === "fulfilled" ? cancelledRes.value : null;

      const weeklyOffDays = weeklyOff?.weeklyOff || [];
      const isTodayWeeklyOff = weeklyOffDays.includes(istDayKey);

      // Find today's order intake window
      const todayOrderWin = orderWindows?.orderWindows?.find((w) => w.day === istDayKey);
      let todayOrderWindowSummary = "Closed today";
      if (todayOrderWin?.enabled && todayOrderWin.windows.length > 0) {
        const first = todayOrderWin.windows[0];
        const last = todayOrderWin.windows[todayOrderWin.windows.length - 1];
        todayOrderWindowSummary = `${first?.start || ""} – ${last?.end || ""}`;
      } else if (todayOrderWin && !todayOrderWin.enabled) {
        todayOrderWindowSummary = "Intake disabled";
      }

      // Find today's dispatch windows
      const todayDispatchWin = dispatchWindows?.dispatchWindows?.find((w) => w.day === istDayKey);
      const activeSlots = todayDispatchWin?.slots?.filter((s) => s.isActive !== false) || [];
      const todayDispatchSlotCount = activeSlots.length;
      let todayDispatchSpan = "Not set";
      if (activeSlots.length > 0) {
        const sorted = [...activeSlots].sort((a, b) => a.start.localeCompare(b.start));
        todayDispatchSpan = `${sorted[0]?.start} – ${sorted[sorted.length - 1]?.end}`;
      }

      const placed = orders?.counts?.placed || 0;
      const preparing = orders?.counts?.preparing || 0;
      const ready = orders?.counts?.ready || 0;
      const activeOrdersCount = placed + preparing + ready;

      setData({
        productsCount: products?.pagination?.total || 0,
        categoriesCount: categories?.categories?.length || 0,
        totalOrdersCount: orders?.pagination?.total || 0,
        activeOrdersCount,
        placedCount: placed,
        preparingCount: preparing,
        readyCount: ready,
        monthlyRevenue: reports?.summary?.totalRevenue || 0,
        avgOrderValue: reports?.summary?.avgOrderValue || 0,
        paidOrdersCount: reports?.summary?.paidOrdersCount || 0,
        cancelledOrdersCount: cancelled?.cancelledOrders?.length || reports?.summary?.cancelledOrdersCount || 0,
        recentOrders: orders?.orders || [],
        topProducts: reports?.topProducts?.slice(0, 4) || [],
        weeklyOffDays,
        todayOrderWindowSummary,
        isTodayWeeklyOff,
        todayDispatchSlotCount,
        todayDispatchSpan,
      });
    } catch (err) {
      console.error("Dashboard data load error:", err);
    } finally {
      setLoading(false);
    }
  }, [istDayKey]);

  const { isConnected } = useOrderEvents({
    onOrderChange: () => {
      fetchDashboardData();
    },
    enableToasts: false,
  });

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Format order created time
  const formatOrderTime = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Kolkata",
      });
    } catch {
      return dateStr;
    }
  };

  const getOrderItemsSummary = (order: Order) => {
    if (!order.items || order.items.length === 0) return "No items";
    const first = order.items[0];
    const totalQty = order.items.reduce((acc, i) => acc + i.quantity, 0);
    if (order.items.length === 1) {
      return `${first?.productName} (×${first?.quantity})`;
    }
    return `${first?.productName} (×${first?.quantity}) +${order.items.length - 1} more (${totalQty} items)`;
  };

  const handleOpenOrderModal = (order: Order) => {
    setSelectedOrder(order);
    setOrderModalOpen(true);
  };

  // Quick navigation modules grouped logically for the admin
  const quickNavGroups = [
    {
      group: "Live Kitchen & Orders",
      badge: "Core Operations",
      items: [
        {
          title: "Live Orders Board",
          description: "Incoming live orders pipeline, cooking timers, receipts & delivery dispatching.",
          href: "/orders",
          icon: ShoppingBag,
          color: "text-blue-400 bg-blue-500/10 border-blue-500/20",
          statBadge: data ? `${data.activeOrdersCount} in progress` : undefined,
          badgeVariant: "default" as const,
        },
        {
          title: "Cancelled Orders",
          description: "Review cancelled tickets, customer cancellation reasons, and process refunds.",
          href: "/orders/cancelled",
          icon: Ban,
          color: "text-rose-400 bg-rose-500/10 border-rose-500/20",
          statBadge: data ? `${data.cancelledOrdersCount} cancelled` : undefined,
          badgeVariant: "outline" as const,
        },
        {
          title: "Reports & Analytics",
          description: "Explore gross revenue, daily trends, volume charts, and top-selling momo items.",
          href: "/reports",
          icon: BarChart3,
          color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
          statBadge: "Daily & Monthly",
          badgeVariant: "outline" as const,
        },
        {
          title: "Customers",
          description: "Retention analytics, repeat purchase trends, loyalty tiers, and order history.",
          href: "/customers",
          icon: Users,
          color: "text-teal-400 bg-teal-500/10 border-teal-500/20",
          statBadge: "Retention",
          badgeVariant: "outline" as const,
        },
        {
          title: "Kitchen Prep",
          description: "Calculate plate counts, veg vs non-veg breakdown, and batch prep schedules.",
          href: "/inventory-prep",
          icon: ChefHat,
          color: "text-orange-400 bg-orange-500/10 border-orange-500/20",
          statBadge: "Prep Sheet",
          badgeVariant: "outline" as const,
        },
      ],
    },
    {
      group: "Menu & Storefront Catalog",
      badge: "Food Catalog",
      items: [
        {
          title: "Menu Products",
          description: "Manage momos & specialties, update pricing, spice levels, and stock availability.",
          href: "/products",
          icon: UtensilsCrossed,
          color: "text-amber-400 bg-amber-500/10 border-amber-500/20",
          statBadge: data ? `${data.productsCount} active items` : undefined,
          badgeVariant: "outline" as const,
        },
        {
          title: "Add-ons",
          description: "Manage extra chutneys, dips, and beverages available alongside menu items.",
          href: "/addons",
          icon: PlusCircle,
          color: "text-lime-400 bg-lime-500/10 border-lime-500/20",
          statBadge: "Extras & Dips",
          badgeVariant: "outline" as const,
        },
        {
          title: "Categories",
          description: "Organize food categories (Steamed, Fried, Jhol, Platters) for the customer app.",
          href: "/categories",
          icon: FolderOpen,
          color: "text-purple-400 bg-purple-500/10 border-purple-500/20",
          statBadge: data ? `${data.categoriesCount} categories` : undefined,
          badgeVariant: "outline" as const,
        },
        {
          title: "Customer FAQs",
          description: "Manage frequently asked questions regarding food, packaging, and delivery policies.",
          href: "/faqs",
          icon: HelpCircle,
          color: "text-cyan-400 bg-cyan-500/10 border-cyan-500/20",
          statBadge: "Help Center",
          badgeVariant: "outline" as const,
        },
      ],
    },
    {
      group: "Kitchen Hours & Logistics",
      badge: "Store Schedule",
      items: [
        {
          title: "Order Intake Windows",
          description: "Configure hours when customers are allowed to place orders on the app.",
          href: "/order-windows",
          icon: Clock,
          color: "text-sky-400 bg-sky-500/10 border-sky-500/20",
          statBadge: data?.isTodayWeeklyOff ? "Closed Today" : "Intake Hours",
          badgeVariant: "outline" as const,
        },
        {
          title: "Dispatch Windows",
          description: "Manage next-day delivery slots, time intervals, and kitchen capacities.",
          href: "/dispatch-windows",
          icon: Truck,
          color: "text-indigo-400 bg-indigo-500/10 border-indigo-500/20",
          statBadge: data ? `${data.todayDispatchSlotCount} slots today` : undefined,
          badgeVariant: "outline" as const,
        },
        {
          title: "Order Types",
          description: "Configure store pickup vs doorstep delivery availability and pickup instructions.",
          href: "/order-settings",
          icon: Store,
          color: "text-violet-400 bg-violet-500/10 border-violet-500/20",
          statBadge: "Fulfillment",
          badgeVariant: "outline" as const,
        },
        {
          title: "Weekly Off Days",
          description: "Set scheduled weekly closure days when the kitchen does not take orders.",
          href: "/weekly-off",
          icon: CalendarOff,
          color: "text-orange-400 bg-orange-500/10 border-orange-500/20",
          statBadge: data?.weeklyOffDays?.length ? `${data.weeklyOffDays.length} day(s) off` : "Open 7 Days",
          badgeVariant: "outline" as const,
        },
        {
          title: "Holiday Calendar",
          description: "Block ordering on national festivals, kitchen maintenance, or special occasions.",
          href: "/holidays",
          icon: CalendarDays,
          color: "text-pink-400 bg-pink-500/10 border-pink-500/20",
          statBadge: "Holiday Closures",
          badgeVariant: "outline" as const,
        },
      ],
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* ─── Header ─────────────────────────────────────────────── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight">
            {istDateFormatted}
          </h2>
          <p className="text-sm text-muted-foreground">
            Kitchen command center — live operations and administration
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data?.isTodayWeeklyOff ? (
            <Badge
              variant="outline"
              className="border-amber-500/30 text-amber-400 bg-amber-500/10 text-xs py-1 px-2.5 gap-1.5"
            >
              <CalendarOff className="h-3.5 w-3.5" />
              Weekly off today
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="border-emerald-500/30 text-emerald-500 bg-emerald-500/10 text-xs py-1 px-2.5 gap-1.5"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Kitchen active
            </Badge>
          )}

          {isConnected ? (
            <Badge
              variant="outline"
              className="border-emerald-500/30 text-emerald-500 bg-emerald-500/10 text-xs py-1 px-2.5 gap-1.5"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Live sync
            </Badge>
          ) : (
            <Badge variant="outline" className="text-muted-foreground text-xs py-1 px-2.5">
              Syncing...
            </Badge>
          )}

          <Link href="/orders">
            <Button size="sm" className="text-xs h-8 gap-1.5">
              <ShoppingBag className="h-3.5 w-3.5" />
              Live orders
            </Button>
          </Link>
          <Link href="/reports">
            <Button variant="outline" size="sm" className="text-xs h-8 gap-1.5">
              <BarChart3 className="h-3.5 w-3.5" />
              Reports
            </Button>
          </Link>
        </div>
      </div>

      {/* ─── Kitchen operations banner ──────────────────────────── */}
      <div className="rounded-xl border border-border/60 bg-card p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base font-semibold flex items-center gap-2">
              <ChefHat className="h-4 w-4 text-muted-foreground" />
              Kitchen orders and delivery
            </h3>
            <p className="text-sm text-muted-foreground max-w-xl">
              Orders appear in real time. Advance them through cooking, ready, and delivery.
            </p>
          </div>

          <Link href="/orders" className="shrink-0">
            <Button size="sm" className="text-xs gap-2">
              Open orders board
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {/* ─── KPI cards ─────────────────────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Active orders */}
        <Link href="/orders" className="group">
          <Card className="h-full border-border/60 py-0 gap-0 transition-colors hover:border-primary/40">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Active orders</span>
                <ShoppingBag className="h-3.5 w-3.5" />
              </div>
              {loading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <div className="text-2xl font-bold font-mono text-foreground tabular-nums">
                  {data?.activeOrdersCount ?? 0}
                </div>
              )}
              <p className="text-[11px] text-muted-foreground tabular-nums">
                {data?.placedCount ?? 0} placed · {data?.preparingCount ?? 0} cooking · {data?.readyCount ?? 0} ready
              </p>
            </CardContent>
          </Card>
        </Link>

        {/* This month&apos;s revenue */}
        <Link href="/reports" className="group">
          <Card className="h-full border-border/60 py-0 gap-0 transition-colors hover:border-emerald-500/30">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>This month&apos;s revenue</span>
                <IndianRupee className="h-3.5 w-3.5 text-emerald-500" />
              </div>
              {loading ? (
                <Skeleton className="h-8 w-24" />
              ) : (
                <div className="text-2xl font-bold font-mono text-foreground tabular-nums">
                  ₹{(data?.monthlyRevenue ?? 0).toLocaleString("en-IN")}
                </div>
              )}
              <p className="text-[11px] text-muted-foreground tabular-nums">
                Avg ₹{(data?.avgOrderValue ?? 0).toLocaleString("en-IN")} · {data?.paidOrdersCount ?? 0} orders
              </p>
            </CardContent>
          </Card>
        </Link>

        {/* Menu */}
        <Link href="/products" className="group">
          <Card className="h-full border-border/60 py-0 gap-0 transition-colors hover:border-amber-500/30">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Menu items</span>
                <UtensilsCrossed className="h-3.5 w-3.5" />
              </div>
              {loading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <div className="text-2xl font-bold font-mono text-foreground tabular-nums">
                  {data?.productsCount ?? 0}
                </div>
              )}
              <p className="text-[11px] text-muted-foreground tabular-nums">
                Across {data?.categoriesCount ?? 0} categories
              </p>
            </CardContent>
          </Card>
        </Link>

        {/* Dispatch */}
        <Link href="/dispatch-windows" className="group">
          <Card className="h-full border-border/60 py-0 gap-0 transition-colors hover:border-indigo-500/30">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Dispatch slots today</span>
                <Truck className="h-3.5 w-3.5" />
              </div>
              {loading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <div className="text-2xl font-bold font-mono text-foreground tabular-nums">
                  {data?.todayDispatchSlotCount ?? 0}
                </div>
              )}
              <p className="text-[11px] text-muted-foreground">
                {data?.todayDispatchSpan || "Not set"}
              </p>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* ─── Middle Section: Live Orders Pipeline & Top Sellers ──────── */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left Column (7 cols): Recent Orders & Live Kitchen Pipeline */}
        <Card className="lg:col-span-7 border-border/60 py-0 gap-0">
          <CardHeader className="p-5 pb-3 flex flex-row items-center justify-between space-y-0 border-b border-border/60">
            <div className="space-y-1">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary" />
                <span>Recent orders</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Latest orders in the kitchen queue
              </CardDescription>
            </div>
            <Link href="/orders">
              <Button variant="ghost" size="sm" className="text-xs gap-1 h-8">
                View all
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>

          <CardContent className="p-5 pt-3">
            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 w-full rounded-lg" />
                ))}
              </div>
            ) : !data?.recentOrders || data.recentOrders.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-2 text-muted-foreground">
                <ShoppingBag className="h-8 w-8 opacity-40" />
                <p className="text-sm font-medium text-foreground">Kitchen queue is clear</p>
                <p className="text-xs max-w-xs text-muted-foreground">
                  New orders will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {data.recentOrders.slice(0, 5).map((order) => (
                  <div
                    key={order.id}
                    onClick={() => handleOpenOrderModal(order)}
                    className="py-3 flex items-center justify-between gap-3 hover:bg-muted/30 px-2 rounded-lg cursor-pointer transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
                          {order.orderNumber}
                        </span>
                        <span className="text-xs text-foreground font-medium truncate">
                          {order.customer?.name || "Customer"}
                        </span>
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                          {formatOrderTime(order.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {getOrderItemsSummary(order)}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="font-mono font-semibold text-xs text-foreground tabular-nums">
                          ₹{order.totalAmount.toLocaleString("en-IN")}
                        </div>
                      </div>
                      <OrderStatusBadge status={order.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Column (5 cols): Top Products Leaderboard */}
        <Card className="lg:col-span-5 border-border/60 py-0 gap-0">
          <CardHeader className="p-5 pb-3 flex flex-row items-center justify-between space-y-0 border-b border-border/60">
            <div className="space-y-1">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-400" />
                <span>Top selling items</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Highest grossing items this month
              </CardDescription>
            </div>
            <Link href="/reports">
              <Button variant="ghost" size="sm" className="text-xs gap-1 h-8">
                Analytics
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>

          <CardContent className="p-5 pt-4">
            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-lg" />
                ))}
              </div>
            ) : !data?.topProducts || data.topProducts.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-2 text-muted-foreground">
                <UtensilsCrossed className="h-8 w-8 opacity-40" />
                <p className="text-sm font-medium text-foreground">No sales recorded yet</p>
                <p className="text-xs text-muted-foreground">
                  Product sales will populate as orders are fulfilled.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {data.topProducts.map((p, idx) => {
                  const maxRevenue = data.topProducts[0]?.revenueGenerated || 1;
                  const percent = Math.min(100, Math.round((p.revenueGenerated / maxRevenue) * 100));

                  return (
                    <div key={p.productId} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 text-center font-mono font-semibold text-muted-foreground text-[11px] tabular-nums">
                            #{idx + 1}
                          </span>
                          <span className="font-medium text-foreground truncate">{p.productName}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                          <Badge variant="outline" className="text-[10px] py-0 px-1.5 font-mono">
                            {p.quantitySold} sold
                          </Badge>
                          <span className="font-semibold text-emerald-400">
                            ₹{p.revenueGenerated.toLocaleString("en-IN")}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full bg-muted/60 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full transition-[width] duration-500"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ─── Management Hub & Quick Links (All Tabs) ─────────────────── */}
      <div className="space-y-4 pt-2">
        <div className="space-y-1">
          <h3 className="text-base font-semibold flex items-center gap-2">
            <Compass className="h-4 w-4 text-muted-foreground" />
            Management hub
          </h3>
          <p className="text-xs text-muted-foreground">
            Direct access to operations, menu, and schedules
          </p>
        </div>

        <div className="space-y-6">
          {quickNavGroups.map((group) => (
            <div key={group.group} className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-muted-foreground">
                  {group.group}
                </span>
                <Separator className="flex-1" />
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.items.map((item) => (
                  <Link key={item.href} href={item.href} className="group">
                    <Card className="h-full border-border/60 py-0 gap-0 transition-colors hover:border-primary/40 hover:bg-card">
                      <CardContent className="p-4 flex items-start gap-3">
                        <div className={`p-2 rounded-lg border shrink-0 ${item.color}`}>
                          <item.icon className="h-4 w-4" />
                        </div>

                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                              {item.title}
                            </h4>
                            {item.statBadge && (
                              <Badge
                                variant={item.badgeVariant}
                                className="text-[10px] shrink-0 font-normal px-1.5 py-0"
                              >
                                {item.statBadge}
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                            {item.description}
                          </p>
                        </div>

                        <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0 self-center" />
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ─── Order Details Modal ─────────────────────────────────────── */}
      <OrderDetailsModal
        order={selectedOrder}
        open={orderModalOpen}
        onOpenChange={setOrderModalOpen}
      />
    </div>
  );
}

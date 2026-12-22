"use client";

import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import {
  getCustomers,
  type CustomerOrderSummary,
  type CustomerRetentionStats,
  type CustomerPeriod,
  type Order,
} from "@/lib/api";
import { CustomerOrderHistorySheet } from "@/components/customers/customer-order-history-sheet";
import { OrderDetailsModal } from "@/components/orders/order-details-modal";
import { KitchenBillModal } from "@/components/orders/kitchen-bill-modal";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import {
  Users,
  RotateCcw,
  TrendingUp,
  ShoppingBag,
  Star,
  Search,
  PieChart as PieIcon,
  BarChart3,
  CheckCircle2,
  Calendar,
  History,
} from "lucide-react";
import { toast } from "sonner";

/* ── Helpers ──────────────────────────────────────────────────────── */

function formatCurrency(amount: number): string {
  if (!amount) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(d);
  } catch {
    return "-";
  }
}

/* ── Chart configs ────────────────────────────────────────────────── */

const frequencyChartConfig = {
  customers: {
    label: "Customer count",
    color: "#6366f1",
  },
} satisfies ChartConfig;

/* ── Period filter options ────────────────────────────────────────── */

const PERIOD_OPTIONS: { value: CustomerPeriod; label: string }[] = [
  { value: "30d", label: "1 Month" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
  { value: "all", label: "All Time" },
];

/* ── Page ─────────────────────────────────────────────────────────── */

export default function CustomersPage() {
  const [customers, setCustomers] = useState<CustomerOrderSummary[]>([]);
  const [stats, setStats] = useState<CustomerRetentionStats | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit] = useState(25);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [segmentFilter, setSegmentFilter] = useState<"all" | "returning" | "first_time">("all");
  const [period, setPeriod] = useState<CustomerPeriod>("all");
  const [historyCustomer, setHistoryCustomer] = useState<CustomerOrderSummary | null>(null);
  const [detailsModalOrder, setDetailsModalOrder] = useState<Order | null>(null);
  const [billModalOrderId, setBillModalOrderId] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const latestRequestIdRef = useRef(0);

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === submittedSearch) return;
    const timer = setTimeout(() => {
      setLoading(true);
      setPage(1);
      setSubmittedSearch(trimmed);
    }, 350);
    return () => clearTimeout(timer);
  }, [search, submittedSearch]);

  /* ── Data fetch ──────────────────────────────────────────────── */

  const fetchCustomerData = useCallback(
    async (searchQuery?: string, pageNumber: number = 1, forceRefresh = false) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const requestId = ++latestRequestIdRef.current;

      try {
        const res = await getCustomers(
          {
            page: pageNumber,
            limit,
            search: searchQuery?.trim() || undefined,
            period,
          },
          forceRefresh
            ? { forceRefresh: true, signal: controller.signal }
            : { signal: controller.signal },
        );

        if (requestId !== latestRequestIdRef.current) return;

        if (res.success) {
          setCustomers(res.customers || []);
          setTotal(res.pagination.total);
          setTotalPages(res.pagination.totalPages);

          if (res.stats) {
            setStats(res.stats);
          } else {
            const list = res.customers || [];
            const totalCust = res.pagination.total || list.length;
            const repeatCust = list.filter(
              (c) => (c.orderCount ?? c.totalOrders ?? 0) > 1,
            ).length;
            const oneTimeCust = list.filter(
              (c) => (c.orderCount ?? c.totalOrders ?? 0) === 1,
            ).length;
            const repeatRate =
              list.length > 0
                ? Number(((repeatCust / list.length) * 100).toFixed(1))
                : 0;

            const totalSpent = list.reduce((acc, c) => acc + (c.totalSpent || 0), 0);
            const repeatSpent = list
              .filter((c) => (c.orderCount ?? c.totalOrders ?? 0) > 1)
              .reduce((acc, c) => acc + (c.totalSpent || 0), 0);

            const tier1 = list.filter(
              (c) => (c.orderCount ?? c.totalOrders ?? 0) === 1,
            ).length;
            const tier2 = list.filter(
              (c) => (c.orderCount ?? c.totalOrders ?? 0) === 2,
            ).length;
            const tier3to4 = list.filter((c) => {
              const cnt = c.orderCount ?? c.totalOrders ?? 0;
              return cnt >= 3 && cnt <= 4;
            }).length;
            const tier5plus = list.filter(
              (c) => (c.orderCount ?? c.totalOrders ?? 0) >= 5,
            ).length;

            setStats({
              totalCustomers: totalCust,
              repeatCustomers: repeatCust,
              oneTimeCustomers: oneTimeCust,
              repeatRate,
              totalOrders: list.reduce(
                (acc, c) => acc + (c.orderCount ?? c.totalOrders ?? 0),
                0,
              ),
              totalSpent,
              repeatSpent,
              repeatRevenuePercentage:
                totalSpent > 0 ? Number(((repeatSpent / totalSpent) * 100).toFixed(1)) : 0,
              avgOrdersPerCustomer:
                list.length > 0
                  ? Number(
                      (
                        list.reduce(
                          (acc, c) => acc + (c.orderCount ?? c.totalOrders ?? 0),
                          0,
                        ) / list.length
                      ).toFixed(1),
                    )
                  : 0,
              frequency: [
                { label: "1 Order (First-time)", count: tier1 },
                { label: "2 Orders (Returning)", count: tier2 },
                { label: "3–4 Orders (Regulars)", count: tier3to4 },
                { label: "5+ Orders (VIP Fans)", count: tier5plus },
              ],
            });
          }
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") return;
        if (requestId !== latestRequestIdRef.current) return;
        const message = err instanceof Error ? err.message : "Unknown error";
        toast.error("Failed to load customers: " + message);
      } finally {
        if (requestId === latestRequestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [limit, period],
  );

  useEffect(() => {
    fetchCustomerData(submittedSearch, page);
  }, [fetchCustomerData, submittedSearch, page]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = search.trim();
    if (trimmed === submittedSearch) {
      setLoading(true);
      fetchCustomerData(trimmed, 1, true);
      return;
    }
    setLoading(true);
    setPage(1);
    setSubmittedSearch(trimmed);
  };

  const handleClearSearch = () => {
    setLoading(true);
    setSearch("");
    setPage(1);
    setSubmittedSearch("");
  };

  const handlePeriodChange = (newPeriod: CustomerPeriod) => {
    if (newPeriod === period) return;
    setLoading(true);
    setPeriod(newPeriod);
    setPage(1);
  };

  const handleRefresh = () => {
    setLoading(true);
    fetchCustomerData(submittedSearch, page, true);
  };

  /* ── Derived data ────────────────────────────────────────────── */

  const filteredCustomers = useMemo(() => {
    if (segmentFilter === "all") return customers;
    return customers.filter((c) => {
      const cnt = c.orderCount ?? c.totalOrders ?? 0;
      if (segmentFilter === "returning") return cnt > 1;
      if (segmentFilter === "first_time") return cnt === 1;
      return true;
    });
  }, [customers, segmentFilter]);

  const retentionDonutData = useMemo(() => {
    if (!stats) return [];
    return [
      { name: "Returning", value: stats.repeatCustomers, color: "#10b981" },
      { name: "First-time", value: stats.oneTimeCustomers, color: "#64748b" },
    ];
  }, [stats]);

  const frequencyBarData = useMemo(() => {
    if (!stats?.frequency) return [];
    return stats.frequency.map((item) => ({
      tier: item.label.replace(/\s*\(.*\)/, ""),
      fullLabel: item.label,
      customers: item.count,
    }));
  }, [stats]);

  const activePeriodLabel = PERIOD_OPTIONS.find((o) => o.value === period)?.label ?? "All time";

  /* ── Render ──────────────────────────────────────────────────── */

  return (
    <div className="space-y-6 pb-8">
      {/* ── Page header ──────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Customers
          </h2>
          <p className="text-sm text-muted-foreground">
            Retention analytics, repeat purchase trends, and order history
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={loading}
          className="text-xs h-8 self-start sm:self-auto cursor-pointer"
        >
          {loading ? "Refreshing..." : "Refresh"}
        </Button>
      </div>

      {/* ── Period filter strip ───────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-muted/40 rounded-lg border border-border w-fit">
        <Calendar className="h-3.5 w-3.5 text-muted-foreground mx-2" />
        {PERIOD_OPTIONS.map((opt) => (
          <Button
            key={opt.value}
            type="button"
            variant={period === opt.value ? "secondary" : "ghost"}
            size="sm"
            onClick={() => handlePeriodChange(opt.value)}
            className="h-8 text-xs font-medium cursor-pointer"
          >
            {opt.label}
          </Button>
        ))}
      </div>

      {/* ── KPI cards ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Returning rate */}
        <Card className="border-border/60 py-0 gap-0">
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Returning rate</span>
              <RotateCcw className="h-3.5 w-3.5 text-emerald-500" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold font-mono text-foreground tabular-nums">
                {loading ? <Skeleton className="h-9 w-20" /> : `${stats?.repeatRate ?? 0}%`}
              </span>
            </div>
            <div className="space-y-2">
              <Progress
                value={stats?.repeatRate ?? 0}
                className="h-1.5"
                indicatorClassName="bg-emerald-500"
              />
              <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                <span>{stats?.repeatCustomers ?? 0} repeat</span>
                <span>{stats?.oneTimeCustomers ?? 0} first-time</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Total customers */}
        <Card className="border-border/60 py-0 gap-0">
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Total customers</span>
              <Users className="h-3.5 w-3.5" />
            </div>
            <div className="text-3xl font-bold font-mono text-foreground tabular-nums">
              {loading ? <Skeleton className="h-9 w-16" /> : stats?.totalCustomers ?? total}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {activePeriodLabel}
            </div>
          </CardContent>
        </Card>

        {/* Repeat revenue */}
        <Card className="border-border/60 py-0 gap-0">
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Repeat customer revenue</span>
              <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
            </div>
            <div className="text-3xl font-bold font-mono text-foreground tabular-nums">
              {loading ? <Skeleton className="h-9 w-24" /> : formatCurrency(stats?.repeatSpent ?? 0)}
            </div>
            <div className="text-[11px] text-muted-foreground tabular-nums">
              <span className="text-emerald-500 font-medium">
                {stats?.repeatRevenuePercentage ?? 0}%
              </span>{" "}
              of total sales
            </div>
          </CardContent>
        </Card>

        {/* Average frequency */}
        <Card className="border-border/60 py-0 gap-0">
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Average order frequency</span>
              <ShoppingBag className="h-3.5 w-3.5" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold font-mono text-foreground tabular-nums">
                {loading ? <Skeleton className="h-9 w-14" /> : `${stats?.avgOrdersPerCustomer ?? 1.0}`}
              </span>
              <span className="text-xs text-muted-foreground">orders/customer</span>
            </div>
            <div className="text-[11px] text-muted-foreground tabular-nums">
              {stats?.totalOrders ?? 0} total orders
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Charts row ────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Retention donut */}
        <Card className="border-border/60 py-0 gap-0">
          <CardHeader className="p-5 pb-3">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <PieIcon className="h-4 w-4 text-emerald-500" />
                  Retention ratio
                </CardTitle>
                <CardDescription className="text-xs">
                  Returning vs first-time buyers ({activePeriodLabel.toLowerCase()})
                </CardDescription>
              </div>
              <Badge variant="outline" className="text-xs font-mono tabular-nums">
                {stats?.repeatRate ?? 0}%
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-5 pt-0">
            {loading ? (
              <div className="h-56 flex items-center justify-center">
                <Skeleton className="h-44 w-44 rounded-full" />
              </div>
            ) : retentionDonutData.length === 0 || (stats?.totalCustomers === 0) ? (
              <div className="h-56 flex flex-col items-center justify-center text-muted-foreground text-xs text-center border border-dashed rounded-lg">
                <PieIcon className="h-8 w-8 opacity-40 mb-2" />
                <span>No customer orders in {activePeriodLabel.toLowerCase()}</span>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-center justify-around gap-4 h-56">
                <div className="relative w-44 h-44 flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={retentionDonutData}
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={76}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {retentionDonutData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-2xl font-bold font-mono text-foreground tabular-nums">
                      {stats?.repeatRate ?? 0}%
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      returning
                    </span>
                  </div>
                </div>

                <div className="space-y-3 min-w-[180px]">
                  <div className="flex items-center justify-between p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                      <div>
                        <div className="text-xs font-medium text-foreground">Returning</div>
                        <div className="text-[10px] text-muted-foreground">2+ orders</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-mono font-semibold text-foreground tabular-nums">
                        {stats?.repeatCustomers ?? 0}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-lg bg-muted/40 border border-border/60">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />
                      <div>
                        <div className="text-xs font-medium text-foreground">First-time</div>
                        <div className="text-[10px] text-muted-foreground">1 order</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-mono font-semibold text-foreground tabular-nums">
                        {stats?.oneTimeCustomers ?? 0}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Frequency bar chart */}
        <Card className="border-border/60 py-0 gap-0">
          <CardHeader className="p-5 pb-3">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-indigo-500" />
                  Order frequency
                </CardTitle>
                <CardDescription className="text-xs">
                  Orders placed per customer ({activePeriodLabel.toLowerCase()})
                </CardDescription>
              </div>
              <Badge variant="secondary" className="text-xs font-mono tabular-nums">
                {stats?.totalOrders ?? 0} orders
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-5 pt-0">
            {loading ? (
              <div className="h-56 flex items-center justify-center">
                <Skeleton className="h-44 w-full rounded-lg" />
              </div>
            ) : frequencyBarData.length === 0 || (stats?.totalOrders === 0) ? (
              <div className="h-56 flex flex-col items-center justify-center text-muted-foreground text-xs text-center border border-dashed rounded-lg">
                <BarChart3 className="h-8 w-8 opacity-40 mb-2" />
                <span>No orders in {activePeriodLabel.toLowerCase()}</span>
              </div>
            ) : (
              <ChartContainer config={frequencyChartConfig} className="h-56 w-full">
                <BarChart
                  data={frequencyBarData}
                  margin={{ top: 20, right: 10, left: -20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border/40" />
                  <XAxis
                    dataKey="tier"
                    tickLine={false}
                    axisLine={false}
                    className="text-[11px] font-medium"
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                    className="text-[11px]"
                  />
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        formatter={(value, name, item) => (
                          <div className="flex items-center justify-between gap-4 text-xs font-medium">
                            <span className="text-muted-foreground">{item.payload.fullLabel}</span>
                            <span className="font-semibold font-mono text-foreground tabular-nums">{value} customers</span>
                          </div>
                        )}
                      />
                    }
                  />
                  <Bar
                    dataKey="customers"
                    fill="var(--color-customers, #6366f1)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Search and segment toolbar ────────────────────────────── */}
      <Card className="border-border/60 py-0 gap-0">
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {/* Segment tabs */}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant={segmentFilter === "all" ? "default" : "outline"}
                size="sm"
                onClick={() => setSegmentFilter("all")}
                className="h-8 text-xs cursor-pointer"
              >
                All ({total})
              </Button>
              <Button
                variant={segmentFilter === "returning" ? "default" : "outline"}
                size="sm"
                onClick={() => setSegmentFilter("returning")}
                className={`h-8 text-xs cursor-pointer ${
                  segmentFilter === "returning"
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                    : ""
                }`}
              >
                <RotateCcw className="h-3 w-3 mr-1" />
                Returning ({stats?.repeatCustomers ?? 0})
              </Button>
              <Button
                variant={segmentFilter === "first_time" ? "default" : "outline"}
                size="sm"
                onClick={() => setSegmentFilter("first_time")}
                className="h-8 text-xs cursor-pointer"
              >
                First-time ({stats?.oneTimeCustomers ?? 0})
              </Button>
            </div>

            {/* Search */}
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 max-w-sm">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search name, phone, email"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <Button type="submit" size="sm" className="h-8 text-xs cursor-pointer">
                Search
              </Button>
              {search && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleClearSearch}
                  className="h-8 text-xs cursor-pointer"
                >
                  Clear
                </Button>
              )}
            </form>
          </div>
        </CardContent>
      </Card>

      {/* ── Customer table ────────────────────────────────────────── */}
      <Card className="border-border/60 py-0 gap-0 overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/30">
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-xs font-semibold">Customer</TableHead>
                <TableHead className="text-xs font-semibold">Contact</TableHead>
                <TableHead className="text-center text-xs font-semibold">Status</TableHead>
                <TableHead className="text-center text-xs font-semibold">Orders</TableHead>
                <TableHead className="text-right text-xs font-semibold">Spent</TableHead>
                <TableHead className="text-right text-xs font-semibold">Last order</TableHead>
                <TableHead className="text-right text-xs font-semibold">History</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-xs">
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-36" /></TableCell>
                    <TableCell className="text-center"><Skeleton className="h-5 w-20 mx-auto rounded-full" /></TableCell>
                    <TableCell className="text-center"><Skeleton className="h-4 w-16 mx-auto" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-4 w-16 ml-auto" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-4 w-20 ml-auto" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-7 w-20 ml-auto" /></TableCell>
                  </TableRow>
                ))
              ) : filteredCustomers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center text-muted-foreground text-sm">
                    {search
                      ? `No customers matching "${search}".`
                      : segmentFilter !== "all"
                        ? `No ${segmentFilter === "returning" ? "returning" : "first-time"} customers found.`
                        : "No customers found."}
                  </TableCell>
                </TableRow>
              ) : (
                filteredCustomers.map((c) => {
                  const count = c.orderCount ?? c.totalOrders ?? 0;
                  const isRepeat = count > 1;
                  const isVIP = count >= 5;
                  const isRegular = count >= 3 && count < 5;

                  return (
                    <TableRow
                      key={c.userId}
                      onClick={() => setHistoryCustomer(c)}
                      className="hover:bg-muted/20 cursor-pointer transition-colors"
                    >
                      <TableCell className="font-medium text-foreground">
                        <div className="flex items-center gap-2.5">
                          <div className={`flex size-7 items-center justify-center rounded-full text-[10px] font-semibold ${
                            isVIP
                              ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                              : isRepeat
                                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                                : "bg-muted text-muted-foreground"
                          }`}>
                            {c.username ? c.username.charAt(0).toUpperCase() : "C"}
                          </div>
                          <span>{c.username || "Customer"}</span>
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="space-y-0.5">
                          <div className="font-mono text-xs text-foreground tabular-nums">{c.phone || "-"}</div>
                          {c.email && (
                            <div className="text-[11px] text-muted-foreground truncate max-w-[180px]">
                              {c.email}
                            </div>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="text-center">
                        {isVIP ? (
                          <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/20 text-[10px] gap-1">
                            <Star className="h-3 w-3 fill-current text-amber-500" />
                            VIP ({count}x)
                          </Badge>
                        ) : isRegular ? (
                          <Badge className="bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/20 text-[10px]">
                            Regular ({count}x)
                          </Badge>
                        ) : isRepeat ? (
                          <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/20 text-[10px] gap-1">
                            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                            Repeat ({count}x)
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-muted-foreground text-[10px]">
                            1st order
                          </Badge>
                        )}
                      </TableCell>

                      <TableCell className="text-center font-mono font-semibold text-foreground tabular-nums">
                        {count}
                      </TableCell>

                      <TableCell className="text-right font-mono font-semibold text-foreground tabular-nums">
                        {formatCurrency(c.totalSpent)}
                      </TableCell>

                      <TableCell className="text-right text-muted-foreground font-mono tabular-nums">
                        {formatDate(c.lastOrderAt)}
                      </TableCell>

                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          className="h-7 text-xs gap-1 cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            setHistoryCustomer(c);
                          }}
                        >
                          <History className="h-3 w-3" />
                          Orders
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between p-4 border-t text-xs text-muted-foreground">
          <div className="tabular-nums">
            {total === 0 ? 0 : (page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setLoading(true);
                setPage((p) => Math.max(1, p - 1));
              }}
              disabled={page <= 1 || loading}
              className="h-8 text-xs cursor-pointer"
            >
              Previous
            </Button>
            <span className="text-xs font-medium tabular-nums">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setLoading(true);
                setPage((p) => Math.min(totalPages, p + 1));
              }}
              disabled={page >= totalPages || loading}
              className="h-8 text-xs cursor-pointer"
            >
              Next
            </Button>
          </div>
        </div>
      </Card>

      <CustomerOrderHistorySheet
        customer={historyCustomer}
        open={!!historyCustomer}
        onOpenChange={(open) => !open && setHistoryCustomer(null)}
        onSelectOrderDetails={(order) => setDetailsModalOrder(order)}
        onPrintBill={(orderId) => setBillModalOrderId(orderId)}
      />

      <OrderDetailsModal
        order={detailsModalOrder}
        open={!!detailsModalOrder}
        onOpenChange={(open) => !open && setDetailsModalOrder(null)}
        onPrintBill={(orderId) => setBillModalOrderId(orderId)}
      />

      <KitchenBillModal
        orderId={billModalOrderId}
        open={!!billModalOrderId}
        onOpenChange={(open) => !open && setBillModalOrderId(null)}
      />
    </div>
  );
}

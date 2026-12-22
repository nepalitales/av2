"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getCustomerOrders,
  type CustomerOrderSummary,
  type CustomerOrderHistoryResponse,
  type Order,
} from "@/lib/api";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Phone,
  Mail,
  ShoppingBag,
  Printer,
  Eye,
  Clock,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";

interface CustomerOrderHistorySheetProps {
  customer: CustomerOrderSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectOrderDetails: (order: Order) => void;
  onPrintBill: (orderId: string) => void;
}

function formatDateTimeIst(dateStr?: string | null): string {
  if (!dateStr) return "-";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(dateStr));
  } catch {
    return "-";
  }
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function CustomerOrderHistorySheet({
  customer,
  open,
  onOpenChange,
  onSelectOrderDetails,
  onPrintBill,
}: CustomerOrderHistorySheetProps) {
  const [data, setData] = useState<CustomerOrderHistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const loadHistory = useCallback(async (userId: string) => {
    setLoading(true);
    try {
      const res = await getCustomerOrders(userId);
      setData(res);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      toast.error("Failed to load customer order history: " + message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !customer?.userId) {
      setData(null);
      return;
    }
    loadHistory(customer.userId);
  }, [open, customer?.userId, loadHistory]);

  const profile = data?.customer;
  const displayName = profile?.username || customer?.username || "Customer";
  const displayPhone = profile?.phone || customer?.phone || "";
  const displayEmail = profile?.email || customer?.email || "";
  const orders = data?.orders ?? [];
  const totalOrders = data?.summary.totalOrders ?? customer?.orderCount ?? 0;
  const totalSpent = data?.summary.totalSpent ?? customer?.totalSpent ?? 0;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-xl p-0 flex flex-col gap-0 overflow-hidden"
      >
        <SheetHeader className="p-5 pr-12 border-b border-border/60 bg-muted/20">
          <SheetTitle className="text-base font-bold flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-primary" />
            <span>{displayName}</span>
          </SheetTitle>
          <SheetDescription className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pt-0.5">
            {displayPhone && (
              <span className="inline-flex items-center gap-1 font-mono">
                <Phone className="h-3 w-3" />
                {displayPhone}
              </span>
            )}
            {displayEmail && (
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3 w-3" />
                {displayEmail}
              </span>
            )}
          </SheetDescription>

          <div className="grid grid-cols-2 gap-2.5 pt-3">
            <div className="rounded-lg border border-border/60 bg-card px-3 py-2">
              <div className="text-[11px] text-muted-foreground">Lifetime orders</div>
              <div className="text-lg font-bold font-mono tabular-nums text-foreground">
                {loading ? <Skeleton className="h-6 w-10 mt-0.5" /> : totalOrders}
              </div>
            </div>
            <div className="rounded-lg border border-border/60 bg-card px-3 py-2">
              <div className="text-[11px] text-muted-foreground">Total spent</div>
              <div className="text-lg font-bold font-mono tabular-nums text-emerald-500">
                {loading ? <Skeleton className="h-6 w-20 mt-0.5" /> : formatCurrency(totalSpent)}
              </div>
            </div>
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {loading ? (
            Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="rounded-lg border border-border/60 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-5 w-20 rounded-full" />
                </div>
                <Skeleton className="h-3.5 w-40" />
                <Skeleton className="h-10 w-full" />
              </div>
            ))
          ) : orders.length === 0 ? (
            <div className="h-48 flex flex-col items-center justify-center text-center text-muted-foreground text-xs border border-dashed rounded-lg p-4">
              <ShoppingBag className="h-7 w-7 opacity-40 mb-2" />
              <span>No completed or active orders found for this customer.</span>
            </div>
          ) : (
            orders.map((order) => {
              const isPickup = (order.orderType || "delivery") === "pickup";

              return (
                <div
                  key={order.id}
                  className="rounded-lg border border-border/70 bg-card p-4 space-y-3"
                >
                  {/* Order header */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-foreground">
                          {order.orderNumber}
                        </span>
                        <OrderStatusBadge status={order.status} />
                        <Badge variant="outline" className="text-[10px] capitalize">
                          {isPickup ? "Pickup" : "Delivery"}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        <span>{formatDateTimeIst(order.createdAt)}</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="font-mono font-bold text-sm tabular-nums text-foreground">
                        {formatCurrency(order.totalAmount)}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {order.items.reduce((sum, i) => sum + i.quantity, 0)} item(s)
                      </div>
                    </div>
                  </div>

                  {/* Items ordered */}
                  <div className="rounded-md bg-muted/30 border border-border/50 px-3 py-2 space-y-1.5 text-xs">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-foreground">
                            {item.quantity}x {item.productName}
                          </span>
                          <span className="font-mono text-muted-foreground tabular-nums">
                            {formatCurrency(item.subtotal)}
                          </span>
                        </div>
                        {item.addons && item.addons.length > 0 && (
                          <div className="pl-3 space-y-0.5 text-[11px] text-muted-foreground">
                            {item.addons.map((addon, aIdx) => (
                              <div key={aIdx} className="flex items-center justify-between gap-2">
                                <span>
                                  + {addon.quantity}x {addon.name}
                                </span>
                                <span className="font-mono tabular-nums">
                                  {formatCurrency(addon.subtotal)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Customer note if present */}
                  {order.notes && order.notes.trim() && (
                    <div className="flex items-start gap-1.5 rounded-md bg-amber-500/10 border border-amber-500/20 px-2.5 py-1.5 text-[11px] text-amber-500">
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>
                        <strong className="font-semibold">Customer Note:</strong> {order.notes}
                      </span>
                    </div>
                  )}

                  {/* Quick actions */}
                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-border/40">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      className="h-7 text-xs gap-1 cursor-pointer"
                      onClick={() => onPrintBill(order.id)}
                    >
                      <Printer className="h-3 w-3" />
                      Bill
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      className="h-7 text-xs gap-1 cursor-pointer"
                      onClick={() => onSelectOrderDetails(order)}
                    >
                      <Eye className="h-3 w-3" />
                      Details
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

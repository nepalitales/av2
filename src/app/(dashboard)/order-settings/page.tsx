"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  getOrderSettings,
  updateOrderSettings,
  ApiError,
  type ActivePaymentGateway,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Loader2, Bike, Store, CreditCard, ShieldCheck } from "lucide-react";

export default function OrderSettingsPage() {
  const [pickupEnabled, setPickupEnabled] = useState(true);
  const [deliveryEnabled, setDeliveryEnabled] = useState(true);
  const [deliveryFee, setDeliveryFee] = useState("0");
  const [pickupInstructions, setPickupInstructions] = useState("");
  const [paymentGateway, setPaymentGateway] =
    useState<ActivePaymentGateway>("phonepe");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const res = await getOrderSettings({ forceRefresh: true });
      setPickupEnabled(res.settings.pickupEnabled);
      setDeliveryEnabled(res.settings.deliveryEnabled);
      setDeliveryFee(String(res.settings.deliveryFee));
      setPickupInstructions(res.settings.pickupInstructions);
      setPaymentGateway(res.settings.paymentGateway || "phonepe");
    } catch {
      toast.error("Failed to load order settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSave = async () => {
    if (!pickupEnabled && !deliveryEnabled) {
      toast.error("Enable at least pickup or delivery");
      return;
    }

    setSaving(true);
    try {
      await updateOrderSettings({
        pickupEnabled,
        deliveryEnabled,
        deliveryFee: Number(deliveryFee) || 0,
        pickupInstructions: pickupInstructions.trim(),
        paymentGateway,
      });
      toast.success(
        `Settings saved (Active gateway: ${paymentGateway === "phonepe" ? "PhonePe" : "Razorpay"})`,
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 pb-8">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-64 w-full max-w-lg rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          Order types &amp; payment gateway
        </h2>
        <p className="text-sm text-muted-foreground">
          Control pickup vs delivery options and hot-switch your active online payment gateway
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 max-w-4xl">
        <Card className="border-border/60 py-0 gap-0">
          <CardHeader className="p-5 pb-3 border-b border-border/60">
            <CardTitle className="text-base font-semibold">Fulfillment</CardTitle>
            <CardDescription className="text-xs">
              Pickup is collected from Metropolis Rivera, Kasarvadavali. Delivery covers Mumbai &amp; Thane.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between rounded-lg border border-border/60 p-4">
              <div className="flex items-center gap-3">
                <Store className="h-4 w-4 text-muted-foreground shrink-0" />
                <div className="space-y-0.5">
                  <Label htmlFor="pickup-enabled">Pickup</Label>
                  <p className="text-xs text-muted-foreground">
                    Customer collects from Metropolis Rivera, Kasarvadavali kitchen
                  </p>
                </div>
              </div>
              <Switch
                id="pickup-enabled"
                checked={pickupEnabled}
                onCheckedChange={setPickupEnabled}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border/60 p-4">
              <div className="flex items-center gap-3">
                <Bike className="h-4 w-4 text-muted-foreground shrink-0" />
                <div className="space-y-0.5">
                  <Label htmlFor="delivery-enabled">Doorstep delivery</Label>
                  <p className="text-xs text-muted-foreground">
                    Dispatched to customer address across Mumbai &amp; Thane
                  </p>
                </div>
              </div>
              <Switch
                id="delivery-enabled"
                checked={deliveryEnabled}
                onCheckedChange={setDeliveryEnabled}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="pickup-note">Pickup instructions</Label>
              <Textarea
                id="pickup-note"
                value={pickupInstructions}
                onChange={(e) => setPickupInstructions(e.target.value)}
                placeholder="Collect from Metropolis Rivera, shop no 10, kasarvadavali, opp to Laxmi Narayan mandir, 400615..."
                disabled={!pickupEnabled}
                rows={3}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60 py-0 gap-0">
          <CardHeader className="p-5 pb-3 border-b border-border/60">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-muted-foreground" />
                Active Payment Gateway
              </CardTitle>
              <Badge variant="outline" className="text-[11px] uppercase">
                {paymentGateway}
              </Badge>
            </div>
            <CardDescription className="text-xs">
              Switch immediately without redeploying. Previous orders stay bound to their original gateway for refunds and verification.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => setPaymentGateway("phonepe")}
              className={`text-left rounded-lg border p-4 transition-colors cursor-pointer ${
                paymentGateway === "phonepe"
                  ? "border-primary bg-primary/5"
                  : "border-border/60 hover:border-border"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm text-foreground">
                  PhonePe (Standard Checkout v2)
                </span>
                {paymentGateway === "phonepe" && (
                  <Badge className="text-[10px]">Active</Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Desktop opens PhonePe IFrame (QR, UPI, Cards, NetBanking). Mobile redirects directly to UPI apps (PhonePe, GPay, Paytm).
              </p>
            </button>

            <button
              type="button"
              onClick={() => setPaymentGateway("razorpay")}
              className={`text-left rounded-lg border p-4 transition-colors cursor-pointer ${
                paymentGateway === "razorpay"
                  ? "border-primary bg-primary/5"
                  : "border-border/60 hover:border-border"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm text-foreground">
                  Razorpay (Fallback Gateway)
                </span>
                {paymentGateway === "razorpay" && (
                  <Badge className="text-[10px]">Active</Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Opens Razorpay modal across all devices. Instant failover if PhonePe experiences downtime.
              </p>
            </button>

            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-muted-foreground flex items-start gap-2 mt-1">
              <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>
                Analytics, revenue reports, and customer history remain unified across both gateways.
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Button
        size="sm"
        onClick={handleSave}
        disabled={saving}
        className="h-9 text-xs gap-2 cursor-pointer"
      >
        {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        Save settings
      </Button>
    </div>
  );
}

"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
  type ReactNode,
} from "react";
import {
  getAdminWsUrl,
  getOrderLiveSummary,
  invalidateCache,
  requestRealtimeTicket,
} from "@/lib/api";
import { toast } from "sonner";
import { soundManager, type AudioSettings } from "@/lib/order-audio";

export interface OrderEventData {
  orderId: string;
  orderNumber: string;
  status: string;
  seq?: number;
  summary?: Record<string, unknown>;
  timestamp?: string;
}

export interface RealtimeSystemEvent {
  type: string;
  version?: number;
  entity?: string;
  action?: string;
  entityId?: string;
  seq?: number;
  timestamp?: string;
}

export interface OrderLiveCounts {
  placed: number;
  preparing: number;
  ready: number;
  porterBooked: number;
  delivered: number;
  cancelled: number;
}

export type OrderEventListener = (event: { type: string; data: OrderEventData }) => void;
export type SystemEventListener = (event: RealtimeSystemEvent) => void;

export interface OrderEventsContextValue {
  isConnected: boolean;
  counts: OrderLiveCounts | null;
  lastEvent: { type: string; data: OrderEventData } | null;
  audioSettings: AudioSettings;
  isAudioUnlocked: boolean;
  toggleSound: () => void;
  setAudioSettings: (newSettings: Partial<AudioSettings>) => void;
  testChime: () => Promise<boolean>;
  subscribe: (listener: OrderEventListener) => () => void;
  subscribeCatalog: (listener: SystemEventListener) => () => void;
  subscribeWindow: (listener: SystemEventListener) => () => void;
}

const OrderEventsContext = createContext<OrderEventsContextValue | null>(null);

export interface UseOrderEventsOptions {
  onOrderChange?: (event: { type: string; data: OrderEventData }) => void;
  onCatalogChange?: (event: RealtimeSystemEvent) => void;
  onWindowChange?: (event: RealtimeSystemEvent) => void;
  enableToasts?: boolean;
}

const FALLBACK_POLL_MS = 60_000;

export function OrderEventsProvider({ children }: { children: ReactNode }) {
  const [isConnected, setIsConnected] = useState(false);
  const [counts, setCounts] = useState<OrderLiveCounts | null>(null);
  const [lastEvent, setLastEvent] = useState<{ type: string; data: OrderEventData } | null>(null);
  const [audioSettings, setAudioSettingsState] = useState<AudioSettings>(() =>
    soundManager.getSettings(),
  );
  const [isAudioUnlocked, setIsAudioUnlocked] = useState(false);

  const listenersRef = useRef<Set<OrderEventListener>>(new Set());
  const catalogListenersRef = useRef<Set<SystemEventListener>>(new Set());
  const windowListenersRef = useRef<Set<SystemEventListener>>(new Set());
  const prevCountsRef = useRef<OrderLiveCounts | null>(null);
  const lastSeqRef = useRef<number>(0);

  useEffect(() => {
    return soundManager.subscribe((newSettings) => {
      setAudioSettingsState(newSettings);
    });
  }, []);

  useEffect(() => {
    const updateUnlock = () => setIsAudioUnlocked(soundManager.isUnlocked());
    updateUnlock();
    window.addEventListener("pointerdown", updateUnlock, { passive: true });
    window.addEventListener("keydown", updateUnlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", updateUnlock);
      window.removeEventListener("keydown", updateUnlock);
    };
  }, []);

  const subscribe = useCallback((listener: OrderEventListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const subscribeCatalog = useCallback((listener: SystemEventListener) => {
    catalogListenersRef.current.add(listener);
    return () => {
      catalogListenersRef.current.delete(listener);
    };
  }, []);

  const subscribeWindow = useCallback((listener: SystemEventListener) => {
    windowListenersRef.current.add(listener);
    return () => {
      windowListenersRef.current.delete(listener);
    };
  }, []);

  const toggleSound = useCallback(() => {
    const next = !audioSettings.enabled;
    soundManager.saveSettings({ enabled: next });
    if (next) {
      soundManager.testChime();
    }
  }, [audioSettings.enabled]);

  const setAudioSettings = useCallback((newSettings: Partial<AudioSettings>) => {
    soundManager.saveSettings(newSettings);
  }, []);

  const testChime = useCallback(async () => {
    const ok = await soundManager.testChime();
    setIsAudioUnlocked(soundManager.isUnlocked());
    return ok;
  }, []);

  const handleIncomingOrderEvent = useCallback((type: string, data: OrderEventData) => {
    setLastEvent({ type, data });

    if (type === "ORDER_PLACED" || type === "order_created") {
      soundManager.playOrderChime();
      toast.success(`New Order #${data.orderNumber} placed!`, {
        description: `Status: ${(data.status || "PLACED").toUpperCase()} • Click to view in orders dashboard.`,
        duration: 7000,
        action: {
          label: "View Orders",
          onClick: () => {
            if (typeof window !== "undefined" && window.location.pathname !== "/orders") {
              window.location.href = "/orders";
            }
          },
        },
      });
    } else if (type === "ORDER_CANCELLED" || type === "order_cancelled") {
      toast.warning(`Order #${data.orderNumber} cancelled`, {
        description: `Status: ${data.status}`,
        duration: 5000,
      });
    } else if (type === "ORDER_DELETED") {
      toast.info(`POS Order #${data.orderNumber} voided/deleted`, { duration: 4000 });
    } else if (type === "ORDER_STATUS_UPDATED" && data.status === "out_for_delivery") {
      toast.info(`Delivery update for #${data.orderNumber}: ${data.status}`);
    }

    listenersRef.current.forEach((cb) => {
      try {
        cb({ type, data });
      } catch (err) {
        console.error("Error in order event listener:", err);
      }
    });
  }, []);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let isUnmounted = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let fallbackPollTimer: ReturnType<typeof setInterval> | null = null;
    let reconnectAttempt = 0;

    async function fetchSummaryFallback() {
      try {
        const res = await getOrderLiveSummary();
        if (isUnmounted) return;
        if (res.counts) {
          if (
            prevCountsRef.current &&
            res.counts.placed > prevCountsRef.current.placed
          ) {
            soundManager.playOrderChime();
          }
          prevCountsRef.current = res.counts;
          setCounts(res.counts);
        }
      } catch {
        // Ignore transient network errors
      }
    }

    async function connectWebSocket() {
      if (isUnmounted) return;
      try {
        const ticketRes = await requestRealtimeTicket();
        if (isUnmounted) return;

        const wsUrl = getAdminWsUrl(ticketRes.ticket, lastSeqRef.current);
        const socket = new WebSocket(wsUrl);
        ws = socket;

        socket.onopen = () => {
          if (isUnmounted) {
            socket.close();
            return;
          }
          reconnectAttempt = 0;
          setIsConnected(true);
          void fetchSummaryFallback();

          if (pingTimer) clearInterval(pingTimer);
          pingTimer = setInterval(() => {
            if (socket.readyState === WebSocket.OPEN) {
              socket.send("ping");
            }
          }, 25_000);
        };

        socket.onmessage = (evt) => {
          try {
            const msg = JSON.parse(String(evt.data || "{}"));
            if (msg.type === "pong") return;

            if (typeof msg.seq === "number" && msg.seq > lastSeqRef.current) {
              lastSeqRef.current = msg.seq;
            }

            if (msg.type === "CONNECTED") return;

            if (msg.type === "ADMIN_CATALOG_UPDATED") {
              invalidateCache("/products");
              invalidateCache("/categories");
              invalidateCache("/addons");
              invalidateCache("/faqs");
              catalogListenersRef.current.forEach((cb) => {
                try {
                  cb(msg);
                } catch {
                  // Ignore callback errors
                }
              });
              return;
            }

            if (msg.type === "ADMIN_WINDOW_UPDATED") {
              invalidateCache("/order-windows");
              invalidateCache("/weekly-off");
              invalidateCache("/holidays");
              invalidateCache("/dispatch-windows");
              invalidateCache("/order-settings");
              windowListenersRef.current.forEach((cb) => {
                try {
                  cb(msg);
                } catch {
                  // Ignore callback errors
                }
              });
              return;
            }

            if (
              msg.type === "ORDER_PLACED" ||
              msg.type === "ORDER_STATUS_UPDATED" ||
              msg.type === "ORDER_CANCELLED" ||
              msg.type === "ORDER_DELETED" ||
              msg.type === "REFUND_UPDATED"
            ) {
              handleIncomingOrderEvent(msg.type, {
                orderId: String(msg.orderId || ""),
                orderNumber: String(msg.orderNumber || ""),
                status: String(msg.status || msg.refundStatus || ""),
                seq: msg.seq,
                summary: msg.order,
                timestamp: msg.timestamp,
              });
              void fetchSummaryFallback();
            }
          } catch {
            // Ignore malformed socket frames
          }
        };

        socket.onclose = () => {
          setIsConnected(false);
          if (pingTimer) {
            clearInterval(pingTimer);
            pingTimer = null;
          }
          if (!isUnmounted) {
            const delayMs = Math.min(15_000, 1000 * Math.pow(2, reconnectAttempt++));
            reconnectTimer = setTimeout(connectWebSocket, delayMs);
          }
        };

        socket.onerror = () => {
          socket.close();
        };
      } catch {
        setIsConnected(false);
        if (!isUnmounted) {
          const delayMs = Math.min(15_000, 2000 * Math.pow(2, reconnectAttempt++));
          reconnectTimer = setTimeout(connectWebSocket, delayMs);
        }
      }
    }

    void fetchSummaryFallback();
    void connectWebSocket();
    fallbackPollTimer = setInterval(() => {
      if (!document.hidden && (!ws || ws.readyState !== WebSocket.OPEN)) {
        void fetchSummaryFallback();
      }
    }, FALLBACK_POLL_MS);

    const handleVisibility = () => {
      if (!document.hidden && (!ws || ws.readyState !== WebSocket.OPEN)) {
        void connectWebSocket();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      isUnmounted = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      if (fallbackPollTimer) clearInterval(fallbackPollTimer);
      if (ws) ws.close();
    };
  }, [handleIncomingOrderEvent]);

  const value: OrderEventsContextValue = {
    isConnected,
    counts,
    lastEvent,
    audioSettings,
    isAudioUnlocked,
    toggleSound,
    setAudioSettings,
    testChime,
    subscribe,
    subscribeCatalog,
    subscribeWindow,
  };

  return <OrderEventsContext.Provider value={value}>{children}</OrderEventsContext.Provider>;
}

export function useOrderEvents(options: UseOrderEventsOptions = {}) {
  const context = useContext(OrderEventsContext);
  const { onOrderChange, onCatalogChange, onWindowChange } = options;

  useEffect(() => {
    if (!context || !onOrderChange) return;
    return context.subscribe(onOrderChange);
  }, [context, onOrderChange]);

  useEffect(() => {
    if (!context || !onCatalogChange) return;
    return context.subscribeCatalog(onCatalogChange);
  }, [context, onCatalogChange]);

  useEffect(() => {
    if (!context || !onWindowChange) return;
    return context.subscribeWindow(onWindowChange);
  }, [context, onWindowChange]);

  if (!context) {
    return {
      isConnected: false,
      counts: null,
      lastEvent: null,
      audioSettings: soundManager.getSettings(),
      isAudioUnlocked: soundManager.isUnlocked(),
      toggleSound: () => {},
      setAudioSettings: () => {},
      testChime: async () => false,
    };
  }

  return {
    isConnected: context.isConnected,
    counts: context.counts,
    lastEvent: context.lastEvent,
    audioSettings: context.audioSettings,
    isAudioUnlocked: context.isAudioUnlocked,
    toggleSound: context.toggleSound,
    setAudioSettings: context.setAudioSettings,
    testChime: context.testChime,
  };
}

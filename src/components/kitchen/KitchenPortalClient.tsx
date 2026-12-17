'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  RefreshCw,
  RotateCcw,
  Sparkles,
  UtensilsCrossed,
  Volume2,
} from 'lucide-react';
import { Order } from '@/types';
import { getAudioState, playOrderBellSound, unlockAudio } from '@/lib/hardware/sound-effects';
import { normalizeTableNumber } from '@/lib/table-utils';
import {
  buildAcceptedOrderUpdate,
  getPendingAcceptOrders,
  getPendingOrdersKey,
} from '@/lib/order-alerts';

type KitchenTab = 'ACTIVE' | 'READY';

export default function KitchenPortalClient() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeTab, setActiveTab] = useState<KitchenTab>('ACTIVE');
  const [stationFilter, setStationFilter] = useState<string>('ALL');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(false);
  const [audioState, setAudioState] = useState<'running' | 'suspended' | 'unavailable'>('suspended');
  const [recentAlerts, setRecentAlerts] = useState<Order[]>([]);
  const [isSyncing, setIsSyncing] = useState<boolean>(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(0);

  const initialSeedDoneRef = useRef<boolean>(false);
  const knownActiveIdsRef = useRef<Set<string>>(new Set());
  const pendingLocalUpdateRef = useRef<Map<string, number>>(new Map());
  const isPollingRef = useRef<boolean>(false);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // Refresh prep timers every 15 seconds & keep truthful audio context state
  useEffect(() => {
    setNowMs(Date.now());
    const syncAudioState = () => {
      const state = getAudioState();
      setAudioState(state);
      if (state === 'running') setAudioUnlocked(true);
    };
    syncAudioState();
    const timer = setInterval(() => {
      setNowMs(Date.now());
      syncAudioState();
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const activateKitchenAlerts = useCallback(() => {
    const unlocked = unlockAudio();
    const state = getAudioState();
    setAudioState(state);
    if (unlocked || state === 'running') setAudioUnlocked(true);
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  }, []);

  // Unlock browser audio on first pointer or key interaction anywhere & register offline Service Worker
  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    const handleFirstTap = () => {
      activateKitchenAlerts();
    };
    window.addEventListener('pointerdown', handleFirstTap, { passive: true });
    window.addEventListener('keydown', handleFirstTap, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstTap);
      window.removeEventListener('keydown', handleFirstTap);
    };
  }, [activateKitchenAlerts]);

  const notifySimultaneousOrders = useCallback((incomingList: Order[]) => {
    if (incomingList.length === 0) return;

    setRecentAlerts((prev) => {
      const merged = [...incomingList, ...prev.filter((p) => !incomingList.some((n) => n.id === p.id))];
      return merged.slice(0, 6);
    });

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([300, 100, 300, 100, 300]);
    }

    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      incomingList.forEach((ord) => {
        const tbl = ord.tableNumber
          ? `Table ${normalizeTableNumber(ord.tableNumber) || ord.tableNumber}`
          : ord.orderType;
        const itemCount = ord.items.reduce((s, it) => s + (it.quantity || 1), 0);
        try {
          new Notification(`🔔 New Kitchen Order: ${tbl}`, {
            body: `#${ord.orderNumber} (${itemCount} items)${ord.customerName ? ` • ${ord.customerName}` : ''}`,
            tag: ord.id,
            requireInteraction: true,
          });
        } catch {}
      });
    }
  }, []);

  const fetchOrdersFromServer = useCallback(async () => {
    if (isPollingRef.current) return;
    isPollingRef.current = true;
    try {
      const res = await fetch(`/api/orders?ts=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (!Array.isArray(data.orders)) return;

      const serverOrders: Order[] = data.orders;
      const activeList = serverOrders.filter(
        (o) => o.status === 'PLACED' || o.status === 'CONFIRMED' || o.status === 'KITCHEN_PREPARING'
      );

      if (!initialSeedDoneRef.current) {
        activeList.forEach((o) => knownActiveIdsRef.current.add(o.id));
        initialSeedDoneRef.current = true;
      } else {
        const newlyArrived = activeList.filter((o) => !knownActiveIdsRef.current.has(o.id));
        if (newlyArrived.length > 0) {
          newlyArrived.forEach((o) => knownActiveIdsRef.current.add(o.id));
          notifySimultaneousOrders(newlyArrived);
        }
      }

      const now = Date.now();
      setOrders((prev) => {
        const prevById = new Map(prev.map((o) => [o.id, o]));
        return serverOrders.map((srv) => {
          const pendingUntil = pendingLocalUpdateRef.current.get(srv.id);
          if (pendingUntil && now < pendingUntil && prevById.has(srv.id)) {
            return prevById.get(srv.id)!;
          }
          return srv;
        });
      });

      setLastSyncedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      setIsSyncing(false);
    } catch (err) {
      console.error('Kitchen poll error:', err);
    } finally {
      isPollingRef.current = false;
    }
  }, [notifySimultaneousOrders]);

  useEffect(() => {
    fetchOrdersFromServer();
    const timer = setInterval(fetchOrdersFromServer, 800);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('restroflow_realtime_sync');
      bc.onmessage = () => {
        fetchOrdersFromServer();
      };
    }

    return () => {
      clearInterval(timer);
      bc?.close();
    };
  }, [fetchOrdersFromServer]);

  const pushOrderUpdate = async (updatedOrder: Order) => {
    pendingLocalUpdateRef.current.set(updatedOrder.id, Date.now() + 2500);
    setOrders((prev) => prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o)));
    setBusyOrderId(updatedOrder.id);

    try {
      await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'UPDATE_ORDER', order: updatedOrder }),
      });
    } catch (err) {
      console.error('Kitchen update failed:', err);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleStartPreparing = async (order: Order) => {
    const updated = buildAcceptedOrderUpdate(order);
    await pushOrderUpdate(updated);
  };

  const handleToggleItemReady = async (order: Order, itemId: string) => {
    const updatedItems = order.items.map((it) =>
      it.id === itemId
        ? { ...it, status: it.status === 'READY' ? ('PREPARING' as const) : ('READY' as const) }
        : it
    );
    const updated: Order = {
      ...order,
      status: order.status === 'PLACED' ? 'KITCHEN_PREPARING' : order.status,
      items: updatedItems,
      updatedAt: new Date().toISOString(),
    };
    await pushOrderUpdate(updated);
  };

  const handleMarkOrderReady = async (order: Order) => {
    const updated: Order = {
      ...order,
      status: 'READY',
      items: order.items.map((it) => ({ ...it, status: 'READY' })),
      updatedAt: new Date().toISOString(),
    };
    await pushOrderUpdate(updated);
    setRecentAlerts((prev) => prev.filter((a) => a.id !== order.id));
  };

  const handleMarkServed = async (order: Order) => {
    const updated: Order = {
      ...order,
      status: order.isPaid ? 'COMPLETED' : 'SERVED',
      items: order.items.map((it) => ({ ...it, status: 'SERVED' })),
      updatedAt: new Date().toISOString(),
    };
    await pushOrderUpdate(updated);
  };

  const handleRecallToKitchen = async (order: Order) => {
    const updated: Order = {
      ...order,
      status: 'KITCHEN_PREPARING',
      items: order.items.map((it) => ({ ...it, status: 'PREPARING' })),
      updatedAt: new Date().toISOString(),
    };
    await pushOrderUpdate(updated);
  };

  const activeKitchenOrders = useMemo(() => {
    return orders
      .filter((o) => o.status === 'PLACED' || o.status === 'CONFIRMED' || o.status === 'KITCHEN_PREPARING')
      .sort((a, b) => {
        const aUnaccepted = a.status === 'PLACED' || a.status === 'CONFIRMED' ? 0 : 1;
        const bUnaccepted = b.status === 'PLACED' || b.status === 'CONFIRMED' ? 0 : 1;
        if (aUnaccepted !== bUnaccepted) return aUnaccepted - bUnaccepted;
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      });
  }, [orders]);

  // Orders not yet accepted by Kitchen -> ring bell repeatedly until accepted
  const pendingAcceptOrders = useMemo(
    () => getPendingAcceptOrders(activeKitchenOrders),
    [activeKitchenOrders]
  );

  const pendingAcceptKey = useMemo(
    () => getPendingOrdersKey(pendingAcceptOrders),
    [pendingAcceptOrders]
  );

  useEffect(() => {
    if (!soundEnabled || !pendingAcceptKey) return;

    const ringNow = () => {
      if (!soundEnabledRef.current) return;
      playOrderBellSound();
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([260, 120, 260]);
      }
    };

    ringNow();
    const ringTimer = setInterval(ringNow, 2200);
    return () => clearInterval(ringTimer);
  }, [soundEnabled, pendingAcceptKey]);

  const handleAcceptAllPending = async () => {
    activateKitchenAlerts();
    await Promise.all(pendingAcceptOrders.map((ord) => handleStartPreparing(ord)));
    setRecentAlerts([]);
  };

  const readyOrders = useMemo(() => {
    return orders
      .filter((o) => o.status === 'READY')
      .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
  }, [orders]);

  const displayedOrders = activeTab === 'ACTIVE' ? activeKitchenOrders : readyOrders;

  return (
    <div className="min-h-dvh bg-[#f5f0e8] text-[#5c040e] flex flex-col font-sans select-none">
      {/* Top Kitchen Header */}
      <header className="sticky top-0 z-30 bg-[#5c040e] text-[#f5f0e8] px-4 sm:px-6 py-3.5 shadow-md">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#f5f0e8]/15 border border-[#f5f0e8]/25 flex items-center justify-center shrink-0">
              <ChefHat className="w-5 h-5 text-[#f5f0e8]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight leading-none">
                  दोghut Kitchen Portal
                </h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  LIVE
                </span>
              </div>
              <p className="text-[11px] text-[#f5f0e8]/75 mt-1">
                {lastSyncedAt ? `Synced ${lastSyncedAt}` : isSyncing ? 'Connecting to POS...' : 'Live Kitchen Queue'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Sound Enable / Test Bell */}
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                setAudioUnlocked(true);
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playOrderBellSound();
              }}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                soundEnabled
                  ? 'bg-[#f5f0e8] text-[#5c040e] border-[#f5f0e8]'
                  : 'bg-[#f5f0e8]/10 text-[#f5f0e8]/80 border-[#f5f0e8]/25'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
              <span>{soundEnabled ? (audioUnlocked ? 'Bell Sound On' : 'Tap to Enable Bell') : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                unlockAudio();
                setAudioUnlocked(true);
                playOrderBellSound();
              }}
              className="px-3 py-2 rounded-full bg-[#f5f0e8]/15 hover:bg-[#f5f0e8]/25 border border-[#f5f0e8]/25 text-xs font-bold cursor-pointer"
            >
              🔔 Test Bell
            </button>

            <button
              type="button"
              onClick={fetchOrdersFromServer}
              title="Refresh tickets now"
              className="p-2 rounded-full bg-[#f5f0e8]/15 hover:bg-[#f5f0e8]/25 border border-[#f5f0e8]/25 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <Link
              href="/"
              className="px-3 py-2 rounded-full bg-[#f5f0e8]/15 hover:bg-[#f5f0e8]/25 border border-[#f5f0e8]/25 text-xs font-bold"
            >
              POS Billing
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-4">
        {/* Browser Autoplay Warning Banner when tab hasn't been tapped yet */}
        {soundEnabled && audioState === 'suspended' && (
          <button
            type="button"
            onClick={() => {
              activateKitchenAlerts();
              playOrderBellSound();
            }}
            className="w-full p-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-[#5c040e] border-2 border-[#5c040e] shadow-md flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2.5 text-left">
              <Volume2 className="w-5 h-5 shrink-0 animate-bounce" />
              <div>
                <div className="text-xs sm:text-sm font-black uppercase">
                  Browser Sound Is Paused — Tap Here Once to Activate Loud Kitchen Bell
                </div>
                <div className="text-[11px] font-semibold">
                  Required by Chrome/Safari on fresh tabs so orders ring automatically at full volume.
                </div>
              </div>
            </div>
            <span className="px-3 py-1.5 rounded-full bg-[#5c040e] text-[#f5f0e8] text-xs font-extrabold shrink-0">
              Activate Sound &amp; Alerts
            </span>
          </button>
        )}

        {/* Continuous Ringing Alert Banner listing ALL simultaneous unaccepted orders */}
        {pendingAcceptOrders.length > 0 && (
          <div className="p-3.5 sm:p-4 rounded-2xl bg-[#5c040e] text-[#f5f0e8] border-2 border-amber-300 shadow-lg flex flex-wrap items-center justify-between gap-3 animate-in slide-in-from-top-2">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-full bg-amber-300 text-[#5c040e] flex items-center justify-center shrink-0 animate-bounce">
                <Bell className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-black uppercase tracking-wide flex items-center gap-2 flex-wrap">
                  <span>
                    {soundEnabled ? '🔔 Bell Ringing' : '🔕 Bell Muted'} • {pendingAcceptOrders.length}{' '}
                    {pendingAcceptOrders.length === 1 ? 'New Order' : 'New Orders'} Waiting Acceptance
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  {pendingAcceptOrders.map((ord) => {
                    const tbl = ord.tableNumber
                      ? `Table ${normalizeTableNumber(ord.tableNumber) || ord.tableNumber}`
                      : ord.orderType;
                    return (
                      <span
                        key={ord.id}
                        className="px-2 py-0.5 rounded-full bg-amber-300 text-[#5c040e] text-[11px] font-extrabold"
                      >
                        {tbl} (#{ord.orderNumber})
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleAcceptAllPending}
              className="px-4 py-2 rounded-full bg-amber-300 hover:bg-amber-200 text-[#5c040e] text-xs font-black cursor-pointer shadow-xs shrink-0"
            >
              Accept All &amp; Stop Bell
            </button>
          </div>
        )}

        {/* Recent Incoming Multi-Table Toast (if accepted quickly) */}
        {recentAlerts.length > 0 && pendingAcceptOrders.length === 0 && (
          <div className="p-3.5 sm:p-4 rounded-2xl bg-[#5c040e] text-[#f5f0e8] border-2 border-amber-300 shadow-lg flex flex-wrap items-center justify-between gap-3 animate-in slide-in-from-top-2">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-full bg-amber-300 text-[#5c040e] flex items-center justify-center shrink-0">
                <Bell className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black uppercase tracking-wide">
                  Recent Kitchen Tickets ({recentAlerts.length})
                </div>
                <div className="text-xs text-[#f5f0e8]/85 truncate">
                  {recentAlerts
                    .map(
                      (ord) =>
                        `${
                          ord.tableNumber
                            ? `Table ${normalizeTableNumber(ord.tableNumber) || ord.tableNumber}`
                            : ord.orderType
                        } #${ord.orderNumber}`
                    )
                    .join(' • ')}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRecentAlerts([])}
              className="px-3.5 py-1.5 rounded-full bg-[#f5f0e8] text-[#5c040e] text-xs font-extrabold cursor-pointer"
            >
              Got It
            </button>
          </div>
        )}

        {/* Filter & Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 bg-[#fdfbf7] p-1 rounded-full border border-[#e6d9cc]">
            <button
              type="button"
              onClick={() => setActiveTab('ACTIVE')}
              className={`px-4 py-2 rounded-full text-xs font-extrabold transition-colors cursor-pointer ${
                activeTab === 'ACTIVE'
                  ? 'bg-[#5c040e] text-[#f5f0e8] shadow-xs'
                  : 'text-[#7b3a41] hover:text-[#5c040e]'
              }`}
            >
              Cooking Queue ({activeKitchenOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('READY')}
              className={`px-4 py-2 rounded-full text-xs font-extrabold transition-colors cursor-pointer ${
                activeTab === 'READY'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-[#7b3a41] hover:text-[#5c040e]'
              }`}
            >
              Ready to Serve ({readyOrders.length})
            </button>
          </div>

          {/* Station Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-[#fdfbf7] p-1 rounded-full border border-[#e6d9cc]">
            {[
              { id: 'ALL', label: 'All Stations' },
              { id: 'MAIN_KITCHEN', label: 'Main Kitchen' },
              { id: 'BEVERAGE', label: 'Chai & Coffee' },
              { id: 'DESSERT', label: 'Rabdi & Buns' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStationFilter(st.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  stationFilter === st.id
                    ? 'bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc]'
                    : 'text-[#7b3a41] hover:text-[#5c040e]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tickets Grid */}
        {displayedOrders.length === 0 ? (
          <div className="bg-[#fdfbf7] border border-[#e6d9cc] rounded-3xl p-10 sm:p-16 text-center space-y-3">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <h2 className="text-lg font-extrabold text-[#5c040e]">
              {activeTab === 'ACTIVE' ? 'Kitchen Line Clear' : 'No Orders Waiting for Pickup'}
            </h2>
            <p className="text-xs text-[#7b3a41] max-w-md mx-auto">
              {activeTab === 'ACTIVE'
                ? 'New orders from Customer QR tables (T-1..T-10) and POS Billing appear here automatically with a bell alert.'
                : 'Orders you mark as Ready will show here until served to the table.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {displayedOrders.map((ord) => {
              const displayItems =
                stationFilter === 'ALL'
                  ? ord.items
                  : ord.items.filter((it) => it.kitchenStation === stationFilter);

              if (displayItems.length === 0) return null;

              const elapsedMins = nowMs
                ? Math.max(0, Math.floor((nowMs - new Date(ord.createdAt).getTime()) / 60000))
                : 0;
              const isUrgent = activeTab === 'ACTIVE' && elapsedMins >= 15;
              const isWarm = activeTab === 'ACTIVE' && elapsedMins >= 8 && elapsedMins < 15;
              const tableLabel = normalizeTableNumber(ord.tableNumber || ord.tableId) || ord.tableNumber || ord.orderType;
              const readyItemsCount = ord.items.filter((it) => it.status === 'READY' || it.status === 'SERVED').length;
              const isBusy = busyOrderId === ord.id;
              const isAwaitingAccept = activeTab === 'ACTIVE' && (ord.status === 'PLACED' || ord.status === 'CONFIRMED');

              return (
                <article
                  key={ord.id}
                  className={`rounded-[24px] border flex flex-col overflow-hidden shadow-xs transition-all ${
                    activeTab === 'READY'
                      ? 'bg-[#f4fbf7] border-emerald-300'
                      : isAwaitingAccept
                      ? 'bg-[#fffdf7] border-2 border-amber-400 ring-2 ring-amber-300/60'
                      : isUrgent
                      ? 'bg-[#fffafa] border-rose-400'
                      : 'bg-[#fdfbf7] border-[#e6d9cc]'
                  }`}
                >
                  {/* Ticket Header */}
                  <div
                    className={`px-4 py-3.5 border-b flex items-start justify-between gap-2 ${
                      activeTab === 'READY'
                        ? 'bg-emerald-50 border-emerald-200'
                        : isAwaitingAccept
                        ? 'bg-amber-50 border-amber-200'
                        : isUrgent
                        ? 'bg-rose-50 border-rose-200'
                        : 'bg-[#f5f0e8]/70 border-[#e6d9cc]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-1 rounded-full bg-[#5c040e] text-[#f5f0e8] text-xs font-black tracking-wide">
                          {ord.tableNumber || ord.tableId ? `TABLE ${tableLabel}` : ord.orderType}
                        </span>
                        <span className="text-xs font-mono font-extrabold text-[#5c040e]">
                          #{ord.orderNumber}
                        </span>
                        {ord.orderType === 'QR_ORDER' && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            QR Order
                          </span>
                        )}
                        {ord.isPaid && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                            PAID
                          </span>
                        )}
                        {isAwaitingAccept && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black animate-pulse">
                            RINGING • NEW
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-[#7b3a41] mt-1 truncate">
                        {ord.customerName || ord.waiterName || 'Table Guest'}
                        {ord.customerPhone ? ` • ${ord.customerPhone}` : ''}
                      </div>
                    </div>

                    <div
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black shrink-0 ${
                        activeTab === 'READY'
                          ? 'bg-emerald-600 text-white'
                          : isUrgent
                          ? 'bg-rose-600 text-white animate-pulse'
                          : isWarm
                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                          : 'bg-white text-[#5c040e] border border-[#e6d9cc]'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>{elapsedMins}m</span>
                    </div>
                  </div>

                  {/* Ticket Progress Bar */}
                  <div className="px-4 pt-2.5 pb-1 flex items-center justify-between text-[11px] font-bold text-[#7b3a41]">
                    <span>
                      Status:{' '}
                      <span className="text-[#5c040e] uppercase">
                        {ord.status.replace('_', ' ')}
                      </span>
                    </span>
                    <span>
                      {readyItemsCount}/{ord.items.length} ready
                    </span>
                  </div>

                  {/* Items List */}
                  <div className="p-4 pt-2 flex-1 space-y-2 max-h-80 overflow-y-auto">
                    {displayItems.map((item) => {
                      const isDone = item.status === 'READY' || item.status === 'SERVED';
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={isBusy || activeTab === 'READY'}
                          onClick={() => handleToggleItemReady(ord, item.id)}
                          className={`w-full text-left p-3 rounded-2xl border transition-all cursor-pointer ${
                            isDone
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900 opacity-75'
                              : 'bg-white border-[#e6d9cc] hover:border-[#5c040e]/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className={`font-extrabold text-sm ${isDone ? 'line-through' : 'text-[#5c040e]'}`}>
                              {item.quantity}× {item.productName}
                            </span>
                            {isDone ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shrink-0">
                                <Check className="w-3 h-3" />
                                Ready
                              </span>
                            ) : (
                              <span className="text-[10px] font-semibold text-[#7b3a41] bg-[#f5f0e8] px-2 py-0.5 rounded-full shrink-0">
                                Tap when done
                              </span>
                            )}
                          </div>

                          {item.variantName && (
                            <div className="text-[11px] font-semibold text-[#7b3a41] mt-0.5">
                              Size/Style: {item.variantName}
                            </div>
                          )}

                          {(item.selectedModifiers || []).length > 0 && (
                            <div className="text-[11px] text-[#7b3a41] mt-0.5">
                              + {item.selectedModifiers.map((m) => m.name).join(', ')}
                            </div>
                          )}

                          {item.notes && (
                            <div className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-1 rounded-lg mt-1.5">
                              Note: {item.notes}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Ticket Actions */}
                  <div className="p-4 pt-2 border-t border-[#e6d9cc]/70 bg-white/60 flex flex-col gap-2">
                    {activeTab === 'ACTIVE' ? (
                      <>
                        {(ord.status === 'PLACED' || ord.status === 'CONFIRMED') && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              unlockAudio();
                              setAudioUnlocked(true);
                              handleStartPreparing(ord);
                            }}
                            className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#5c040e] border border-amber-500 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-sm animate-pulse"
                          >
                            <Bell className="w-4 h-4" />
                            <span>Accept Order (Stop Bell)</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleMarkOrderReady(ord)}
                          className="w-full py-3 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] font-extrabold text-xs shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4 text-amber-300" />
                          <span>Mark Order Ready &amp; Notify Customer</span>
                        </button>
                      </>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRecallToKitchen(ord)}
                          className="px-3 py-2.5 rounded-xl bg-[#efe6da] text-[#5c040e] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Recall</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleMarkServed(ord)}
                          className="flex-1 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <UtensilsCrossed className="w-3.5 h-3.5" />
                          <span>Mark Served to Table</span>
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

'use client';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Bell, BellOff, Check } from 'lucide-react';
import { Sidebar, ActiveModule } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { ShiftModal } from '@/components/common/ShiftModal';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';
import { normalizeTableNumber, getTableOccupancySummary } from '@/lib/table-utils';
import {
  buildAcceptedOrderUpdate,
  getPendingAcceptOrders,
  getPendingOrdersKey,
  shouldPosTerminalRingForOrder,
} from '@/lib/order-alerts';

// 9 Primary Modules
import { BillingModule } from '@/components/modules/billing/BillingModule';
import { InventoryModule } from '@/components/modules/inventory/InventoryModule';
import { OnlineOrderingModule } from '@/components/modules/online-ordering/OnlineOrderingModule';
import { ReportingModule } from '@/components/modules/reporting/ReportingModule';
import { MenuModule } from '@/components/modules/menu/MenuModule';
import { CrmModule } from '@/components/modules/crm/CrmModule';
import { PurchaseModule } from '@/components/modules/purchase/PurchaseModule';
import { OfflinePosModule } from '@/components/modules/offline-pos/OfflinePosModule';
import { MarketingModule } from '@/components/modules/marketing/MarketingModule';

// Integrated Specialized Systems
import { KdsModule } from '@/components/modules/kds/KdsModule';
import { CaptainModule } from '@/components/modules/captain/CaptainModule';
import { SaasAdminModule } from '@/components/modules/saas-admin/SaasAdminModule';

import { playOrderBellSound, playWaiterCallSound, unlockAudio } from '@/lib/hardware/sound-effects';
import { Order, Table, User } from '@/types';
import { PosLoginScreen } from '@/components/auth/PosLoginScreen';
import {
  clearPosAuthUserId,
  getStoredPosAuthUserId,
  savePosAuthUserId,
} from '@/lib/pos-auth';

export default function RestroFlowMain() {
  const [activeModule, setActiveModule] = useState<ActiveModule>('billing');
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [authenticatedUserId, setAuthenticatedUserId] = useState<string | null>(null);
  const [menuProductToEditId, setMenuProductToEditId] = useState<string | null>(null);
  const [menuProductToRemoveId, setMenuProductToRemoveId] = useState<string | null>(null);
  const [posBellEnabled, setPosBellEnabled] = useState(true);
  const remoteOrderIdsRef = useRef<Set<string>>(new Set());
  const posBellEnabledRef = useRef(posBellEnabled);
  posBellEnabledRef.current = posBellEnabled;
  const { notification, users, currentUser, orders, tenant } = useRestroStore();

  React.useEffect(() => {
    if (typeof document !== 'undefined' && tenant?.name) {
      document.title = `${tenant.name} POS | Restaurant Operating System`;
    }
  }, [tenant?.name]);

  const pendingPosRingOrders = useMemo(
    () =>
      getPendingAcceptOrders(orders).filter((ord) =>
        shouldPosTerminalRingForOrder(ord) || remoteOrderIdsRef.current.has(ord.id)
      ),
    [orders]
  );

  const pendingPosRingKey = useMemo(
    () => getPendingOrdersKey(pendingPosRingOrders),
    [pendingPosRingOrders]
  );

  // Ring POS bell continuously for every unaccepted incoming order until accepted
  React.useEffect(() => {
    if (!authenticatedUserId || !posBellEnabled || !pendingPosRingKey || activeModule === 'kds') {
      return;
    }

    const ringNow = () => {
      if (!posBellEnabledRef.current) return;
      playOrderBellSound();
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([260, 120, 260]);
      }
    };

    ringNow();
    const timer = setInterval(ringNow, 2200);
    return () => clearInterval(timer);
  }, [authenticatedUserId, posBellEnabled, pendingPosRingKey, activeModule]);

  const handleAcceptPosOrder = useCallback((ord: Order) => {
    unlockAudio();
    remoteOrderIdsRef.current.delete(ord.id);
    restroStore.saveOrder(buildAcceptedOrderUpdate(ord));
    restroStore.showNotification(
      'Order Accepted',
      `Order #${ord.orderNumber} accepted & sent to Kitchen`,
      'success'
    );
  }, []);

  const handleAcceptAllPosOrders = useCallback(() => {
    unlockAudio();
    pendingPosRingOrders.forEach((ord) => {
      remoteOrderIdsRef.current.delete(ord.id);
      restroStore.saveOrder(buildAcceptedOrderUpdate(ord));
    });
    restroStore.showNotification(
      'All Orders Accepted',
      `${pendingPosRingOrders.length} incoming ${pendingPosRingOrders.length === 1 ? 'order' : 'orders'} accepted`,
      'success'
    );
  }, [pendingPosRingOrders]);

  React.useEffect(() => {
    setIsMounted(true);
    const savedId = getStoredPosAuthUserId();
    if (savedId && users.some((u) => u.id === savedId)) {
      setAuthenticatedUserId(savedId);
      if (currentUser.id !== savedId) {
        restroStore.switchUser(savedId);
      }
    }
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  const handleLoginSuccess = (user: User, rememberTerminal: boolean) => {
    savePosAuthUserId(user.id, rememberTerminal);
    restroStore.switchUser(user.id);
    setAuthenticatedUserId(user.id);
    setActiveModule(user.role === 'KITCHEN_STAFF' ? 'kds' : 'billing');
  };

  const handleLockTerminal = () => {
    clearPosAuthUserId();
    setAuthenticatedUserId(null);
  };

  // Real-time bidirectional synchronization with server API (catches orders from mobile phones & auto-syncs offline queue)
  React.useEffect(() => {
    let isCancelled = false;
    let isPolling = false;
    let consecutiveFailures = 0;
    const handledCalls = new Set<string>();

    const pollServer = async () => {
      if (isPolling || isCancelled) return;
      isPolling = true;
      try {
        const res = await fetch(`/api/orders?t=${Date.now()}`, {
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
          },
        });
        if (!res.ok) {
          consecutiveFailures += 1;
          if (consecutiveFailures >= 2 || (typeof navigator !== 'undefined' && !navigator.onLine)) {
            restroStore.setOnlineStatus(false, { skipSync: true });
          }
          return;
        }

        consecutiveFailures = 0;
        const storeSnapshot = restroStore.getState();
        if (!storeSnapshot.isOnline) {
          restroStore.setOnlineStatus(true);
        } else if (storeSnapshot.offlineQueue.length > 0) {
          void restroStore.syncOfflineTransactions();
        }

        const data = await res.json();

        if (isCancelled) return;

        // 0. Bidirectional menu sync so Customer Portal always mirrors POS menu edits/removals
        if (Array.isArray(data.products) && data.menuUpdatedAt) {
          restroStore.applyServerMenu(data.products, data.categories, data.menuUpdatedAt);
        } else if (restroStore.getState().products.length > 0 && !data.menuUpdatedAt) {
          restroStore.syncMenuToServer();
        }

        // 1. Sync any new or updated orders from customer mobile phones / other POS terminals
        if (data.orders && Array.isArray(data.orders)) {
          const currentStoreOrders = restroStore.getState().orders;
          const currentById = new Map(currentStoreOrders.map((o) => [o.id, o]));

          const brandNewActiveOrders: Order[] = data.orders.filter((serverOrd: Order) => {
            if (restroStore.isOrderCancelled(serverOrd.id) || restroStore.isOrderSyncPending(serverOrd.id)) {
              return false;
            }
            const isActive =
              serverOrd.status !== 'PAID' &&
              serverOrd.status !== 'COMPLETED' &&
              serverOrd.status !== 'CANCELLED';
            return !currentById.has(serverOrd.id) && isActive;
          });

          // Silently import settled/historical server orders so Day/Week/Month reports stay complete across devices
          data.orders.forEach((serverOrd: Order) => {
            if (restroStore.isOrderCancelled(serverOrd.id) || restroStore.isOrderSyncPending(serverOrd.id)) {
              return;
            }
            if (!currentById.has(serverOrd.id) && (serverOrd.status === 'PAID' || serverOrd.status === 'COMPLETED' || serverOrd.isPaid)) {
              restroStore.saveOrder(serverOrd, { fromServer: true });
            }
          });

          // Reconcile status updates ONLY when server has a strictly newer timestamp and no local sync is pending
          data.orders.forEach((serverOrd: Order) => {
            if (restroStore.isOrderSyncPending(serverOrd.id)) return;
            const existing = currentById.get(serverOrd.id);
            if (!existing) return;

            if (restroStore.isOrderCancelled(serverOrd.id)) return;

            const serverTs = new Date(serverOrd.updatedAt || 0).getTime();
            const localTs = new Date(existing.updatedAt || 0).getTime();
            if (serverTs > localTs) {
              const becameReady = existing.status !== 'READY' && serverOrd.status === 'READY';
              restroStore.saveOrder(serverOrd, { fromServer: true });
              if (becameReady) {
                playOrderBellSound();
                if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                  navigator.vibrate([200, 100, 200]);
                }
                const targetLabel =
                  serverOrd.tableNumber || serverOrd.tableId
                    ? `Table ${normalizeTableNumber(serverOrd.tableNumber || serverOrd.tableId) || serverOrd.tableNumber}`
                    : `${serverOrd.orderType === 'COUNTER' ? 'Counter' : serverOrd.orderType} #${serverOrd.orderNumber}`;
                restroStore.showNotification(
                  `🍽️ Food Ready: ${targetLabel}`,
                  `${serverOrd.customerName ? `${serverOrd.customerName} • ` : ''}Order #${serverOrd.orderNumber} is ready for pickup/serving!`,
                  'success'
                );
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('RESTRO_ORDER_READY', { detail: serverOrd }));
                }
              }
            }
          });

          if (brandNewActiveOrders.length > 0) {
            let shouldPlayFallbackOneShot = false;
            brandNewActiveOrders.forEach((newOrder: Order) => {
              remoteOrderIdsRef.current.add(newOrder.id);
              restroStore.saveOrder(newOrder, { fromServer: true });
              if (!newOrder.kots || newOrder.kots.length === 0) {
                restroStore.fireKOT(newOrder.id, undefined, { keepPlaced: true });
              }
              if (newOrder.status !== 'PLACED' && newOrder.status !== 'CONFIRMED') {
                shouldPlayFallbackOneShot = true;
              }

              // Notify active BillingModule to automatically view this table and order
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('RESTRO_NEW_ORDER', { detail: newOrder }));
              }
            });

            // Trigger immediate chime for orders that didn't enter the pending-acceptance loop
            if (shouldPlayFallbackOneShot && posBellEnabledRef.current) {
              playOrderBellSound();
            }

            const first = brandNewActiveOrders[0];
            const allLabels = brandNewActiveOrders.map((ord) => {
              const tn = normalizeTableNumber(ord.tableNumber || ord.tableId) || ord.tableNumber;
              return tn ? `Table ${tn}` : ord.orderType;
            });
            const uniqueLabels = Array.from(new Set(allLabels));
            const totalItemsCount = brandNewActiveOrders.reduce(
              (acc, ord) => acc + ord.items.reduce((sum, it) => sum + (it.quantity || 1), 0),
              0
            );
            const totalValue = brandNewActiveOrders.reduce((acc, ord) => acc + (ord.finalTotal || 0), 0);
            const guestLabel = first.customerName ? `${first.customerName} • ` : '';
            const latestState = restroStore.getState();
            const occ = getTableOccupancySummary(latestState.tables, latestState.orders);

            restroStore.showNotification(
              brandNewActiveOrders.length > 1
                ? `🔔 ${brandNewActiveOrders.length} Simultaneous Orders: ${uniqueLabels.join(', ')}`
                : `🔔 New Live Order: ${uniqueLabels[0]}`,
              brandNewActiveOrders.length > 1
                ? `${brandNewActiveOrders.map((o) => `#${o.orderNumber}`).join(', ')} (${totalItemsCount} items • ₹${totalValue.toFixed(2)}) • ${occ.occupiedCount}/${occ.totalTables} tables occupied`
                : `${guestLabel}Order #${first.orderNumber} (${totalItemsCount} items • ₹${first.finalTotal.toFixed(2)}) • ${occ.occupiedCount}/${occ.totalTables} tables occupied`,
              'success'
            );

            if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
              brandNewActiveOrders.forEach((ord) => {
                const tn = normalizeTableNumber(ord.tableNumber || ord.tableId) || ord.tableNumber || ord.orderType;
                const count = ord.items.reduce((sum, it) => sum + (it.quantity || 1), 0);
                try {
                  new Notification(`दोghut POS — New Order (Table ${tn})`, {
                    body: `${ord.customerName ? `${ord.customerName} • ` : ''}${count} items • ₹${ord.finalTotal.toFixed(2)}`,
                    tag: ord.id,
                  });
                } catch {}
              });
            }
          }
        }

        // 2. Sync table statuses and currentOrderId from server (ignoring orders pending local sync/cancel)
        if (data.tables && Array.isArray(data.tables)) {
          const localTables = restroStore.getState().tables;
          data.tables.forEach((srvTable: Table) => {
            const loc = localTables.find((lt) => lt.id === srvTable.id || lt.number === srvTable.number);
            if (!loc) return;
            if (loc.currentOrderId && restroStore.isOrderSyncPending(loc.currentOrderId)) return;
            if (srvTable.currentOrderId && (restroStore.isOrderSyncPending(srvTable.currentOrderId) || restroStore.isOrderCancelled(srvTable.currentOrderId))) {
              return;
            }
            if (loc.status !== srvTable.status || loc.currentOrderId !== srvTable.currentOrderId) {
              restroStore.updateTable(loc.id, {
                status: srvTable.status,
                currentOrderId: srvTable.currentOrderId,
                occupiedSince: srvTable.occupiedSince,
              });
            }
          });
        }

        // 3. Check for customer waiter calls from mobile phones
        if (data.waiterCalls && Array.isArray(data.waiterCalls)) {
          for (const call of data.waiterCalls) {
            if (!handledCalls.has(call.id)) {
              handledCalls.add(call.id);
              playWaiterCallSound();
              restroStore.showNotification(
                `🔔 Waiter Call: Table ${call.tableNumber}`,
                `Guest at Table ${call.tableNumber} pressed 'Call Waiter' from their phone!`,
                'warn'
              );

              // Dismiss call on server
              fetch('/api/orders', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'DISMISS_WAITER_CALL', id: call.id }),
              }).catch(() => {});
            }
          }
        }
      } catch (err) {
        consecutiveFailures += 1;
        if (consecutiveFailures >= 2 || (typeof navigator !== 'undefined' && !navigator.onLine)) {
          restroStore.setOnlineStatus(false, { skipSync: true });
        }
      } finally {
        isPolling = false;
      }
    };

    const interval = setInterval(pollServer, 800);
    pollServer();

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('restroflow_realtime_sync');
      bc.onmessage = () => {
        pollServer();
      };
    }

    return () => {
      isCancelled = true;
      clearInterval(interval);
      bc?.close();
    };
  }, []);

  if (!isMounted) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#f5f0e8] text-[#5c040e] text-sm font-semibold">
        <div className="flex items-center gap-3">
          <div className="h-6 w-6 rounded-full border-2 border-[#5c040e] border-t-transparent motion-safe:animate-spin" />
          <span>Initializing दोghut POS</span>
        </div>
      </div>
    );
  }

  if (!authenticatedUserId) {
    return (
      <PosLoginScreen
        users={users}
        defaultUserId={currentUser?.id}
        brandName={tenant?.name}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  return (
    <div className="flex flex-col md:flex-row min-h-dvh md:h-dvh w-full overflow-x-hidden md:overflow-hidden bg-[#f5f0e8] font-sans antialiased text-[#5c040e]">
      {/* 1. Persistent Left Navigation Sidebar (Desktop) & Bottom Bar (Mobile) */}
      <Sidebar 
        activeModule={activeModule} 
        onSelectModule={setActiveModule}
        onOpenProfileModal={() => setIsShiftModalOpen(true)}
        onLockTerminal={handleLockTerminal}
      />

      {/* 2. Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0 md:overflow-hidden">
        {/* Mobile Brand Header when on Billing (since desktop hides Header on Billing) */}
        {activeModule === 'billing' && (
          <div className="md:hidden bg-[#5c040e] text-[#f5f0e8] px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-[#42030a] shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <img src="/doghut-logo-transparent.png" alt="दोghut" className="h-7 w-auto object-contain shrink-0" />
              <span className="text-xs font-bold tracking-wide truncate">{currentUser.name}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsShiftModalOpen(true)}
                className="px-2.5 py-1 rounded-full bg-[#f5f0e8]/15 border border-[#f5f0e8]/25 text-[11px] font-bold whitespace-nowrap"
              >
                Shift
              </button>
              <button
                type="button"
                onClick={handleLockTerminal}
                className="px-2.5 py-1 rounded-full bg-amber-300 text-[#5c040e] text-[11px] font-extrabold whitespace-nowrap"
              >
                Lock
              </button>
            </div>
          </div>
        )}

        {/* Show Top Header for non-billing modules */}
        {activeModule !== 'billing' && (
          <Header
            onOpenShiftModal={() => setIsShiftModalOpen(true)}
            onLockTerminal={handleLockTerminal}
          />
        )}

        {/* Continuous Ringing Alert Banner for Unaccepted Incoming Orders */}
        {pendingPosRingOrders.length > 0 && activeModule !== 'kds' && (
          <div className="px-3 sm:px-6 py-2.5 bg-[#5c040e] text-[#f5f0e8] border-b-2 border-amber-300 flex flex-wrap items-center justify-between gap-2 text-xs z-40 shadow-md">
            <div className="flex items-center gap-2.5 min-w-0 flex-1 flex-wrap">
              <div className="w-8 h-8 rounded-full bg-amber-300 text-[#5c040e] flex items-center justify-center shrink-0 animate-bounce">
                <Bell className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-black uppercase tracking-wide flex items-center gap-2 flex-wrap">
                  <span>
                    {posBellEnabled ? '🔔 Bell Ringing' : '🔕 Bell Muted'} • {pendingPosRingOrders.length}{' '}
                    {pendingPosRingOrders.length === 1 ? 'New Order' : 'New Orders'} Waiting Acceptance
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  {pendingPosRingOrders.map((ord) => {
                    const tn = normalizeTableNumber(ord.tableNumber || ord.tableId) || ord.tableNumber;
                    const label = tn ? `Table ${tn}` : ord.orderType;
                    return (
                      <button
                        key={ord.id}
                        type="button"
                        onClick={() => handleAcceptPosOrder(ord)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-300 hover:bg-amber-200 text-[#5c040e] text-[11px] font-black cursor-pointer transition-colors"
                      >
                        <Check className="w-3 h-3" />
                        <span>Accept {label} (#{ord.orderNumber})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  setPosBellEnabled((prev) => !prev);
                }}
                className="px-3 py-1.5 rounded-full bg-[#f5f0e8]/15 hover:bg-[#f5f0e8]/25 border border-[#f5f0e8]/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                {posBellEnabled ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                <span>{posBellEnabled ? 'Mute' : 'Unmute'}</span>
              </button>
              <button
                type="button"
                onClick={handleAcceptAllPosOrders}
                className="px-3.5 py-1.5 rounded-full bg-amber-300 hover:bg-amber-200 text-[#5c040e] text-[11px] font-black cursor-pointer shadow-xs"
              >
                Accept All &amp; Stop Bell
              </button>
            </div>
          </div>
        )}

        {/* Global Toast Alert Notification with Click-to-Play Audio */}
        {notification && (
          <div
            onClick={() => {
              unlockAudio();
              playOrderBellSound();
            }}
            title="Click notification to test chime sound"
            className="px-3 sm:px-6 py-2.5 bg-[#fdfbf7] border-b border-[#e6d9cc] flex flex-wrap items-center justify-between gap-2 text-xs z-40 shadow-sm animate-in slide-in-from-top-2 cursor-pointer hover:bg-[#f6e8ea]/50 transition-colors"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  notification.type === 'success'
                    ? 'bg-emerald-500 animate-pulse'
                    : notification.type === 'warn'
                    ? 'bg-amber-500 animate-pulse'
                    : notification.type === 'error'
                    ? 'bg-rose-500'
                    : 'bg-blue-500'
                }`}
              />
              <span className="font-bold text-[#5c040e] shrink-0">{notification.title}:</span>
              <span className="text-[#7b3a41] truncate">{notification.message}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="text-[11px] text-[#5c040e] font-bold flex items-center gap-1">
                <span>🔊 Ring Chime</span>
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  restroStore.clearNotification();
                }}
                className="text-[#8f5b60] hover:text-[#5c040e] font-bold ml-1 text-sm"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Dynamic Module Content View */}
        <main className="flex-1 flex flex-col min-w-0 overflow-y-auto md:overflow-hidden pb-16 md:pb-0">
          {activeModule === 'billing' && (
            <BillingModule
              onEditMenuProduct={(productId) => {
                setMenuProductToEditId(productId);
                setActiveModule('menu');
              }}
              onRemoveMenuProduct={(productId) => {
                setMenuProductToRemoveId(productId);
                setActiveModule('menu');
              }}
            />
          )}
          {activeModule === 'inventory' && <InventoryModule />}
          {activeModule === 'online-ordering' && <OnlineOrderingModule />}
          {activeModule === 'reporting' && <ReportingModule />}
          {activeModule === 'menu' && (
            <MenuModule
              productToEditId={menuProductToEditId}
              onProductEditHandled={() => setMenuProductToEditId(null)}
              productToRemoveId={menuProductToRemoveId}
              onProductRemoveHandled={() => setMenuProductToRemoveId(null)}
            />
          )}
          {activeModule === 'crm' && <CrmModule />}
          {activeModule === 'purchase' && <PurchaseModule />}
          {activeModule === 'offline-pos' && <OfflinePosModule />}
          {activeModule === 'marketing' && <MarketingModule />}
          
          {/* Operations Screens */}
          {activeModule === 'kds' && <KdsModule />}
          {activeModule === 'captain' && <CaptainModule />}
          {activeModule === 'saas-admin' && <SaasAdminModule />}
        </main>
      </div>

      {/* Cashier Shift Modal */}
      <ShiftModal isOpen={isShiftModalOpen} onClose={() => setIsShiftModalOpen(false)} />
    </div>
  );
}

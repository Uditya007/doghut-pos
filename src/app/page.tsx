'use client';

import React, { useState } from 'react';
import { Sidebar, ActiveModule } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { ShiftModal } from '@/components/common/ShiftModal';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';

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
import { Order, Table } from '@/types';

export default function RestroFlowMain() {
  const [activeModule, setActiveModule] = useState<ActiveModule>('billing');
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const { notification } = useRestroStore();

  React.useEffect(() => {
    setIsMounted(true);
  }, []);

  // Real-time bidirectional synchronization with server API (catches orders from mobile phones)
  React.useEffect(() => {
    let isCancelled = false;
    const handledCalls = new Set<string>();

    const pollServer = async () => {
      try {
        const res = await fetch(`/api/orders?t=${Date.now()}`, {
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
          },
        });
        if (!res.ok) return;
        const data = await res.json();

        if (isCancelled) return;

        // 1. Sync any new orders from customer mobile phones
        if (data.orders && Array.isArray(data.orders)) {
          const currentStoreOrders = restroStore.getState().orders;
          const currentIds = new Set(currentStoreOrders.map((o) => o.id));

          const brandNewOrders = data.orders.filter((serverOrd: Order) => !currentIds.has(serverOrd.id));

          if (brandNewOrders.length > 0) {
            brandNewOrders.forEach((newOrder: Order) => {
              // Supercede mock orders for this table
              const ordersList = restroStore.getState().orders;
              ordersList.forEach((o) => {
                if (o.id === 'ord-907653') {
                  o.status = 'COMPLETED';
                }
              });

              restroStore.saveOrder(newOrder);
              restroStore.fireKOT(newOrder.id);

              // Notify active BillingModule to automatically view this table and order
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('RESTRO_NEW_ORDER', { detail: newOrder }));
              }
            });

            // Play the restaurant service bell audio chime on the POS laptop!
            playOrderBellSound();

            const first = brandNewOrders[0];
            const tNum = first.tableNumber || '1';
            restroStore.showNotification(
              `🔔 New Live Order: Table ${tNum}`,
              `Customer placed Order #${first.orderNumber} (${first.items.length} items • $${first.finalTotal.toFixed(2)}) via mobile QR!`,
              'success'
            );
          }
        }

        // 2. Sync table statuses and currentOrderId from server
        if (data.tables && Array.isArray(data.tables)) {
          const localTables = restroStore.getState().tables;
          data.tables.forEach((srvTable: Table) => {
            const loc = localTables.find((lt) => lt.id === srvTable.id || lt.number === srvTable.number);
            if (loc && srvTable.currentOrderId && loc.currentOrderId !== srvTable.currentOrderId) {
              restroStore.updateTable(loc.id, {
                status: srvTable.status,
                currentOrderId: srvTable.currentOrderId,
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
      } catch (err) {}
    };

    const interval = setInterval(pollServer, 800);
    pollServer();

    return () => {
      isCancelled = true;
      clearInterval(interval);
    };
  }, []);

  if (!isMounted) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#f4f5f9] text-[#64748b] text-sm">
        <div className="flex items-center gap-3">
          <div className="h-6 w-6 rounded-full border-2 border-[#ea580c] border-t-transparent motion-safe:animate-spin" />
          <span>Initializing RestroFlow OS</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#f4f5f9] font-sans antialiased text-[#191f2d]">
      {/* 1. Persistent Left Navigation Sidebar matching screenshot */}
      <Sidebar 
        activeModule={activeModule} 
        onSelectModule={setActiveModule}
        onOpenProfileModal={() => setIsShiftModalOpen(true)}
      />

      {/* 2. Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Show Top Header for non-billing modules or alert banner */}
        {activeModule !== 'billing' && (
          <Header onOpenShiftModal={() => setIsShiftModalOpen(true)} />
        )}

        {/* Global Toast Alert Notification with Click-to-Play Audio & Select Table */}
        {notification && (
          <div
            onClick={() => {
              unlockAudio();
              playOrderBellSound();
            }}
            title="Click notification to test chime sound"
            className="px-6 py-2.5 bg-white border-b border-[#eef1f6] flex items-center justify-between text-xs z-40 shadow-sm animate-in slide-in-from-top-2 cursor-pointer hover:bg-orange-50/50 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  notification.type === 'success'
                    ? 'bg-emerald-500 animate-pulse'
                    : notification.type === 'warn'
                    ? 'bg-amber-500 animate-pulse'
                    : notification.type === 'error'
                    ? 'bg-rose-500'
                    : 'bg-blue-500'
                }`}
              />
              <span className="font-bold text-[#191f2d]">{notification.title}:</span>
              <span className="text-[#64748b]">{notification.message}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-[#ea580c] font-bold flex items-center gap-1">
                <span>🔊 Ring Chime</span>
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  restroStore.clearNotification();
                }}
                className="text-[#94a3b8] hover:text-[#191f2d] font-bold ml-2 text-sm"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Dynamic Module Content View */}
        <main className="flex-1 flex overflow-hidden">
          {activeModule === 'billing' && <BillingModule />}
          {activeModule === 'inventory' && <InventoryModule />}
          {activeModule === 'online-ordering' && <OnlineOrderingModule />}
          {activeModule === 'reporting' && <ReportingModule />}
          {activeModule === 'menu' && <MenuModule />}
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

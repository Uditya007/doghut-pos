'use client';

import React, { useEffect, useState } from 'react';
import { 
  ChefHat, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Flame, 
  Bell, 
  Filter,
  Check,
  RotateCcw
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';
import { Order } from '@/types';
import { playOrderBellSound, unlockAudio } from '@/lib/hardware/sound-effects';

export const KdsModule: React.FC = () => {
  const { orders } = useRestroStore();
  const [stationFilter, setStationFilter] = useState<string>('ALL');

  // Filter orders that are preparing or placed
  const kitchenOrders = orders.filter(
    (o) => o.status === 'KITCHEN_PREPARING' || o.status === 'CONFIRMED' || o.status === 'PLACED'
  );

  const pendingAcceptCount = kitchenOrders.filter(
    (o) => o.status === 'PLACED' || o.status === 'CONFIRMED'
  ).length;

  useEffect(() => {
    if (pendingAcceptCount === 0) return;
    playOrderBellSound();
    const t = setInterval(() => {
      playOrderBellSound();
    }, 2500);
    return () => clearInterval(t);
  }, [pendingAcceptCount]);

  const handleAcceptOrder = (order: Order) => {
    unlockAudio();
    const updated: Order = {
      ...order,
      status: 'KITCHEN_PREPARING',
      items: order.items.map((it) => (it.status === 'PENDING' ? { ...it, status: 'PREPARING' } : it)),
      updatedAt: new Date().toISOString(),
    };
    restroStore.saveOrder(updated);
    restroStore.showNotification('Order Accepted', `Order #${order.orderNumber} accepted by Kitchen`, 'success');
  };

  const handleMarkItemReady = (orderId: string, itemId: string) => {
    restroStore.updateOrderItemStatus(orderId, itemId, 'READY');
  };

  const handleCompleteOrder = (order: Order) => {
    const updated: Order = {
      ...order,
      status: 'READY',
      items: order.items.map((it) => ({ ...it, status: 'READY' })),
      updatedAt: new Date().toISOString(),
    };
    restroStore.saveOrder(updated);
    restroStore.showNotification('Order Ready', `Table ${order.tableNumber || order.orderType} is ready to serve`, 'success');
  };

  return (
    <div className="flex-1 flex flex-col bg-[#f5f0e8] text-[#5c040e] overflow-hidden select-none">
      {/* Top Bar */}
      <div className="min-h-16 py-3 px-4 sm:px-6 border-b border-[#e6d9cc] bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <ChefHat className="w-6 h-6 text-[#5c040e] shrink-0" />
          <div>
            <h2 className="text-base font-extrabold text-[#5c040e]">Kitchen Display System (KDS)</h2>
            <div className="text-[11px] text-[#8f5b60]">Live Production Expediting & Prep Timers</div>
          </div>
        </div>

        {/* Station Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex overflow-x-auto no-scrollbar max-w-full bg-[#f5f0e8] p-1 rounded-xl border border-[#e6d9cc] text-xs">
            {[
              { id: 'ALL', name: 'All Stations' },
              { id: 'MAIN_KITCHEN', name: 'Main Kitchen' },
              { id: 'BEVERAGE', name: 'Bar & Mocktails' },
              { id: 'DESSERT', name: 'Desserts' },
            ].map((st) => (
              <button
                key={st.id}
                onClick={() => setStationFilter(st.id)}
                className={`px-3.5 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                  stationFilter === st.id 
                    ? 'bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc] shadow-sm' 
                    : 'text-[#7b3a41] hover:text-[#5c040e]'
                }`}
              >
                {st.name}
              </button>
            ))}
          </div>

          <div className="text-xs px-3.5 py-1.5 rounded-xl bg-[#f6e8ea] border border-[#dcb7bc] text-[#5c040e] font-bold">
            {kitchenOrders.length} Active Tickets
          </div>

          <a
            href="/kitchen"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs px-3.5 py-1.5 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] font-bold transition-colors"
          >
            Open Kitchen Portal (/kitchen)
          </a>
        </div>
      </div>

      {/* Tickets Responsive Grid / Horizontal Scroll */}
      <div className="flex-1 overflow-y-auto md:overflow-x-auto p-3 sm:p-6 flex flex-col md:flex-row gap-4 items-stretch md:items-start">
        {kitchenOrders.length === 0 ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-[#8f5b60] text-xs p-8 sm:p-12 space-y-3 text-center">
            <CheckCircle2 className="w-12 h-12 text-emerald-500" />
            <div className="text-base font-bold text-[#5c040e]">Kitchen Line Clear</div>
            <div>No pending tickets currently preparing in the kitchen.</div>
          </div>
        ) : (
          kitchenOrders.map((ord) => {
            const elapsedMins = Math.floor((Date.now() - new Date(ord.createdAt).getTime()) / 60000);
            const isDelayed = elapsedMins >= 15;

            // Filter items matching station
            const displayItems = stationFilter === 'ALL'
              ? ord.items
              : ord.items.filter((it) => it.kitchenStation === stationFilter);

            if (displayItems.length === 0) return null;

            return (
              <div
                key={ord.id}
                className={`w-full md:w-80 rounded-[24px] border flex flex-col overflow-hidden shrink-0 shadow-sm transition-colors ${
                  isDelayed
                    ? 'bg-[#fffbfa] border-rose-300'
                    : 'bg-white border-[#e6d9cc]'
                }`}
              >
                {/* Ticket Header */}
                <div className={`p-4 border-b flex items-center justify-between ${
                  isDelayed ? 'bg-rose-50/60 border-rose-200' : 'bg-[#fcfdfe] border-[#efe6da]'
                }`}>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-lg text-[#5c040e]">
                        {ord.tableNumber ? `TABLE ${ord.tableNumber}` : ord.orderType}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#f6e8ea] text-[#5c040e] font-mono font-bold border border-[#dcb7bc]">
                        #{ord.orderNumber.slice(-4)}
                      </span>
                      {ord.isPaid && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold border border-amber-300">
                          PAID
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#8f5b60] mt-0.5">
                      Waiter: {ord.waiterName || 'Staff'}
                    </div>
                  </div>

                  <div className={`flex items-center gap-1 text-xs font-black px-2.5 py-1 rounded-xl ${
                    isDelayed ? 'bg-rose-600 text-white animate-pulse' : 'bg-[#f5f0e8] text-[#5c040e]'
                  }`}>
                    <Clock className="w-3.5 h-3.5" />
                    <span>{elapsedMins}m</span>
                  </div>
                </div>

                {/* Items List */}
                <div className="p-4 flex-1 space-y-2.5 overflow-y-auto max-h-96">
                  {displayItems.map((item) => {
                    const isReady = item.status === 'READY';
                    return (
                      <div
                        key={item.id}
                        onClick={() => handleMarkItemReady(ord.id, item.id)}
                        className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${
                          isReady
                            ? 'bg-emerald-50/60 border-emerald-200 opacity-60 line-through text-[#7b3a41]'
                            : 'bg-[#f5f0e8] border-[#efe6da] hover:border-[#dcb7bc]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-bold text-sm text-[#5c040e]">
                            {item.quantity}x {item.productName}
                          </span>
                          {isReady ? (
                            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <span className="text-[10px] text-[#7b3a41] px-2 py-0.5 rounded-full bg-white border border-[#e6d9cc]">
                              {item.kitchenStation}
                            </span>
                          )}
                        </div>

                        {item.variantName && (
                          <div className="text-[11px] text-[#5c040e] font-medium mt-0.5">
                            [{item.variantName}]
                          </div>
                        )}

                        {(item.selectedModifiers || []).length > 0 && (
                          <div className="text-[11px] text-[#8f5b60] mt-0.5">
                            * {item.selectedModifiers.map((m) => m.name).join(', ')}
                          </div>
                        )}

                        {item.notes && (
                          <div className="text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-200 p-1.5 rounded-lg mt-1">
                            &gt;&gt; {item.notes}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Action Footer */}
                <div className="p-4 border-t border-[#efe6da] bg-white space-y-2">
                  {(ord.status === 'PLACED' || ord.status === 'CONFIRMED') && (
                    <button
                      onClick={() => handleAcceptOrder(ord)}
                      className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#5c040e] font-black text-xs shadow-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer animate-pulse"
                    >
                      <Bell className="w-4 h-4" />
                      <span>Accept Order (Stop Bell)</span>
                    </button>
                  )}
                  <button
                    onClick={() => handleCompleteOrder(ord)}
                    className="w-full py-3 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Mark Entire Order Ready</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

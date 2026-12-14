'use client';

import React, { useState } from 'react';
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

export const KdsModule: React.FC = () => {
  const { orders } = useRestroStore();
  const [stationFilter, setStationFilter] = useState<string>('ALL');

  // Filter orders that are preparing or placed
  const kitchenOrders = orders.filter(
    (o) => o.status === 'KITCHEN_PREPARING' || o.status === 'CONFIRMED' || o.status === 'PLACED'
  );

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
    <div className="flex-1 flex flex-col bg-[#f4f5f9] text-[#191f2d] overflow-hidden select-none">
      {/* Top Bar */}
      <div className="h-16 px-6 border-b border-[#eef1f6] bg-white flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <ChefHat className="w-6 h-6 text-[#ea580c]" />
          <div>
            <h2 className="text-base font-extrabold text-[#191f2d]">Kitchen Display System (KDS)</h2>
            <div className="text-[11px] text-[#8e9bb0]">Live Production Expediting & Prep Timers</div>
          </div>
        </div>

        {/* Station Filters */}
        <div className="flex items-center gap-2">
          <div className="flex bg-[#f4f5f9] p-1 rounded-xl border border-[#eef1f6] text-xs">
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
                    ? 'bg-[#fff4ed] text-[#ea580c] border border-[#fed7aa] shadow-sm' 
                    : 'text-[#64748b] hover:text-[#191f2d]'
                }`}
              >
                {st.name}
              </button>
            ))}
          </div>

          <div className="text-xs px-3.5 py-1.5 rounded-xl bg-[#fff4ed] border border-[#fed7aa] text-[#ea580c] font-bold">
            {kitchenOrders.length} Active Tickets
          </div>
        </div>
      </div>

      {/* Tickets Horizontal / Grid Scroll */}
      <div className="flex-1 overflow-x-auto p-6 flex gap-4 items-start">
        {kitchenOrders.length === 0 ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-[#8e9bb0] text-xs p-12 space-y-3">
            <CheckCircle2 className="w-12 h-12 text-emerald-500" />
            <div className="text-base font-bold text-[#191f2d]">Kitchen Line Clear</div>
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
                className={`w-80 rounded-[24px] border flex flex-col overflow-hidden shrink-0 shadow-sm transition-colors ${
                  isDelayed
                    ? 'bg-[#fffbfa] border-rose-300'
                    : 'bg-white border-[#eef1f6]'
                }`}
              >
                {/* Ticket Header */}
                <div className={`p-4 border-b flex items-center justify-between ${
                  isDelayed ? 'bg-rose-50/60 border-rose-200' : 'bg-[#fcfdfe] border-[#f1f4f8]'
                }`}>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-lg text-[#191f2d]">
                        {ord.tableNumber ? `TABLE ${ord.tableNumber}` : ord.orderType}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#fff4ed] text-[#ea580c] font-mono font-bold border border-[#fed7aa]">
                        #{ord.orderNumber.slice(-4)}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#8e9bb0] mt-0.5">
                      Waiter: {ord.waiterName || 'Staff'}
                    </div>
                  </div>

                  <div className={`flex items-center gap-1 text-xs font-black px-2.5 py-1 rounded-xl ${
                    isDelayed ? 'bg-rose-600 text-white animate-pulse' : 'bg-[#f4f5f9] text-[#ea580c]'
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
                            ? 'bg-emerald-50/60 border-emerald-200 opacity-60 line-through text-[#64748b]'
                            : 'bg-[#f8fafc] border-[#f1f4f8] hover:border-[#fed7aa]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-bold text-sm text-[#191f2d]">
                            {item.quantity}x {item.productName}
                          </span>
                          {isReady ? (
                            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <span className="text-[10px] text-[#475569] px-2 py-0.5 rounded-full bg-white border border-[#e2e8f0]">
                              {item.kitchenStation}
                            </span>
                          )}
                        </div>

                        {item.variantName && (
                          <div className="text-[11px] text-[#ea580c] font-medium mt-0.5">
                            [{item.variantName}]
                          </div>
                        )}

                        {(item.selectedModifiers || []).length > 0 && (
                          <div className="text-[11px] text-[#8e9bb0] mt-0.5">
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
                <div className="p-4 border-t border-[#f1f4f8] bg-white">
                  <button
                    onClick={() => handleCompleteOrder(ord)}
                    className="w-full py-3 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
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

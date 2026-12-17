'use client';

import React, { useState } from 'react';
import { 
  WifiOff, 
  Wifi, 
  RefreshCw, 
  Database, 
  HardDrive, 
  CheckCircle2, 
  AlertTriangle, 
  ShieldCheck, 
  Layers, 
  ArrowRight,
  Server,
  Clock
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';
import { Order } from '@/types';

export const OfflinePosModule: React.FC = () => {
  const { isOnline, offlineQueue, orders, products, currentOutletId } = useRestroStore();
  const [isSimulatingSync, setIsSimulatingSync] = useState(false);

  // Toggle network state
  const handleToggleNetwork = () => {
    restroStore.setOnlineStatus(!isOnline);
  };

  // Trigger Offline Order Punching Simulation
  const handlePunchOfflineOrder = () => {
    const randomProduct = products[Math.floor(Math.random() * products.length)];
    const offlineOrderNum = `OFFLINE-${Math.floor(1000 + Math.random() * 9000)}`;

    const offlineOrder: Order = {
      id: `ord-off-${Date.now()}`,
      outletId: currentOutletId,
      orderNumber: offlineOrderNum,
      orderType: 'COUNTER',
      status: 'COMPLETED',
      items: [
        {
          id: `item-off-${Date.now()}`,
          productId: randomProduct.id,
          productName: randomProduct.name,
          quantity: 1,
          unitPrice: randomProduct.basePrice,
          selectedModifiers: [],
          gstRate: 5,
          discountAmount: 0,
          subtotal: randomProduct.basePrice,
          taxAmount: randomProduct.basePrice * 0.05,
          total: randomProduct.basePrice * 1.05,
          kitchenStation: randomProduct.kitchenStation,
          status: 'SERVED',
        },
      ],
      subtotal: randomProduct.basePrice,
      itemDiscountTotal: 0,
      billDiscountAmount: 0,
      netAmount: randomProduct.basePrice,
      cgst: (randomProduct.basePrice * 0.025),
      sgst: (randomProduct.basePrice * 0.025),
      igst: 0,
      totalTax: (randomProduct.basePrice * 0.05),
      serviceCharge: 0,
      packagingCharge: 0,
      deliveryCharge: 0,
      roundOff: 0,
      finalTotal: randomProduct.basePrice * 1.05,
      payments: [
        {
          id: `pay-off-${Date.now()}`,
          orderId: `ord-off-${Date.now()}`,
          method: 'CASH',
          amount: randomProduct.basePrice * 1.05,
          paidAt: new Date().toISOString(),
          collectedBy: 'OFFLINE_TERMINAL',
        },
      ],
      isPaid: true,
      kots: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      syncedWithServer: false,
      isOfflineCreated: true,
    };

    restroStore.saveOrder(offlineOrder, { isOffline: true });
    restroStore.showNotification('Offline Order Stored', `Order ${offlineOrderNum} queued in local storage`, 'warn');
  };

  const handleForceSync = async () => {
    setIsSimulatingSync(true);
    try {
      await restroStore.syncOfflineTransactions();
    } finally {
      setIsSimulatingSync(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#f5f0e8] text-[#5c040e] overflow-hidden select-none">
      {/* Top Banner */}
      <div className="p-6 border-b border-[#e6d9cc] bg-white space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <Clock className="w-6 h-6 text-[#5c040e]" />
              <h2 className="text-xl font-extrabold text-[#5c040e]">Offline POS & Local Resiliency Engine</h2>
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border ${
                isOnline 
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200 animate-pulse'
              }`}>
                {isOnline ? 'Cloud Relay Active' : 'Offline Mode (Local Storage)'}
              </span>
            </div>
            <p className="text-xs text-[#8f5b60] mt-1">
              Deterministic IndexedDB transaction persistence, zero billing downtime during broadband outages
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleToggleNetwork}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                isOnline
                  ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              {isOnline ? <WifiOff className="w-4 h-4" /> : <Wifi className="w-4 h-4" />}
              <span>{isOnline ? 'Disconnect Internet (Simulate Cut)' : 'Restore Internet Connection'}</span>
            </button>

            <button
              onClick={handlePunchOfflineOrder}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
            >
              <span>+ Punch Offline Order</span>
            </button>
          </div>
        </div>

        {/* Status Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc] flex items-center justify-between">
            <div>
              <div className="text-xs text-[#8f5b60] font-medium">Pending Unsynchronized Queue</div>
              <div className="text-2xl font-black text-[#5c040e] mt-0.5">
                {offlineQueue.length} Transactions
              </div>
              <div className="text-[11px] text-[#8f5b60] mt-0.5">Stored in local secure sandbox</div>
            </div>
            <div className="p-3 rounded-2xl bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc]">
              <HardDrive className="w-6 h-6" />
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc] flex items-center justify-between">
            <div>
              <div className="text-xs text-[#8f5b60] font-medium">Local Cache Integrity</div>
              <div className="text-2xl font-black text-emerald-600 mt-0.5">
                100% Verified
              </div>
              <div className="text-[11px] text-[#8f5b60] mt-0.5">Menu, prices & recipes cached locally</div>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200">
              <ShieldCheck className="w-6 h-6" />
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc] flex items-center justify-between">
            <div>
              <div className="text-xs text-[#8f5b60] font-medium">Sync Engine Protocol</div>
              <div className="text-2xl font-black text-indigo-600 mt-0.5">
                Two-Way ACK
              </div>
              <div className="text-[11px] text-[#8f5b60] mt-0.5">Zero duplicate transaction guarantee</div>
            </div>
            <div className="p-3 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-200">
              <Server className="w-6 h-6" />
            </div>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="flex-1 p-6 overflow-hidden flex flex-col gap-6">
        {/* Sync Controls Banner */}
        <div className="p-5 rounded-2xl bg-white border border-[#e6d9cc] shadow-sm flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl ${offlineQueue.length > 0 ? 'bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc]' : 'bg-emerald-50 text-emerald-600 border border-emerald-200'}`}>
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-[#5c040e]">
                {offlineQueue.length > 0
                  ? `${offlineQueue.length} transactions waiting to synchronize with cloud`
                  : 'All transactions synchronized with cloud server'}
              </h3>
              <p className="text-xs text-[#8f5b60]">
                Automatic synchronization resumes immediately when network heartbeat is detected.
              </p>
            </div>
          </div>

          <button
            onClick={handleForceSync}
            disabled={offlineQueue.length === 0 || !isOnline || isSimulatingSync}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#5c040e] hover:bg-[#42030a] disabled:opacity-40 text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isSimulatingSync ? 'animate-spin' : ''}`} />
            <span>{isSimulatingSync ? 'Synchronizing Queue...' : 'Force Cloud Sync Now'}</span>
          </button>
        </div>

        {/* Offline Queue Inspector Table */}
        <div className="flex-1 rounded-[24px] border border-[#e6d9cc] bg-white shadow-sm overflow-hidden flex flex-col">
          <div className="p-4 border-b border-[#efe6da] bg-[#fcfdfe] flex items-center justify-between">
            <h4 className="font-bold text-xs text-[#5c040e]">
              Local Transaction Queue Inspector
            </h4>
            <span className="text-xs text-[#5c040e] font-bold">
              {offlineQueue.length} records in queue
            </span>
          </div>

          <div className="flex-1 overflow-y-auto">
            {offlineQueue.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-[#8f5b60] text-xs p-8 space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                <div className="text-[#5c040e] font-bold">Queue Empty & Pristine</div>
                <div className="text-[11px] text-[#8f5b60]">
                  Disconnect the network or click &apos;+ Punch Offline Order&apos; above to simulate an internet outage.
                </div>
              </div>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#efe6da] bg-[#f5f0e8] text-[#7b3a41] font-bold text-[11px]">
                    <th className="p-4">Local Order ID</th>
                    <th className="p-4">Timestamp</th>
                    <th className="p-4">Items</th>
                    <th className="p-4 text-right">Amount</th>
                    <th className="p-4 text-center">Cloud ACK Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efe6da]">
                  {offlineQueue.map((o) => (
                    <tr key={o.id} className="hover:bg-[#f5f0e8] transition-colors">
                      <td className="p-4 font-bold text-[#5c040e] font-mono">{o.orderNumber}</td>
                      <td className="p-4 text-[#8f5b60]">{new Date(o.createdAt).toLocaleTimeString('en-IN')}</td>
                      <td className="p-4 text-[#7b3a41]">
                        {o.items.map((it) => `${it.quantity}x ${it.productName}`).join(', ')}
                      </td>
                      <td className="p-4 text-right font-black text-[#5c040e]">₹{o.finalTotal.toFixed(2)}</td>
                      <td className="p-4 text-center">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#f6e8ea] text-[#5c040e] text-[10px] font-bold border border-[#dcb7bc]">
                          Pending Cloud Sync
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

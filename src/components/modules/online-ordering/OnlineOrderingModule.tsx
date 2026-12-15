'use client';

import React, { useState } from 'react';
import { 
  Globe, 
  QrCode, 
  Inbox, 
  Smartphone, 
  Check, 
  X, 
  Clock, 
  ExternalLink, 
  ChefHat, 
  ShoppingBag,
  Bell,
  Sparkles
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';
import { Order } from '@/types';

export const OnlineOrderingModule: React.FC = () => {
  const { orders, products, tables, outlets, currentOutletId } = useRestroStore();
  const [activeTab, setActiveTab] = useState<'INBOX' | 'QR_MANAGER' | 'WEB_PORTAL'>('INBOX');
  const [selectedTableForQR, setSelectedTableForQR] = useState(tables[0] || null);
  const currentOutlet = outlets.find((o) => o.id === currentOutletId) || outlets[0];

  // Incoming online & QR orders
  const onlineOrders = orders.filter(
    (o) => o.orderType === 'ONLINE_AGGREGATOR' || o.orderType === 'DELIVERY' || o.orderType === 'QR_ORDER'
  );

  const pendingAcceptOrders = onlineOrders.filter((o) => o.status === 'PLACED');
  const liveKitchenOrders = onlineOrders.filter((o) => o.status === 'CONFIRMED' || o.status === 'KITCHEN_PREPARING');

  const handleAcceptOrder = (order: Order) => {
    const updated: Order = {
      ...order,
      status: 'CONFIRMED',
      updatedAt: new Date().toISOString(),
    };
    restroStore.saveOrder(updated);
    restroStore.fireKOT(order.id);
  };

  const handleRejectOrder = (order: Order) => {
    const updated: Order = {
      ...order,
      status: 'CANCELLED',
      updatedAt: new Date().toISOString(),
    };
    restroStore.saveOrder(updated);
    restroStore.showNotification('Order Rejected', `Order ${order.orderNumber} rejected`, 'warn');
  };

  // Mock simulate placing a new Swiggy / Online order
  const handleSimulateIncomingOrder = () => {
    const mockOrderNum = `SWIG-${Math.floor(100 + Math.random() * 900)}`;
    const randomProduct = products[Math.floor(Math.random() * products.length)];
    
    const newOrder: Order = {
      id: `ord-sim-${Date.now()}`,
      outletId: currentOutletId,
      orderNumber: mockOrderNum,
      orderType: 'ONLINE_AGGREGATOR',
      status: 'PLACED',
      customerName: 'Ananya Roy',
      customerPhone: '9845998877',
      customerAddress: 'Flat 301, Brigade Residency, 12th Main',
      items: [
        {
          id: `item-${Date.now()}`,
          productId: randomProduct.id,
          productName: randomProduct.name,
          quantity: 2,
          unitPrice: randomProduct.basePrice,
          selectedModifiers: [],
          gstRate: 5,
          discountAmount: 0,
          subtotal: randomProduct.basePrice * 2,
          taxAmount: (randomProduct.basePrice * 2 * 0.05),
          total: (randomProduct.basePrice * 2) * 1.05,
          kitchenStation: randomProduct.kitchenStation,
          status: 'PENDING',
        },
      ],
      subtotal: randomProduct.basePrice * 2,
      itemDiscountTotal: 0,
      billDiscountAmount: 0,
      netAmount: randomProduct.basePrice * 2,
      cgst: (randomProduct.basePrice * 2 * 0.025),
      sgst: (randomProduct.basePrice * 2 * 0.025),
      igst: 0,
      totalTax: (randomProduct.basePrice * 2 * 0.05),
      serviceCharge: 0,
      packagingCharge: 25,
      deliveryCharge: 0,
      roundOff: 0,
      finalTotal: (randomProduct.basePrice * 2 * 1.05) + 25,
      payments: [
        {
          id: `pay-${Date.now()}`,
          orderId: `ord-sim-${Date.now()}`,
          method: 'ONLINE_GATEWAY',
          amount: (randomProduct.basePrice * 2 * 1.05) + 25,
          referenceNo: 'SWIG-PAY-PAID',
          paidAt: new Date().toISOString(),
          collectedBy: 'SWIGGY',
        },
      ],
      isPaid: true,
      kots: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      syncedWithServer: true,
    };

    restroStore.saveOrder(newOrder);
    restroStore.showNotification('Incoming Online Order', `Received ₹${newOrder.finalTotal.toFixed(0)} via Swiggy`, 'success');
  };

  return (
    <div className="flex-1 flex flex-col bg-[#f5f0e8] text-[#5c040e] overflow-hidden select-none">
      {/* Top Header */}
      <div className="p-6 border-b border-[#e6d9cc] bg-white">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <Globe className="w-6 h-6 text-[#5c040e]" />
              <h2 className="text-xl font-extrabold text-[#5c040e]">Online Ordering & Omnichannel Hub</h2>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                Direct Web, QR & Swiggy/Zomato Sync
              </span>
            </div>
            <p className="text-xs text-[#8f5b60] mt-1">
              Centralized order dispatching, table-specific digital QR ordering & branded storefront
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button
              onClick={handleSimulateIncomingOrder}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4 text-white" />
              <span>Simulate Swiggy Order</span>
            </button>

            {/* Sub-tabs */}
            <div className="flex flex-wrap bg-[#f5f0e8] p-1 rounded-xl border border-[#e6d9cc] text-xs gap-1">
              <button
                onClick={() => setActiveTab('INBOX')}
                className={`px-3.5 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                  activeTab === 'INBOX' ? 'bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc] shadow-sm font-bold' : 'text-[#7b3a41] hover:text-[#5c040e]'
                }`}
              >
                Central Inbox ({pendingAcceptOrders.length} New)
              </button>
              <button
                onClick={() => setActiveTab('QR_MANAGER')}
                className={`px-3.5 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                  activeTab === 'QR_MANAGER' ? 'bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc] shadow-sm font-bold' : 'text-[#7b3a41] hover:text-[#5c040e]'
                }`}
              >
                QR Table Ordering
              </button>
              <button
                onClick={() => setActiveTab('WEB_PORTAL')}
                className={`px-3.5 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                  activeTab === 'WEB_PORTAL' ? 'bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc] shadow-sm font-bold' : 'text-[#7b3a41] hover:text-[#5c040e]'
                }`}
              >
                Branded Webstore
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* TAB 1: CENTRAL ORDER INBOX */}
      {activeTab === 'INBOX' && (
        <div className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden p-3 sm:p-6 gap-4 sm:gap-6">
          {/* New Pending Acceptance Column */}
          <div className="w-full lg:w-1/2 flex flex-col bg-white border border-[#e6d9cc] rounded-[24px] shadow-sm overflow-hidden shrink-0 lg:shrink">
            <div className="p-4 border-b border-[#efe6da] bg-[#fcfdfe] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Inbox className="w-5 h-5 text-[#5c040e]" />
                <h3 className="font-extrabold text-sm text-[#5c040e]">Action Required: New Incoming</h3>
              </div>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc] font-bold">
                {pendingAcceptOrders.length} orders
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {pendingAcceptOrders.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-[#8f5b60] text-xs text-center p-6 space-y-2">
                  <Check className="w-8 h-8 text-emerald-500" />
                  <div className="font-semibold text-[#7b3a41]">All incoming orders accepted</div>
                  <div className="text-[11px] text-[#8f5b60]">New web and delivery orders appear here automatically</div>
                </div>
              ) : (
                pendingAcceptOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-4 rounded-2xl bg-white border border-[#dcb7bc] shadow-sm space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm text-[#5c040e]">{ord.orderNumber}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#f6e8ea] text-[#5c040e] font-bold border border-[#dcb7bc]">
                          {ord.orderType}
                        </span>
                      </div>
                      <span className="text-sm font-extrabold text-[#5c040e]">₹{ord.finalTotal.toFixed(2)}</span>
                    </div>

                    <div className="text-xs text-[#7b3a41] space-y-0.5">
                      <div>Guest: <strong>{ord.customerName}</strong> ({ord.customerPhone})</div>
                      {ord.customerAddress && <div className="text-[#8f5b60]">{ord.customerAddress}</div>}
                    </div>

                    {/* Order items */}
                    <div className="p-3 rounded-xl bg-[#f5f0e8] border border-[#efe6da] space-y-1 text-xs">
                      {ord.items.map((it) => (
                        <div key={it.id} className="flex justify-between text-[#5c040e] font-medium">
                          <span>{it.quantity}x {it.productName}</span>
                          <span className="font-semibold">₹{it.subtotal}</span>
                        </div>
                      ))}
                    </div>

                    {/* Accept / Reject Buttons */}
                    <div className="flex gap-2 pt-1">
                      <button
                        onClick={() => handleRejectOrder(ord)}
                        className="flex-1 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Reject
                      </button>
                      <button
                        onClick={() => handleAcceptOrder(ord)}
                        className="flex-2 py-2.5 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <ChefHat className="w-4 h-4" />
                        <span>Accept & Send to KDS</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* In Kitchen / Out For Delivery Column */}
          <div className="w-full lg:w-1/2 flex flex-col bg-white border border-[#e6d9cc] rounded-[24px] shadow-sm overflow-hidden shrink-0 lg:shrink">
            <div className="p-4 border-b border-[#efe6da] bg-[#fcfdfe] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ChefHat className="w-5 h-5 text-[#5c040e]" />
                <h3 className="font-extrabold text-sm text-[#5c040e]">Active in Kitchen / Packing</h3>
              </div>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#efe6da] text-[#7b3a41] font-medium border border-[#e6d9cc]">
                {liveKitchenOrders.length} orders
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {liveKitchenOrders.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-[#8f5b60] text-xs">
                  No active orders preparing.
                </div>
              ) : (
                liveKitchenOrders.map((ord) => (
                  <div key={ord.id} className="p-4 rounded-2xl bg-white border border-[#e6d9cc] shadow-sm space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#5c040e]">{ord.orderNumber}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                          PREPARING
                        </span>
                      </div>
                      <span className="text-xs text-[#8f5b60] font-mono">
                        {new Date(ord.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <div className="text-xs text-[#7b3a41]">
                      {ord.items.map((it) => `${it.quantity}x ${it.productName}`).join(', ')}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#efe6da] text-xs">
                      <span className="text-[#8f5b60] font-medium">Customer: {ord.customerName}</span>
                      <button
                        onClick={() => restroStore.settleOrder(ord.id, ord.payments)}
                        className="px-3.5 py-1.5 rounded-xl bg-[#f5f0e8] hover:bg-[#e9ecf2] text-emerald-700 border border-[#e6d9cc] font-bold text-xs transition-colors cursor-pointer"
                      >
                        Mark Handed Over / Dispatched
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: QR TABLE ORDERING */}
      {activeTab === 'QR_MANAGER' && (
        <div className="flex-1 p-3 sm:p-6 flex flex-col lg:flex-row gap-4 sm:gap-6 overflow-y-auto lg:overflow-hidden">
          {/* Table selector list */}
          <div className="w-full lg:w-72 bg-white border border-[#e6d9cc] rounded-[24px] shadow-sm flex flex-col shrink-0 overflow-hidden max-h-60 lg:max-h-none">
            <div className="p-4 border-b border-[#efe6da] bg-[#fcfdfe] font-bold text-xs text-[#5c040e]">
              Select Table to Generate QR
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {tables.map((tbl) => (
                <button
                  key={tbl.id}
                  onClick={() => setSelectedTableForQR(tbl)}
                  className={`w-full text-left px-3.5 py-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    selectedTableForQR?.id === tbl.id
                      ? 'bg-[#f6e8ea] text-[#5c040e] border-[#5c040e] shadow-sm'
                      : 'bg-[#f5f0e8] text-[#5c040e] border-[#e6d9cc] hover:bg-white'
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <span>{tbl.number}</span>
                    <span className="text-[10px] opacity-80">{tbl.capacity} Seats</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* QR Standee Preview */}
          {selectedTableForQR && (
            <div className="flex-1 bg-white border border-[#e6d9cc] rounded-[24px] shadow-sm p-6 flex flex-col items-center justify-center text-center">
              <div className="bg-[#f5f0e8] text-[#5c040e] p-6 rounded-2xl max-w-sm w-full flex flex-col items-center space-y-4 border border-[#e6d9cc] shadow-sm">
                <div className="text-base font-extrabold tracking-tight uppercase text-[#5c040e]">
                  {currentOutlet.name}
                </div>
                <div className="text-xs text-[#7b3a41] font-medium">
                  Scan to View Digital Menu & Order from Table
                </div>

                <div className="p-4 bg-white rounded-2xl border-2 border-dashed border-[#cbd5e1] shadow-sm">
                  <QrCode className="w-48 h-48 text-[#5c040e]" />
                </div>

                <div className="bg-[#5c040e] text-[#f6e8ea] px-6 py-2 rounded-xl text-lg font-black tracking-widest shadow-sm">
                  TABLE {selectedTableForQR.number}
                </div>

                <div className="text-[11px] text-[#8f5b60] leading-tight">
                  No app download needed. Instant UPI payments & waiter assistance button.
                </div>
              </div>

              <div className="mt-4 flex gap-3">
                <button
                  onClick={() => window.print()}
                  className="px-6 py-3 rounded-2xl bg-[#5c040e] hover:bg-[#42030a] text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
                >
                  Print Acrylic Table Tent Card
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BRANDED WEBSTORE PREVIEW */}
      {activeTab === 'WEB_PORTAL' && (
        <div className="flex-1 p-6 overflow-y-auto">
          <div className="max-w-4xl mx-auto bg-white border border-[#e6d9cc] rounded-[28px] overflow-hidden shadow-sm">
            {/* Storefront Hero */}
            <div className="h-36 bg-[#5c040e] text-white p-6 flex flex-col justify-end">
              <h1 className="text-xl font-bold text-white">{currentOutlet.name}</h1>
              <p className="text-xs text-[#8f5b60] mt-1">Direct Ordering Platform (0% Aggregator Commission) • {currentOutlet.address} • FSSAI: {currentOutlet.fssaiLicense}</p>
            </div>

            {/* Catalog Grid Preview */}
            <div className="p-6 space-y-6">
              <div className="flex items-center justify-between border-b border-[#efe6da] pb-3">
                <h3 className="font-bold text-base text-[#5c040e]">Featured Menu Items Available for Online Delivery</h3>
                <span className="text-xs text-[#5c040e] font-semibold">Average delivery time: 30-40 mins</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {products.slice(0, 6).map((prod) => (
                  <div
                    key={prod.id}
                    className="p-4 rounded-2xl bg-white border border-[#e6d9cc] shadow-sm flex justify-between gap-3 items-center hover:border-[#dcb7bc] transition-colors"
                  >
                    <div>
                      <div className="font-bold text-sm text-[#5c040e]">{prod.name}</div>
                      <p className="text-[11px] text-[#8f5b60] line-clamp-1">{prod.description}</p>
                      <div className="text-sm font-extrabold text-[#5c040e] mt-1">₹{prod.basePrice}</div>
                    </div>
                    <button
                      onClick={handleSimulateIncomingOrder}
                      className="px-4 py-2 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-white text-xs font-bold shrink-0 shadow-sm transition-colors cursor-pointer"
                    >
                      Order Now
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

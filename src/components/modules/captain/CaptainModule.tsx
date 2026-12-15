'use client';

import React, { useState } from 'react';
import { 
  Smartphone, 
  ChefHat, 
  Check, 
  Plus, 
  Send, 
  Printer, 
  ArrowLeft, 
  Search,
  ShoppingBag,
  Scan
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';
import { Table, Product, OrderItem, Order } from '@/types';
import { calculateOrderFinancials } from '@/lib/financial-engine';
import { TableScannerModal } from '@/components/common/TableScannerModal';

export const CaptainModule: React.FC = () => {
  const { tables, products, categories, currentUser, currentOutletId, outlets, orders } = useRestroStore();
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);
  const [cartItems, setCartItems] = useState<OrderItem[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  const currentOutlet = outlets.find((o) => o.id === currentOutletId) || outlets[0];

  const filteredProds = products.filter((p) => {
    const matchCat = selectedCat === 'all' || p.categoryId === selectedCat;
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const handleAddItem = (p: Product) => {
    const newItem: OrderItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      productId: p.id,
      productName: p.name,
      quantity: 1,
      unitPrice: p.basePrice,
      selectedModifiers: [],
      gstRate: p.gstRate,
      discountAmount: 0,
      subtotal: p.basePrice,
      taxAmount: p.basePrice * 0.05,
      total: p.basePrice * 1.05,
      kitchenStation: p.kitchenStation,
      status: 'PENDING',
    };
    setCartItems((prev) => [...prev, newItem]);
  };

  const handleFireCaptainOrder = () => {
    if (!selectedTable || cartItems.length === 0) return;

    const financials = calculateOrderFinancials({
      items: cartItems,
      outlet: currentOutlet,
      orderType: 'DINE_IN',
    });

    const newOrder: Order = {
      id: `ord-cpt-${Date.now()}`,
      outletId: currentOutletId,
      orderNumber: `CPT-${Date.now().toString().slice(-4)}`,
      orderType: 'DINE_IN',
      status: 'KITCHEN_PREPARING',
      tableId: selectedTable.id,
      tableNumber: selectedTable.number,
      waiterId: currentUser.id,
      waiterName: currentUser.name,
      items: cartItems,
      subtotal: financials.subtotal,
      itemDiscountTotal: 0,
      billDiscountAmount: 0,
      netAmount: financials.taxableAmount,
      cgst: financials.cgst,
      sgst: financials.sgst,
      igst: 0,
      totalTax: financials.totalTax,
      serviceCharge: financials.serviceCharge,
      packagingCharge: 0,
      deliveryCharge: 0,
      roundOff: financials.roundOff,
      finalTotal: financials.finalTotal,
      payments: [],
      isPaid: false,
      kots: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      syncedWithServer: true,
    };

    const saved = restroStore.saveOrder(newOrder);
    restroStore.fireKOT(saved.id);
    setCartItems([]);
    setSelectedTable(null);
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center bg-[#f5f0e8] p-2 sm:p-4 select-none">
      {/* Mobile Device Frame Simulation */}
      <div className="w-full max-w-sm h-[calc(100dvh-10rem)] sm:h-[780px] bg-white border-4 sm:border-8 border-[#5c040e] rounded-[28px] sm:rounded-[44px] shadow-2xl flex flex-col overflow-hidden relative">
        {/* Mobile Top Bar */}
        <div className="h-10 bg-[#5c040e] px-6 flex items-center justify-between text-[11px] text-[#8f5b60] font-bold shrink-0">
          <span className="text-white">14:52</span>
          <div className="w-20 h-4 bg-[#5c040e] rounded-full mx-auto" />
          <span className="text-emerald-400">5G • 98%</span>
        </div>

        {/* App Bar */}
        <div className="p-3 bg-white border-b border-[#e6d9cc] flex items-center justify-between">
          <div className="flex items-center gap-2">
            {selectedTable && (
              <button onClick={() => setSelectedTable(null)} className="p-1 rounded-lg text-[#7b3a41] hover:bg-[#efe6da]">
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <div className="text-xs font-bold text-[#5c040e]">Captain App (Waiter Handheld)</div>
              <div className="text-[10px] text-[#5c040e] font-medium">Staff: {currentUser.name}</div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {!selectedTable && (
              <button
                type="button"
                onClick={() => setIsScannerOpen(true)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f6e8ea] hover:bg-[#ffe7d6] text-[#5c040e] border border-[#dcb7bc] text-[10px] font-bold shadow-xs cursor-pointer"
              >
                <Scan className="w-3 h-3" />
                <span>Scan Table</span>
              </button>
            )}
            {selectedTable && (
              <span className="px-2 py-0.5 rounded-full bg-[#f6e8ea] text-[#5c040e] font-bold text-xs border border-[#dcb7bc]">
                {selectedTable.number}
              </span>
            )}
          </div>
        </div>

        {/* Content View */}
        {!selectedTable ? (
          /* Table Selection View */
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#f5f0e8]">
            <div className="text-xs font-bold text-[#7b3a41]">
              Select Table to Take Order
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {tables.map((tbl) => (
                <button
                  key={tbl.id}
                  onClick={() => setSelectedTable(tbl)}
                  className={`p-3.5 rounded-2xl border text-left flex flex-col justify-between transition-colors shadow-sm ${
                    tbl.status === 'AVAILABLE'
                      ? 'bg-white border-[#e6d9cc] text-[#5c040e] hover:border-[#5c040e]'
                      : 'bg-[#f6e8ea] border-[#dcb7bc] text-[#5c040e]'
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-base">{tbl.number}</span>
                    <span className={`w-2.5 h-2.5 rounded-full ${tbl.status === 'AVAILABLE' ? 'bg-emerald-500' : 'bg-[#5c040e]'}`} />
                  </div>
                  <div className="text-[10px] text-[#7b3a41] mt-2 font-medium">
                    {tbl.capacity} Seats • {tbl.status}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* Punching Menu on Table */
          <div className="flex-1 flex flex-col overflow-hidden bg-[#f5f0e8]">
            {/* Quick Category filter */}
            <div className="p-2 border-b border-[#e6d9cc] bg-white flex gap-1.5 overflow-x-auto no-scrollbar text-[11px]">
              <button
                onClick={() => setSelectedCat('all')}
                className={`px-3 py-1 rounded-full font-bold whitespace-nowrap transition-colors ${
                  selectedCat === 'all' ? 'bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc]' : 'bg-[#efe6da] text-[#7b3a41]'
                }`}
              >
                All
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedCat(c.id)}
                  className={`px-3 py-1 rounded-full font-bold whitespace-nowrap transition-colors ${
                    selectedCat === c.id ? 'bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc]' : 'bg-[#efe6da] text-[#7b3a41]'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>

            {/* Product items */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {filteredProds.map((prod) => (
                <div
                  key={prod.id}
                  onClick={() => handleAddItem(prod)}
                  className="p-2.5 rounded-2xl bg-white border border-[#e6d9cc] flex items-center justify-between cursor-pointer active:scale-95 transition-transform shadow-sm hover:border-[#5c040e]"
                >
                  <div>
                    <div className="font-bold text-xs text-[#5c040e]">{prod.name}</div>
                    <div className="text-[11px] font-bold text-[#5c040e]">₹{prod.basePrice}</div>
                  </div>
                  <button className="w-7 h-7 rounded-full bg-[#5c040e] text-white flex items-center justify-center font-bold text-sm shadow">
                    +
                  </button>
                </div>
              ))}
            </div>

            {/* Cart footer */}
            <div className="p-3 border-t border-[#e6d9cc] bg-white space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-[#7b3a41]">{cartItems.length} items added</span>
                <span className="font-bold text-[#5c040e]">
                  Total: ₹{cartItems.reduce((acc, it) => acc + it.subtotal, 0)}
                </span>
              </div>

              <button
                onClick={handleFireCaptainOrder}
                disabled={cartItems.length === 0}
                className="w-full py-3 rounded-2xl bg-[#5c040e] hover:bg-[#d94e08] disabled:opacity-40 text-white font-bold text-xs shadow-md flex items-center justify-center gap-1.5 transition-colors"
              >
                <ChefHat className="w-4 h-4" />
                <span>Send KOT to Kitchen</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <TableScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onSelectTable={(tbl) => {
          setSelectedTable(tbl);
        }}
      />
    </div>
  );
};

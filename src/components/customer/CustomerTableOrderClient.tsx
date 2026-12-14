'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { 
  ShoppingBag, 
  Plus, 
  Minus, 
  UtensilsCrossed, 
  CheckCircle2, 
  Clock, 
  Bell, 
  ChevronRight, 
  X, 
  Sparkles, 
  ArrowLeft,
  ChefHat,
  Search,
  ShieldCheck,
  QrCode,
  Check
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';
import { Product, OrderItem, Order, Table } from '@/types';
import { calculateOrderFinancials } from '@/lib/financial-engine';

interface CustomerTableOrderClientProps {
  tableId: string;
}

export default function CustomerTableOrderClient({ tableId }: CustomerTableOrderClientProps) {
  const [isMounted, setIsMounted] = useState(false);
  const tableParam = decodeURIComponent(tableId).toUpperCase();

  const { tables, products, categories, outlets, currentOutletId, orders } = useRestroStore();
  const currentOutlet = outlets.find((o) => o.id === currentOutletId) || outlets[0];

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Resolve Table (handles "T-1", "T1", "1", "TBL-01")
  const normalizedParam = tableParam.replace(/-/g, '');
  const currentTable: Table = useMemo(() => {
    return (
      tables.find(
        (t) =>
          t.number.replace(/-/g, '').toUpperCase() === normalizedParam ||
          t.number.replace(/-/g, '').toUpperCase() === `T${normalizedParam}` ||
          t.id.toUpperCase() === tableParam
      ) ||
      tables[0] || {
        id: 'tbl-01',
        outletId: currentOutletId,
        floorId: 'flr-01',
        number: 'T1',
        capacity: 4,
        status: 'AVAILABLE',
        shape: 'SQUARE',
        positionX: 20,
        positionY: 20,
      }
    );
  }, [tables, tableParam, normalizedParam, currentOutletId]);

  const displayTableNumber = currentTable.number.replace(/^T(\d+)$/i, 'T-$1');

  // Cart & UI State
  const [selectedCategory, setSelectedCategory] = useState<string>('cat-pizza');
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(null);
  const [selectedModifiers, setSelectedModifiers] = useState<Array<{ groupId: string; optionId: string; name: string; price: number }>>([]);
  const [itemNote, setItemNote] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [callWaiterSent, setCallWaiterSent] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredProducts = products.filter((p) => {
    const matchCat = selectedCategory === 'all' || p.categoryId === selectedCategory;
    const matchSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchSearch && p.isAvailable;
  });

  const cartTotalCount = cart.reduce((sum, it) => sum + it.quantity, 0);
  const cartSubtotal = cart.reduce((sum, it) => sum + it.subtotal, 0);

  const handleOpenCustomize = (product: Product, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setCustomizingProduct(product);
    setSelectedModifiers([]);
    setItemNote('');
  };

  const handleAddToCartFromCustomize = (product: Product) => {
    const modifierTotal = selectedModifiers.reduce((sum, m) => sum + m.price, 0);
    const unitPrice = product.basePrice + modifierTotal;

    const newItem: OrderItem = {
      id: `qr-item-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      productId: product.id,
      productName: product.name,
      quantity: 1,
      unitPrice: unitPrice,
      selectedModifiers: selectedModifiers.map((m) => ({
        groupId: m.groupId,
        optionId: m.optionId,
        name: m.name,
        price: m.price,
      })),
      notes: itemNote || undefined,
      gstRate: product.gstRate || 10,
      discountAmount: 0,
      subtotal: unitPrice,
      taxAmount: unitPrice * ((product.gstRate || 10) / 100),
      total: unitPrice * (1 + (product.gstRate || 10) / 100),
      kitchenStation: product.kitchenStation,
      status: 'PENDING',
    };

    setCart((prev) => [...prev, newItem]);
    setCustomizingProduct(null);
  };

  const handleDirectAdd = (product: Product, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();

    // Check if this item is already in cart without modifiers
    const existingIndex = cart.findIndex(
      (it) => it.productId === product.id && it.selectedModifiers.length === 0
    );

    if (existingIndex > -1) {
      setCart((prev) =>
        prev.map((it, idx) =>
          idx === existingIndex
            ? {
                ...it,
                quantity: it.quantity + 1,
                subtotal: it.unitPrice * (it.quantity + 1),
                total: it.unitPrice * (it.quantity + 1) * 1.1,
              }
            : it
        )
      );
      return;
    }

    const newItem: OrderItem = {
      id: `qr-item-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      productId: product.id,
      productName: product.name,
      quantity: 1,
      unitPrice: product.basePrice,
      selectedModifiers: [],
      gstRate: product.gstRate || 10,
      discountAmount: 0,
      subtotal: product.basePrice,
      taxAmount: product.basePrice * ((product.gstRate || 10) / 100),
      total: product.basePrice * (1 + (product.gstRate || 10) / 100),
      kitchenStation: product.kitchenStation,
      status: 'PENDING',
    };

    setCart((prev) => [...prev, newItem]);
  };

  const handleUpdateQty = (productId: string, delta: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();

    setCart((prev) => {
      // Find the last item matching this product
      const targetIdx = prev.map((it) => it.productId).lastIndexOf(productId);
      if (targetIdx === -1) return prev;

      const target = prev[targetIdx];
      const newQty = target.quantity + delta;

      if (newQty <= 0) {
        return prev.filter((_, idx) => idx !== targetIdx);
      }

      return prev.map((it, idx) =>
        idx === targetIdx
          ? {
              ...it,
              quantity: newQty,
              subtotal: it.unitPrice * newQty,
              total: it.unitPrice * newQty * 1.1,
            }
          : it
      );
    });
  };

  const handleCallWaiter = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    setCallWaiterSent(true);

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(100);
      } catch (err) {}
    }

    // Transmit to server API so POS laptop receives it immediately
    fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'CALL_WAITER', tableNumber: currentTable.number }),
    }).catch((err) => console.error('Waiter call transmission error:', err));
  };

  const handlePlaceOrder = () => {
    if (cart.length === 0) return;

    const financials = calculateOrderFinancials({
      items: cart,
      outlet: currentOutlet,
      orderType: 'DINE_IN',
    });

    const newOrderNumber = `QR-${Date.now().toString().slice(-4)}`;

    const newOrder: Order = {
      id: `ord-qr-${Date.now()}`,
      outletId: currentOutletId,
      orderNumber: newOrderNumber,
      orderType: 'QR_ORDER',
      status: 'PLACED',
      tableId: currentTable.id,
      tableNumber: currentTable.number,
      customerName: customerName || `Table ${currentTable.number} Guest`,
      customerPhone: customerPhone || undefined,
      items: cart,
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

    // Save into local reactive store
    const saved = restroStore.saveOrder(newOrder);
    restroStore.fireKOT(saved.id);

    // Transmit directly to server API so POS laptop picks it up immediately
    fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'PLACE_ORDER', order: newOrder }),
    }).catch((err) => console.error('Order transmission to server error:', err));

    setPlacedOrder(saved);
    setCart([]);
    setIsCartOpen(false);
  };

  if (!isMounted) {
    return (
      <div className="min-h-screen bg-[#f5f0e8] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-10 h-10 rounded-full border-3 border-[#5c040e] border-t-transparent animate-spin mb-3" />
        <div className="text-sm font-extrabold text-[#5c040e]">Connecting to Table {displayTableNumber}...</div>
        <div className="text-xs text-[#5c040e]/70 mt-1">{currentOutlet.name}</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f0e8] text-[#5c040e] flex flex-col font-sans pb-28">
      {/* Top Customer App Bar — दोghut Brand Maroon */}
      <header className="sticky top-0 z-30 bg-[#5c040e] border-b border-[#f5f0e8]/15 px-4 py-3 shadow-md">
        <div className="max-w-md mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/doghut-logo-transparent.png"
              alt="दोghut"
              className="h-9 w-auto object-contain shrink-0 drop-shadow"
            />
            <div className="min-w-0">
              <h1 className="text-xs sm:text-sm font-bold text-[#f5f0e8] leading-tight truncate max-w-[165px]">
                {currentOutlet.name}
              </h1>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="px-2 py-0.5 rounded-full bg-[#f5f0e8] text-[#5c040e] font-black text-[10px] tracking-wide">
                  TABLE {displayTableNumber}
                </span>
                <span className="text-[10px] text-[#f5f0e8]/75">• Dine-In Menu</span>
              </div>
            </div>
          </div>

          {/* Waiter Button */}
          <button
            type="button"
            onClick={handleCallWaiter}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all shadow-xs touch-manipulation cursor-pointer active:scale-95 shrink-0 ${
              callWaiterSent
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                : 'bg-[#f5f0e8]/15 hover:bg-[#f5f0e8]/25 text-[#f5f0e8] border border-[#f5f0e8]/25'
            }`}
          >
            <Bell className={`w-3.5 h-3.5 ${callWaiterSent ? 'text-emerald-300' : 'text-amber-300'}`} />
            <span>{callWaiterSent ? 'Called' : 'Call Waiter'}</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-md mx-auto w-full px-4 pt-3 flex-1 space-y-3">
        {/* Waiter Notification Feedback Banner */}
        {callWaiterSent && (
          <div className="p-3 rounded-2xl bg-[#fdfbf7] border border-[#5c040e]/25 text-[#5c040e] flex items-center justify-between text-xs font-semibold shadow-xs animate-in slide-in-from-top-2 duration-200">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#5c040e] shrink-0" />
              <span>Waiter notified for Table {displayTableNumber}! Staff is on the way.</span>
            </div>
            <button 
              type="button" 
              onClick={() => setCallWaiterSent(false)} 
              className="text-[#5c040e]/70 hover:text-[#5c040e] p-1 touch-manipulation cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Placed Order Banner if recently placed */}
        {placedOrder && (
          <div className="p-4 rounded-2xl bg-[#5c040e] border border-[#f5f0e8]/20 text-[#f5f0e8] space-y-2 shadow-md animate-in slide-in-from-top-4 duration-300">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
                <span className="font-bold text-sm">Order #{placedOrder.orderNumber} Sent to POS!</span>
              </div>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#f5f0e8] font-bold text-[#5c040e]">
                In Kitchen
              </span>
            </div>
            <p className="text-xs text-[#f5f0e8]/80">
              Your order was received on Table {displayTableNumber}&apos;s billing terminal and sent to the kitchen.
            </p>
            <div className="flex items-center justify-between text-xs font-semibold pt-1 border-t border-[#f5f0e8]/15">
              <span>{placedOrder.items.length} items ordered</span>
              <span className="text-amber-300 font-bold">₹{placedOrder.finalTotal.toFixed(2)}</span>
            </div>
          </div>
        )}

        {/* Search Bar */}
        <div className="relative">
          <input
            type="text"
            placeholder="Search chai, buns, dosa, coffee..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-[#fdfbf7] border border-[#5c040e]/15 text-xs text-[#5c040e] placeholder-[#5c040e]/45 outline-none focus:border-[#5c040e] shadow-xs"
          />
          <Search className="w-4 h-4 text-[#5c040e]/50 absolute left-3.5 top-3 pointer-events-none" />
        </div>

        {/* Category Pills Strip */}
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedCategory(c.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all shadow-xs touch-manipulation cursor-pointer active:scale-95 ${
                selectedCategory === c.id
                  ? 'bg-[#5c040e] text-[#f5f0e8] shadow-xs'
                  : 'bg-[#fdfbf7] text-[#5c040e]/75 border border-[#5c040e]/15 hover:text-[#5c040e]'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        {/* Section Heading */}
        <div className="flex items-center justify-between text-xs px-1">
          <span className="font-bold text-[#5c040e]">
            Choose {categories.find((c) => c.id === selectedCategory)?.name || 'Menu'}
          </span>
          <span className="text-[#5c040e]/60">{filteredProducts.length} items available</span>
        </div>

        {/* Product List Cards */}
        <div className="space-y-3">
          {filteredProducts.map((prod) => {
            const inCartCount = cart
              .filter((it) => it.productId === prod.id)
              .reduce((sum, it) => sum + it.quantity, 0);

            const hasModifiers = prod.modifierGroups && prod.modifierGroups.length > 0;

            return (
              <div
                key={prod.id}
                onClick={() => handleOpenCustomize(prod)}
                className="p-3.5 rounded-[22px] bg-[#fdfbf7] border border-[#5c040e]/15 shadow-xs flex items-center justify-between gap-3 hover:border-[#5c040e]/40 transition-colors cursor-pointer"
              >
                {/* Circular Dish Image */}
                <div className="w-20 h-20 rounded-full overflow-hidden bg-[#f5f0e8] shrink-0 border border-[#5c040e]/10 shadow-xs">
                  <img
                    src={prod.imageUrl || 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=400'}
                    alt={prod.name}
                    className="w-full h-full object-cover"
                  />
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-xs sm:text-sm text-[#5c040e] truncate">{prod.name}</h3>
                  <p className="text-[11px] text-[#5c040e]/65 line-clamp-1 mt-0.5 leading-tight">
                    {prod.description}
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-sm font-extrabold text-[#5c040e]">
                      ₹{prod.basePrice.toFixed(0)}
                    </span>
                    {hasModifiers && (
                      <span className="text-[10px] text-[#5c040e] font-semibold bg-[#f5f0e8] px-2 py-0.5 rounded-full border border-[#5c040e]/20">
                        Customize
                      </span>
                    )}
                  </div>
                </div>

                {/* Add / Quantity Buttons */}
                <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                  {inCartCount === 0 ? (
                    <button
                      type="button"
                      onClick={(e) => handleDirectAdd(prod, e)}
                      className="px-3.5 py-1.5 rounded-full bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] text-xs font-bold transition-all shadow-xs flex items-center gap-1 touch-manipulation cursor-pointer active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 bg-[#f5f0e8] px-2 py-1 rounded-full border border-[#5c040e]/25 shadow-xs">
                      <button
                        type="button"
                        onClick={(e) => handleUpdateQty(prod.id, -1, e)}
                        className="w-6 h-6 rounded-full bg-white text-[#5c040e] flex items-center justify-center font-bold text-xs shadow-xs touch-manipulation cursor-pointer active:scale-90"
                      >
                        -
                      </button>
                      <span className="text-xs font-extrabold text-[#5c040e] min-w-3 text-center">{inCartCount}</span>
                      <button
                        type="button"
                        onClick={(e) => handleDirectAdd(prod, e)}
                        className="w-6 h-6 rounded-full bg-[#5c040e] text-[#f5f0e8] flex items-center justify-center font-bold text-xs shadow-xs touch-manipulation cursor-pointer active:scale-90"
                      >
                        +
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Floating Sticky Bottom Cart Pill (when cart has items) */}
      {cart.length > 0 && (
        <div className="fixed bottom-4 inset-x-4 max-w-md mx-auto z-40 animate-in slide-in-from-bottom-4 duration-200">
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="w-full py-3.5 px-5 rounded-full bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] flex items-center justify-between shadow-xl font-bold text-xs transition-transform active:scale-98 touch-manipulation cursor-pointer border border-[#f5f0e8]/20"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-6 h-6 rounded-full bg-[#f5f0e8]/20 flex items-center justify-center text-xs">
                {cartTotalCount}
              </div>
              <span>Table {displayTableNumber} Order ({cartTotalCount} items)</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold">
                ₹{cartSubtotal.toFixed(0)}
              </span>
              <ChevronRight className="w-4 h-4" />
            </div>
          </button>
        </div>
      )}

      {/* Cart Review Slide-over Modal */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in">
          <div className="bg-[#fdfbf7] border border-[#5c040e]/20 rounded-t-[32px] sm:rounded-[32px] w-full max-w-md max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            {/* Cart Header */}
            <div className="p-4 bg-[#5c040e] text-[#f5f0e8] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold">Your Order Summary</h2>
                <div className="text-[11px] text-amber-300 font-semibold mt-0.5">
                  Dine-In • Table {displayTableNumber}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="p-1.5 rounded-full bg-[#f5f0e8]/15 text-[#f5f0e8] hover:bg-[#f5f0e8]/25 touch-manipulation cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Cart Item List */}
            <div className="p-4 overflow-y-auto space-y-3 flex-1">
              {cart.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-2xl bg-[#f5f0e8]/70 border border-[#5c040e]/15 flex items-center justify-between gap-3"
                >
                  <div className="flex-1">
                    <div className="text-xs font-bold text-[#5c040e]">{item.productName}</div>
                    <div className="text-[11px] text-[#5c040e]/65">
                      ₹{item.unitPrice.toFixed(0)} each
                    </div>
                    {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                      <div className="text-[10px] text-[#5c040e] mt-0.5">
                        {item.selectedModifiers.map((m) => m.name).join(', ')}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => handleUpdateQty(item.productId, -1, e)}
                      className="w-6 h-6 rounded-full bg-white border border-[#5c040e]/25 text-[#5c040e] flex items-center justify-center font-bold text-xs touch-manipulation cursor-pointer active:scale-90"
                    >
                      -
                    </button>
                    <span className="text-xs font-bold w-4 text-center text-[#5c040e]">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        const prod = products.find((p) => p.id === item.productId);
                        if (prod) handleDirectAdd(prod, e);
                      }}
                      className="w-6 h-6 rounded-full bg-[#5c040e] text-[#f5f0e8] flex items-center justify-center font-bold text-xs touch-manipulation cursor-pointer active:scale-90"
                    >
                      +
                    </button>
                  </div>

                  <div className="text-xs font-extrabold text-[#5c040e] w-14 text-right">
                    ₹{item.subtotal.toFixed(0)}
                  </div>
                </div>
              ))}

              {/* Guest Details (Optional) */}
              <div className="space-y-2 pt-2">
                <input
                  type="text"
                  placeholder="Your Name (Optional)"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#5c040e]/20 text-xs text-[#5c040e] placeholder-[#5c040e]/45 outline-none focus:border-[#5c040e]"
                />
                <input
                  type="tel"
                  placeholder="Mobile for Bill / SMS (Optional)"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#5c040e]/20 text-xs text-[#5c040e] placeholder-[#5c040e]/45 outline-none focus:border-[#5c040e]"
                />
              </div>

              {/* Totals Breakdown */}
              <div className="p-3.5 rounded-2xl bg-[#f5f0e8] border border-[#5c040e]/15 space-y-1.5 text-xs">
                <div className="flex justify-between text-[#5c040e]/75">
                  <span>Subtotal</span>
                  <span>₹{cartSubtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[#5c040e]/75">
                  <span>GST (5%)</span>
                  <span>₹{(cartSubtotal * 0.05).toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-extrabold text-sm text-[#5c040e] pt-1.5 border-t border-[#5c040e]/15">
                  <span>Total Payable</span>
                  <span>₹{Math.round(cartSubtotal * 1.05)}</span>
                </div>
              </div>
            </div>

            {/* Place Order Button */}
            <div className="p-4 border-t border-[#5c040e]/10 bg-[#fdfbf7]">
              <button
                type="button"
                onClick={handlePlaceOrder}
                className="w-full py-3.5 rounded-2xl bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] font-bold text-xs shadow-md flex items-center justify-center gap-2 transition-transform active:scale-98 touch-manipulation cursor-pointer"
              >
                <ChefHat className="w-4 h-4" />
                <span>Send Order to Kitchen & POS</span>
              </button>
              <div className="text-[10px] text-center text-[#5c040e]/60 mt-2">
                Pay at counter or with waiter after your meal
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Item Customizer Modal (Crust, Extras, Notes) */}
      {customizingProduct && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in">
          <div className="bg-[#fdfbf7] border border-[#5c040e]/20 rounded-t-[32px] sm:rounded-[32px] w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-extrabold text-sm text-[#5c040e]">{customizingProduct.name}</h3>
                <div className="text-xs font-bold text-[#5c040e]/80 mt-0.5">
                  ₹{customizingProduct.basePrice.toFixed(0)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustomizingProduct(null)}
                className="p-1 rounded-full text-[#5c040e]/60 hover:text-[#5c040e] touch-manipulation cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modifier Groups */}
            {customizingProduct.modifierGroups?.map((group) => (
              <div key={group.id} className="space-y-1.5">
                <div className="text-xs font-bold text-[#5c040e]/75">Select {group.name}</div>
                <div className="grid grid-cols-2 gap-2">
                  {group.options.map((opt) => {
                    const isSelected = selectedModifiers.some((m) => m.optionId === opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          if (isSelected) {
                            setSelectedModifiers((prev) => prev.filter((m) => m.optionId !== opt.id));
                          } else {
                            setSelectedModifiers((prev) => [
                              ...prev.filter((m) => m.groupId !== group.id),
                              { groupId: group.id, optionId: opt.id, name: opt.name, price: opt.price },
                            ]);
                          }
                        }}
                        className={`p-2.5 rounded-xl border text-left text-xs font-bold transition-all touch-manipulation cursor-pointer ${
                          isSelected
                            ? 'bg-[#5c040e] text-[#f5f0e8] border-[#5c040e]'
                            : 'bg-[#f5f0e8]/70 text-[#5c040e] border-[#5c040e]/20'
                        }`}
                      >
                        <div>{opt.name}</div>
                        <div className={`text-[10px] mt-0.5 ${isSelected ? 'text-amber-300' : 'text-[#5c040e]/70'}`}>
                          +₹{opt.price.toFixed(0)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div>
              <label className="text-[11px] font-bold text-[#5c040e]/75 block mb-1">
                Kitchen Instructions
              </label>
              <input
                type="text"
                placeholder="e.g. Less sugar, extra crispy"
                value={itemNote}
                onChange={(e) => setItemNote(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#5c040e]/20 text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
              />
            </div>

            <button
              type="button"
              onClick={() => handleAddToCartFromCustomize(customizingProduct)}
              className="w-full py-3 rounded-2xl bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] font-bold text-xs shadow-md transition-colors touch-manipulation cursor-pointer active:scale-98"
            >
              Add to Order
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

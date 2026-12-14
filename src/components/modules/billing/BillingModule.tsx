'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { 
  Search, 
  Plus, 
  Minus, 
  Edit3, 
  Printer, 
  ChefHat, 
  ArrowRightLeft, 
  Check, 
  Layers,
  Scan,
  QrCode,
  Bell,
  Trash2
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';
import { calculateOrderFinancials } from '@/lib/financial-engine';
import { Order, OrderItem, Product, ProductVariant, Table, OrderType } from '@/types';
import { PaymentModal } from '@/components/common/PaymentModal';
import { PrintPreviewModal } from '@/components/common/PrintPreviewModal';
import { TableScannerModal } from '@/components/common/TableScannerModal';
import { TableQRStandeeModal } from '@/components/common/TableQRStandeeModal';
import { playOrderBellSound, unlockAudio } from '@/lib/hardware/sound-effects';

export const BillingModule: React.FC = () => {
  const { 
    floors, 
    tables, 
    categories, 
    products, 
    orders, 
    customers, 
    outlets, 
    currentOutletId, 
    currentUser 
  } = useRestroStore();

  const currentOutlet = outlets.find((o) => o.id === currentOutletId) || outlets[0];

  // Active state: derive selectedTable reactively so it never desyncs with store updates
  const [selectedTableNumber, setSelectedTableNumber] = useState<string>('T1');
  const selectedTable = useMemo(() => {
    return (
      tables.find(
        (t) =>
          t.number.toUpperCase() === selectedTableNumber.toUpperCase() ||
          t.id === selectedTableNumber ||
          t.number.replace(/\D/g, '') === selectedTableNumber.replace(/\D/g, '')
      ) ||
      tables[0] ||
      null
    );
  }, [tables, selectedTableNumber]);

  const [activeOrderType, setActiveOrderType] = useState<OrderType>('DINE_IN');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('cat-pizza');
  const [searchQuery, setSearchQuery] = useState('');
  const [showTableSelector, setShowTableSelector] = useState(false);

  // Modals & Popups
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isScannerModalOpen, setIsScannerModalOpen] = useState(false);
  const [isQRStandeeOpen, setIsQRStandeeOpen] = useState(false);
  const [printType, setPrintType] = useState<'INVOICE' | 'KOT'>('INVOICE');
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferTargetTableId, setTransferTargetTableId] = useState<string>('');

  // Variant/Modifier Picker state
  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [selectedModifiers, setSelectedModifiers] = useState<Array<{ groupId: string; optionId: string; name: string; price: number }>>([]);
  const [itemNote, setItemNote] = useState('');

  // Discount state
  const [billDiscountValue, setBillDiscountValue] = useState<number>(0);
  const [audioStatus, setAudioStatus] = useState<'ready' | 'tested'>('ready');

  // Automatically switch to whichever table placed a live order
  useEffect(() => {
    const handleNewOrder = (e: any) => {
      const ord: Order = e.detail;
      if (ord && (ord.tableNumber || ord.tableId)) {
        setSelectedTableNumber(ord.tableNumber || ord.tableId || 'T1');
        setActiveOrderType('DINE_IN');
      }
    };

    window.addEventListener('RESTRO_NEW_ORDER', handleNewOrder);
    return () => window.removeEventListener('RESTRO_NEW_ORDER', handleNewOrder);
  }, []);

  // Auto-purge any corrupted consolidated orders or legacy mock orders from browser memory
  useEffect(() => {
    const corrupt = orders.filter(
      (o) =>
        o.id === 'ord-907653' ||
        o.id?.startsWith('consolidated') ||
        o.orderNumber?.includes('ALL') ||
        o.orderNumber?.includes('Orders')
    );
    if (corrupt.length > 0) {
      corrupt.forEach((o) => {
        restroStore.cancelOrder(o.id, 'Purged corrupt/legacy order');
      });
    }
  }, [orders]);

  // Tables that currently have active orders (so the cashier can see only tables that have ordered)
  const tablesWithActiveOrders = useMemo(() => {
    return tables.filter((t) => {
      return orders.some((o) => {
        const isMatch =
          o.tableId === t.id ||
          (o.tableNumber && o.tableNumber.toUpperCase() === t.number.toUpperCase()) ||
          (o.tableNumber && o.tableNumber.replace(/\D/g, '') === t.number.replace(/\D/g, ''));
        const isActive = o.status !== 'PAID' && o.status !== 'COMPLETED' && o.status !== 'CANCELLED';
        return isMatch && isActive;
      });
    });
  }, [tables, orders]);

  // Find ONLY the active order placed for the selected table (never combine multiple orders)
  const activeOrder = useMemo(() => {
    const tblId = selectedTable?.id;
    const tblNum = selectedTable?.number;

    if (activeOrderType === 'DINE_IN') {
      const matchingOrders = orders
        .filter((o) => {
          const isTableMatch =
            (tblId && o.tableId === tblId) ||
            (tblNum && o.tableNumber && o.tableNumber.toUpperCase() === tblNum.toUpperCase()) ||
            (tblNum && o.tableNumber && o.tableNumber.replace(/\D/g, '') === tblNum.replace(/\D/g, ''));
          const isActive = o.status !== 'PAID' && o.status !== 'COMPLETED' && o.status !== 'CANCELLED';
          return isTableMatch && isActive;
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      // Return ONLY the current active order for this table
      return matchingOrders[0] || null;
    } else {
      const matching = orders
        .filter(
          (o) =>
            o.orderType === activeOrderType &&
            o.status !== 'PAID' &&
            o.status !== 'COMPLETED' &&
            o.status !== 'CANCELLED'
        )
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      return matching[0] || null;
    }
  }, [orders, selectedTable, activeOrderType]);

  // Draft items if no live order or creating new
  const [draftItems, setDraftItems] = useState<OrderItem[]>([]);

  // Current items being operated on
  const currentItems = activeOrder ? activeOrder.items : draftItems;

  // Filtered menu products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchCat = selectedCategoryId === 'all' || p.categoryId === selectedCategoryId;
      const matchSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase()) || p.shortCode.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [products, selectedCategoryId, searchQuery]);

  // Calculate live financials through centralized engine
  const financials = useMemo(() => {
    return calculateOrderFinancials({
      items: currentItems.map((it) => ({
        unitPrice: it.unitPrice,
        quantity: it.quantity,
        selectedModifiers: it.selectedModifiers,
        discountAmount: it.discountAmount,
        gstRate: it.gstRate,
        taxInclusive: false,
      })),
      billDiscountType: 'PERCENT',
      billDiscountValue: billDiscountValue,
      outlet: {
        taxConfig: currentOutlet.taxConfig,
        isServiceChargeEnabled: currentOutlet.isServiceChargeEnabled,
        serviceChargePercentage: currentOutlet.serviceChargePercentage,
        packagingChargeTakeaway: currentOutlet.packagingChargeTakeaway,
        deliveryCharge: currentOutlet.deliveryCharge,
        roundOffMode: currentOutlet.roundOffMode,
      },
      orderType: activeOrderType,
    });
  }, [currentItems, billDiscountValue, currentOutlet, activeOrderType]);

  // Handle adding an item to the order
  const handleItemClick = (product: Product) => {
    if ((product.variants && product.variants.length > 0) || (product.modifierGroups && product.modifierGroups.length > 0)) {
      setCustomizingProduct(product);
      setSelectedVariant(product.variants?.[0] || null);
      setSelectedModifiers([]);
      setItemNote('');
      return;
    }

    addItemDirectly(product);
  };

  const addItemDirectly = (product: Product, variant?: ProductVariant, modifiers = selectedModifiers, note = '') => {
    const unitPrice = variant ? variant.price : product.basePrice;
    const newItem: OrderItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      productId: product.id,
      productName: product.name,
      variantId: variant?.id,
      variantName: variant?.name,
      quantity: 1,
      unitPrice,
      selectedModifiers: modifiers,
      notes: note,
      gstRate: product.gstRate,
      discountAmount: 0,
      subtotal: unitPrice,
      taxAmount: Math.round((unitPrice * product.gstRate) / 100),
      total: unitPrice + Math.round((unitPrice * product.gstRate) / 100),
      kitchenStation: product.kitchenStation,
      status: 'PENDING',
    };

    if (activeOrder) {
      const updatedOrder: Order = {
        ...activeOrder,
        items: [...activeOrder.items, newItem],
        updatedAt: new Date().toISOString(),
      };
      const recalc = calculateOrderFinancials({
        items: updatedOrder.items,
        billDiscountType: activeOrder.billDiscountType,
        billDiscountValue: activeOrder.billDiscountValue,
        outlet: currentOutlet,
        orderType: activeOrder.orderType,
      });
      updatedOrder.subtotal = recalc.subtotal;
      updatedOrder.totalTax = recalc.totalTax;
      updatedOrder.finalTotal = recalc.finalTotal;
      restroStore.saveOrder(updatedOrder);
    } else {
      setDraftItems((prev) => [...prev, newItem]);
    }
  };

  const handleConfirmCustomization = () => {
    if (!customizingProduct) return;
    addItemDirectly(customizingProduct, selectedVariant || undefined, selectedModifiers, itemNote);
    setCustomizingProduct(null);
  };

  // Update item quantity by index (supports duplicate item IDs safely)
  const handleUpdateQuantity = (itemIndex: number, delta: number) => {
    if (activeOrder) {
      const target = activeOrder.items[itemIndex];
      if (!target) return;
      const newQty = target.quantity + delta;
      const updatedItems =
        newQty <= 0
          ? activeOrder.items.filter((_, idx) => idx !== itemIndex)
          : activeOrder.items.map((it, idx) => (idx === itemIndex ? { ...it, quantity: newQty } : it));

      if (updatedItems.length === 0) {
        restroStore.cancelOrder(activeOrder.id, 'All items removed by cashier');
        return;
      }

      const recalc = calculateOrderFinancials({
        items: updatedItems,
        billDiscountType: activeOrder.billDiscountType,
        billDiscountValue: activeOrder.billDiscountValue,
        outlet: currentOutlet,
        orderType: activeOrder.orderType,
      });

      restroStore.saveOrder({
        ...activeOrder,
        items: updatedItems,
        subtotal: recalc.subtotal,
        totalTax: recalc.totalTax,
        finalTotal: recalc.finalTotal,
        updatedAt: new Date().toISOString(),
      });
    } else {
      setDraftItems((prev) => {
        const target = prev[itemIndex];
        if (!target) return prev;
        const newQty = target.quantity + delta;
        if (newQty <= 0) return prev.filter((_, idx) => idx !== itemIndex);
        return prev.map((it, idx) => (idx === itemIndex ? { ...it, quantity: newQty } : it));
      });
    }
  };

  // Remove individual item directly by index
  const handleRemoveItem = (itemIndex: number) => {
    if (activeOrder) {
      const updatedItems = activeOrder.items.filter((_, idx) => idx !== itemIndex);
      if (updatedItems.length === 0) {
        restroStore.cancelOrder(activeOrder.id, 'Item removed by cashier');
        return;
      }
      const recalc = calculateOrderFinancials({
        items: updatedItems,
        billDiscountType: activeOrder.billDiscountType,
        billDiscountValue: activeOrder.billDiscountValue,
        outlet: currentOutlet,
        orderType: activeOrder.orderType,
      });

      restroStore.saveOrder({
        ...activeOrder,
        items: updatedItems,
        subtotal: recalc.subtotal,
        totalTax: recalc.totalTax,
        finalTotal: recalc.finalTotal,
        updatedAt: new Date().toISOString(),
      });
    } else {
      setDraftItems((prev) => prev.filter((_, idx) => idx !== itemIndex));
    }
  };

  // Fire KOT to Kitchen
  const handleFireKOT = () => {
    if (currentItems.length === 0) return;

    if (!activeOrder) {
      const newOrderNum = `ORD-${Date.now().toString().slice(-4)}`;
      const orderToSave: Order = {
        id: `ord-${Date.now()}`,
        outletId: currentOutletId,
        orderNumber: newOrderNum,
        orderType: activeOrderType,
        status: 'PLACED',
        tableId: activeOrderType === 'DINE_IN' ? selectedTable?.id : undefined,
        tableNumber: activeOrderType === 'DINE_IN' ? selectedTable?.number : undefined,
        waiterName: currentUser.name,
        items: draftItems,
        subtotal: financials.subtotal,
        itemDiscountTotal: financials.itemDiscountTotal,
        billDiscountAmount: financials.billDiscountAmount,
        netAmount: financials.taxableAmount,
        cgst: financials.cgst,
        sgst: financials.sgst,
        igst: financials.igst,
        totalTax: financials.totalTax,
        serviceCharge: financials.serviceCharge,
        packagingCharge: financials.packagingCharge,
        deliveryCharge: financials.deliveryCharge,
        roundOff: financials.roundOff,
        finalTotal: financials.finalTotal,
        payments: [],
        isPaid: false,
        kots: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        syncedWithServer: true,
      };

      const saved = restroStore.saveOrder(orderToSave);
      setDraftItems([]);
      restroStore.fireKOT(saved.id);
    } else {
      restroStore.fireKOT(activeOrder.id);
    }
  };

  const handlePrintBill = () => {
    if (!activeOrder && currentItems.length > 0) {
      handleFireKOT();
    }
    setPrintType('INVOICE');
    setIsPrintModalOpen(true);
  };

  const activeCategoryName = categories.find((c) => c.id === selectedCategoryId)?.name || 'Menu';

  const formatPrice = (val: number) => {
    return `$${val.toFixed(2).replace('.', ',')}`;
  };

  const stockLookup: Record<string, string> = {
    'prod-p-01': '18 Pan Available',
    'prod-p-02': '9 Pan Available',
    'prod-p-03': '7 Pan Available',
    'prod-p-04': '14 Pan Available',
    'prod-p-05': '10 Pan Available',
    'prod-p-06': '8 Pan Available',
    'prod-p-07': '12 Pan Available',
    'prod-p-08': '15 Pan Available',
    'prod-p-09': '11 Pan Available',
    'prod-p-10': '6 Pan Available',
    'prod-d-01': '15 Glasses Available',
  };

  // Category emoji lookup for that warm POS style
  const categoryIcons: Record<string, string> = {
    'cat-pizza': '🍕',
    'cat-burger': '🍔',
    'cat-rice': '🍚',
    'cat-snacks': '🧁',
    'cat-drinks': '🧃',
    'cat-01': '🍕',
    'cat-02': '🍔',
    'cat-03': '🍚',
    'cat-04': '🫓',
    'cat-05': '🧃',
    'cat-06': '🧁',
  };

  return (
    <div className="flex-1 flex overflow-hidden bg-[#f4f5f9] select-none p-5 gap-5">
      {/* ============================================================== */}
      {/* CENTER WORKSPACE: SEARCH, CATEGORIES, & PRODUCT CARDS GRID */}
      {/* ============================================================== */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Search & Filter Bar */}
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-4 flex-1">
            <div className="relative w-80">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search category or menu"
                className="w-full pl-5 pr-11 py-2.5 rounded-full bg-white border border-[#e8ecf2] text-xs text-[#191f2d] placeholder-[#8e9bb0] outline-none shadow-sm focus:border-[#ea580c]"
              />
              <Search className="w-4 h-4 text-[#8e9bb0] absolute right-4 top-3 pointer-events-none" />
            </div>

            <div className="text-xs font-bold text-[#ea580c] whitespace-nowrap">
              5 items out of stocks
            </div>

            {/* Test Sound Button to unlock browser audio & verify chime */}
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playOrderBellSound();
                setAudioStatus('tested');
                setTimeout(() => setAudioStatus('ready'), 2500);
              }}
              title="Click to test restaurant order bell sound & unlock browser audio"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                audioStatus === 'tested'
                  ? 'bg-emerald-500 text-white border-emerald-500 shadow-xs scale-105'
                  : 'bg-white border-[#e8ecf2] hover:border-[#ea580c] text-[#556070] hover:text-[#ea580c]'
              }`}
            >
              <Bell className={`w-3.5 h-3.5 ${audioStatus === 'tested' ? 'animate-bounce text-white' : 'text-[#ea580c]'}`} />
              <span>{audioStatus === 'tested' ? '🔔 Sound Playing!' : '🔊 Test Sound'}</span>
            </button>
          </div>

          {/* Quick Table Selector & Scanner Trigger */}
          {activeOrderType === 'DINE_IN' && (
            <div className="relative flex items-center gap-2">
              {/* Show only the tables which have active orders! */}
              {tablesWithActiveOrders.length > 0 && (
                <div className="flex items-center gap-1.5 mr-1">
                  <span className="text-[11px] font-bold text-[#8e9bb0]">Ordered:</span>
                  {tablesWithActiveOrders.map((t) => {
                    const isSelected = selectedTable?.id === t.id || selectedTable?.number === t.number;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setSelectedTableNumber(t.number);
                          setShowTableSelector(false);
                        }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#ea580c] text-white shadow-xs scale-105'
                            : 'bg-white border border-[#e8ecf2] text-[#191f2d] hover:border-[#ea580c]'
                        }`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        <span>Table {t.number}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                onClick={() => setShowTableSelector(!showTableSelector)}
                className="flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-[#e8ecf2] text-xs font-semibold text-[#191f2d] hover:bg-[#f8fafc] shadow-sm transition-colors cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#ea580c]" />
                <span>Table: {selectedTable ? selectedTable.number : 'Select'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsScannerModalOpen(true)}
                title="Scan Table QR to Order"
                className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#fff4ed] border border-orange-200 text-xs font-bold text-[#ea580c] hover:bg-[#ffe7d6] shadow-xs transition-transform active:scale-95 cursor-pointer"
              >
                <Scan className="w-3.5 h-3.5" />
                <span>Scan</span>
              </button>

              {showTableSelector && (
                <div className="absolute right-0 top-full mt-2 w-72 bg-white border border-[#e8ecf2] rounded-2xl shadow-xl p-3 z-50">
                  <div className="flex items-center justify-between mb-2 px-1">
                    <span className="text-[11px] font-semibold text-[#8e9bb0]">Floor Plan (10 Tables)</span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowTableSelector(false);
                        setIsScannerModalOpen(true);
                      }}
                      className="text-[11px] font-bold text-[#ea580c] flex items-center gap-1 hover:underline cursor-pointer"
                    >
                      <Scan className="w-3 h-3" />
                      <span>Scan QR</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {tables.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => {
                          setSelectedTableNumber(t.number);
                          setShowTableSelector(false);
                        }}
                        className={`py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                          selectedTable?.id === t.id
                            ? 'bg-[#ea580c] text-white border-[#ea580c]'
                            : t.status === 'OCCUPIED'
                            ? 'bg-[#fff4ed] text-[#ea580c] border-[#fed7aa]'
                            : 'bg-[#f8fafc] text-[#334155] border-[#e2e8f0]'
                        }`}
                      >
                        {t.number}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Category Pill Buttons Strip (Matching Pizza, Burger, Rice, Snacks, Drinks) */}
        <div className="flex gap-2.5 overflow-x-auto pb-2 scrollbar-none mb-4">
          {categories.map((cat) => {
            const isSelected = selectedCategoryId === cat.id;
            const emoji = categoryIcons[cat.id] || '🍴';
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                  isSelected
                    ? 'bg-[#fff4ed] text-[#ea580c] border border-[#fed7aa] shadow-sm'
                    : 'bg-[#f4f5f8] text-[#556070] hover:bg-[#e9ecf2]'
                }`}
              >
                <span>{emoji}</span>
                <span>{cat.name}</span>
              </button>
            );
          })}
        </div>

        {/* Section Title: e.g. "Choose Pizza" (Left) + "10 Pizza Result" (Right) */}
        <div className="flex items-center justify-between mb-4 px-1">
          <h2 className="text-lg font-bold text-[#191f2d] tracking-tight">
            Choose {selectedCategoryId === 'all' ? 'Menu' : activeCategoryName}
          </h2>
          <span className="text-xs text-[#8e9bb0] font-medium">
            {filteredProducts.length} {activeCategoryName} Result
          </span>
        </div>

        {/* Products Grid (White Rounded Cards with Large Circular Dish Image) */}
        <div className="flex-1 overflow-y-auto pr-1">
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-5 pb-6">
            {filteredProducts.map((prod) => {
              const displayImage = prod.imageUrl || 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=400';
              const availabilityText = stockLookup[prod.id] || '12 Portions Available';

              return (
                <div
                  key={prod.id}
                  onClick={() => handleItemClick(prod)}
                  className="bg-white rounded-[28px] p-5 border border-[#eef1f6] hover:border-[#fed7aa] hover:shadow-md transition-colors transition-shadow cursor-pointer flex flex-col items-center text-center group active:scale-[0.99]"
                >
                  {/* Round Dish Food Image */}
                  <div className="w-36 h-36 rounded-full overflow-hidden mb-4 shadow-sm group-hover:scale-105 transition-transform bg-[#f8fafc] flex items-center justify-center">
                    <img
                      src={displayImage}
                      alt={prod.name}
                      className="w-full h-full object-cover rounded-full"
                    />
                  </div>

                  {/* Title */}
                  <h3 className="font-bold text-[15px] text-[#191f2d] leading-snug line-clamp-1 mb-1">
                    {prod.name}
                  </h3>

                  {/* Price */}
                  <div className="text-base font-extrabold text-[#ea580c] num mb-1">
                    {formatPrice(prod.basePrice)}
                  </div>

                  {/* Availability / Portions Available */}
                  <div className="text-[11px] text-[#8e9bb0] font-medium">
                    {availabilityText}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* RIGHT PANEL: CURRENT ORDERS & RUNNING BILL (MATCHING SCREENSHOT) */}
      {/* ============================================================== */}
      <div className="w-[360px] bg-white rounded-[32px] border border-[#eef1f6] flex flex-col shadow-sm shrink-0 overflow-hidden">
        {/* Header: Current Orders #<orderNumber> | Table <tableNumber> */}
        <div className="p-6 pb-3">
          <div className="flex items-start justify-between mb-4">
            <div>
              <div className="text-xs text-[#8e9bb0] font-medium">Current Orders</div>
              <div className="text-xl font-extrabold text-[#191f2d] mt-0.5 flex items-center gap-2">
                <span>
                  {activeOrder
                    ? activeOrder.orderNumber.startsWith('#')
                      ? activeOrder.orderNumber
                      : `#${activeOrder.orderNumber}`
                    : draftItems.length > 0
                    ? '#Draft'
                    : '#New'}
                </span>
                {activeOrder?.orderType === 'QR_ORDER' && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold tracking-normal uppercase">
                    Live QR
                  </span>
                )}
                {activeOrder && (
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`Clear and cancel Order ${activeOrder.orderNumber}? Table ${selectedTable?.number} will be freed.`)) {
                        restroStore.cancelOrder(activeOrder.id, 'Cashier cancelled order');
                      }
                    }}
                    title="Clear / Cancel this order and free table"
                    className="p-1 rounded-lg text-[#94a3b8] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                {!activeOrder && draftItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraftItems([])}
                    title="Clear draft items"
                    className="p-1 rounded-lg text-[#94a3b8] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="text-right">
                <div className="text-xs text-[#8e9bb0] font-medium">Table</div>
                <div className="text-xl font-extrabold text-[#191f2d] mt-0.5">
                  {activeOrderType === 'DINE_IN' ? selectedTable?.number || 'T1' : 'T1'}
                </div>
              </div>

              {/* Generate / View Customer Table QR Standee */}
              <button
                type="button"
                onClick={() => setIsQRStandeeOpen(true)}
                title="Generate Customer Table QR Standee & Open Site"
                className="w-10 h-10 rounded-2xl bg-[#fff4ed] hover:bg-[#ffe7d6] text-[#ea580c] border border-orange-200 flex items-center justify-center shadow-xs transition-transform active:scale-95 cursor-pointer group"
              >
                <QrCode className="w-5 h-5 group-hover:scale-110 transition-transform" />
              </button>

              {/* Optical Scanner right next to Table in Order */}
              <button
                type="button"
                onClick={() => setIsScannerModalOpen(true)}
                title="Scan Table QR Code or Barcode to Order"
                className="w-10 h-10 rounded-2xl bg-[#191f2d] hover:bg-[#2c364c] text-white flex items-center justify-center shadow-xs transition-transform active:scale-95 cursor-pointer group"
              >
                <Scan className="w-5 h-5 group-hover:scale-110 transition-transform text-[#ea580c]" />
              </button>
            </div>
          </div>

          {/* Dine In / Take Away Segmented Pills */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-[#f4f5f9] rounded-full">
            <button
              onClick={() => setActiveOrderType('DINE_IN')}
              className={`py-2 rounded-full text-xs font-bold transition-colors ${
                activeOrderType === 'DINE_IN'
                  ? 'bg-[#ea580c] text-white shadow-sm'
                  : 'text-[#64748b] hover:text-[#191f2d]'
              }`}
            >
              Dine In
            </button>
            <button
              onClick={() => setActiveOrderType('TAKEAWAY')}
              className={`py-2 rounded-full text-xs font-bold transition-colors ${
                activeOrderType === 'TAKEAWAY'
                  ? 'bg-[#ea580c] text-white shadow-sm'
                  : 'text-[#64748b] hover:text-[#191f2d]'
              }`}
            >
              Take Away
            </button>
          </div>
        </div>

        {/* Order Items List with Thumbnail, Modifiers, Price, (-) qty (+), and Delete Trash button */}
        <div className="flex-1 overflow-y-auto px-6 py-2 space-y-4">
          {currentItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-[#94a3b8] py-12">
              <div className="w-12 h-12 rounded-full bg-[#f8fafc] flex items-center justify-center mb-2 text-[#94a3b8]">
                🍽️
              </div>
              <div className="text-xs font-semibold text-[#475569]">No items in current order</div>
              <div className="text-[11px] text-[#94a3b8]">Tap items on the left to add</div>
            </div>
          ) : (
            currentItems.map((item, idx) => {
              const itemImg = products.find((p) => p.id === item.productId)?.imageUrl || 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=100';

              return (
                <div key={`${item.id}-${idx}`} className="flex items-center justify-between gap-3 group">
                  {/* Circular Item Thumbnail */}
                  <div className="w-12 h-12 rounded-full overflow-hidden bg-[#f4f5f9] shrink-0 border border-[#f1f4f8]">
                    <img src={itemImg} alt={item.productName} className="w-full h-full object-cover rounded-full" />
                  </div>

                  {/* Item Info & Modifiers */}
                  <div className="flex-1 min-w-0">
                    <h4 className="font-bold text-xs text-[#191f2d] truncate">
                      {item.productName}
                    </h4>

                    {/* Modifiers & Notes */}
                    <div className="text-[11px] text-[#8e9bb0] space-y-0.5 mt-0.5 leading-tight">
                      {item.variantName && <div>Portion: {item.variantName}</div>}
                      {(item.selectedModifiers || []).map((m) => (
                        <div key={m.optionId}>{m.name.includes('Crust') ? `Crust : ${m.name}` : `Extras : ${m.name}`}</div>
                      ))}
                      {item.notes && <div className="text-[#8e9bb0]">Note : {item.notes}</div>}
                    </div>

                    <div className="text-xs font-bold text-[#191f2d] num mt-1">
                      {formatPrice(item.unitPrice)}
                    </div>
                  </div>

                  {/* Quantity Controller: (-) qty (+) with Trash and Edit icons */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleUpdateQuantity(idx, -1)}
                      title="Decrease quantity (removes if 0)"
                      className="w-5 h-5 rounded-full bg-[#f4f5f9] hover:bg-[#e2e8f0] flex items-center justify-center text-[#475569] text-xs font-bold cursor-pointer transition-colors"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-5 text-center text-xs font-bold text-[#191f2d] num">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUpdateQuantity(idx, 1)}
                      title="Increase quantity"
                      className="w-5 h-5 rounded-full bg-[#f4f5f9] hover:bg-[#e2e8f0] flex items-center justify-center text-[#475569] text-xs font-bold cursor-pointer transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      title="Remove item from order"
                      className="p-1 text-[#94a3b8] hover:text-rose-600 transition-colors ml-0.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleItemClick(products.find((p) => p.id === item.productId) || products[0])}
                      title="Customize item"
                      className="p-1 text-[#94a3b8] hover:text-[#ea580c] transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Financial Summary: Items, Tax, Total */}
        <div className="p-6 border-t border-[#f1f4f8] bg-white space-y-2">
          <div className="flex justify-between text-xs text-[#64748b]">
            <span>Items({currentItems.reduce((acc, it) => acc + it.quantity, 0)})</span>
            <span className="font-semibold text-[#191f2d] num">{formatPrice(financials.subtotal)}</span>
          </div>

          <div className="flex justify-between text-xs text-[#64748b]">
            <span>Tax (10%)</span>
            <span className="font-semibold text-[#191f2d] num">{formatPrice(financials.totalTax)}</span>
          </div>

          <div className="flex justify-between text-base font-bold text-[#191f2d] pt-1">
            <span>Total</span>
            <span className="text-lg text-[#191f2d] num font-extrabold">{formatPrice(financials.finalTotal)}</span>
          </div>

          {/* Action Button: Full-width Orange "Print Bills" Button */}
          <div className="pt-3">
            <button
              onClick={() => {
                if (!activeOrder && currentItems.length > 0) {
                  handleFireKOT();
                }
                setIsPaymentModalOpen(true);
              }}
              disabled={currentItems.length === 0}
              className="w-full py-4 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] disabled:opacity-40 text-white font-bold text-xs shadow-sm transition-colors text-center cursor-pointer"
            >
              Print Bills
            </button>
          </div>
        </div>
      </div>

      {/* Product Customization / Modifiers Modal */}
      {customizingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 space-y-4 shadow-xl border border-[#e8ecf2]">
            <div>
              <h3 className="font-bold text-base text-[#191f2d]">{customizingProduct.name}</h3>
              <p className="text-xs text-[#64748b]">{customizingProduct.description}</p>
            </div>

            {/* Variants */}
            {customizingProduct.variants && customizingProduct.variants.length > 0 && (
              <div>
                <label className="text-xs font-semibold text-[#191f2d] block mb-2">
                  Select Portion
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {customizingProduct.variants.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => setSelectedVariant(v)}
                      className={`p-3 rounded-2xl border text-left text-xs font-semibold transition-colors ${
                        selectedVariant?.id === v.id
                          ? 'bg-[#fff4ed] text-[#ea580c] border-[#ea580c]'
                          : 'bg-[#f8fafc] text-[#334155] border-[#e2e8f0]'
                      }`}
                    >
                      <div>{v.name}</div>
                      <div className="text-[11px] opacity-80 num">₹{v.price}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Modifiers */}
            {customizingProduct.modifierGroups && customizingProduct.modifierGroups.map((group) => (
              <div key={group.id}>
                <label className="text-xs font-semibold text-[#191f2d] block mb-2">
                  {group.name}
                </label>
                <div className="space-y-1.5">
                  {group.options.map((opt) => {
                    const isSelected = selectedModifiers.some((m) => m.optionId === opt.id);
                    return (
                      <button
                        key={opt.id}
                        onClick={() => {
                          if (group.maxSelect === 1) {
                            setSelectedModifiers([
                              ...selectedModifiers.filter((m) => m.groupId !== group.id),
                              { groupId: group.id, optionId: opt.id, name: opt.name, price: opt.price },
                            ]);
                          } else {
                            if (isSelected) {
                              setSelectedModifiers(selectedModifiers.filter((m) => m.optionId !== opt.id));
                            } else {
                              setSelectedModifiers([
                                ...selectedModifiers,
                                { groupId: group.id, optionId: opt.id, name: opt.name, price: opt.price },
                              ]);
                            }
                          }
                        }}
                        className={`w-full p-2.5 rounded-xl border text-xs flex items-center justify-between transition-colors ${
                          isSelected
                            ? 'bg-[#fff4ed] border-[#ea580c] text-[#ea580c] font-bold'
                            : 'bg-[#f8fafc] border-[#e2e8f0] text-[#334155]'
                        }`}
                      >
                        <span>{opt.name}</span>
                        <span className="num">{opt.price > 0 ? `+₹${opt.price}` : 'Free'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Special Instructions */}
            <div>
              <label className="text-xs font-semibold text-[#191f2d] block mb-1">
                Kitchen Instructions
              </label>
              <input
                type="text"
                placeholder="e.g. Less spicy, extra sauce"
                value={itemNote}
                onChange={(e) => setItemNote(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] text-xs text-[#191f2d] outline-none focus:border-[#ea580c]"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setCustomizingProduct(null)}
                className="flex-1 py-2.5 rounded-xl bg-[#f1f5f9] text-[#475569] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmCustomization}
                className="flex-1 py-2.5 rounded-xl bg-[#ea580c] text-white text-xs font-bold shadow-sm"
              >
                Add to Bill
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment Settlement Modal */}
      {activeOrder && (
        <PaymentModal
          isOpen={isPaymentModalOpen}
          onClose={() => setIsPaymentModalOpen(false)}
          order={activeOrder}
          onPaymentSuccess={() => {
            setDraftItems([]);
            setIsPrintModalOpen(true);
          }}
        />
      )}

      {/* Print Preview Modal */}
      <PrintPreviewModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        order={activeOrder || undefined}
        type={printType}
      />

      {/* Table & Barcode Optical Scanner Modal */}
      <TableScannerModal
        isOpen={isScannerModalOpen}
        onClose={() => setIsScannerModalOpen(false)}
        onSelectTable={(table) => {
          setSelectedTableNumber(table.number);
          setActiveOrderType('DINE_IN');
          restroStore.showNotification(
            `Table ${table.number} Scanned`,
            `Selected table ${table.number} (${table.status}) for ordering.`,
            'success'
          );
        }}
        onScanProduct={(prod) => {
          handleItemClick(prod);
          restroStore.showNotification(
            `Item Added via Barcode`,
            `Added ${prod.name} to table ${selectedTable ? selectedTable.number : 'T1'} order.`,
            'success'
          );
        }}
      />

      {/* Customer Table QR Standee Generator Modal */}
      <TableQRStandeeModal
        isOpen={isQRStandeeOpen}
        onClose={() => setIsQRStandeeOpen(false)}
        table={selectedTable}
      />
    </div>
  );
};

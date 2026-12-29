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
  Trash2,
  X,
  Sparkles,
  Send,
  Wifi,
  WifiOff,
  RefreshCw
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
import { getTableOccupancySummary, isOrderForTable, normalizeTableNumber, resolveTableFromParam } from '@/lib/table-utils';
import { buildAcceptedOrderUpdate, isOrderPendingAcceptance } from '@/lib/order-alerts';
import { canManageMenu } from '@/lib/menu-permissions';

interface BillingModuleProps {
  onEditMenuProduct?: (productId: string) => void;
  onRemoveMenuProduct?: (productId: string) => void;
}

export const BillingModule: React.FC<BillingModuleProps> = ({
  onEditMenuProduct,
  onRemoveMenuProduct,
}) => {
  const { 
    floors, 
    tables, 
    categories, 
    products, 
    orders, 
    customers, 
    outlets, 
    currentOutletId, 
    currentUser,
    isOnline,
    offlineQueue
  } = useRestroStore();

  const currentOutlet = outlets.find((o) => o.id === currentOutletId) || outlets[0];
  const canEditMenu = canManageMenu(currentUser.role);

  // Active state: derive selectedTable strictly so T1 and T2 never overlap
  const [selectedTableNumber, setSelectedTableNumber] = useState<string>('T1');
  const selectedTable = useMemo(() => {
    return resolveTableFromParam(tables, selectedTableNumber) || tables[0] || null;
  }, [tables, selectedTableNumber]);

  const [activeOrderType, setActiveOrderType] = useState<OrderType>('DINE_IN');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showTableSelector, setShowTableSelector] = useState(false);

  // Modals & Popups
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentOrder, setPaymentOrder] = useState<Order | null>(null);
  const [settledOrderForPrint, setSettledOrderForPrint] = useState<Order | null>(null);
  const [autoPrintOnOpen, setAutoPrintOnOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isScannerModalOpen, setIsScannerModalOpen] = useState(false);
  const [isQRStandeeOpen, setIsQRStandeeOpen] = useState(false);
  const [printType, setPrintType] = useState<'INVOICE' | 'KOT'>('INVOICE');
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferTargetTableId, setTransferTargetTableId] = useState<string>('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [showRunningOrders, setShowRunningOrders] = useState(true);
  const [runningOrdersFilter, setRunningOrdersFilter] = useState<'PORTAL' | 'ALL'>('PORTAL');
  const [isMobileBillOpen, setIsMobileBillOpen] = useState(false);

  // Variant/Modifier Picker state
  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [selectedModifiers, setSelectedModifiers] = useState<Array<{ groupId: string; optionId: string; name: string; price: number }>>([]);
  const [itemNote, setItemNote] = useState('');

  // Discount state
  const [billDiscountValue, setBillDiscountValue] = useState<number>(0);
  const [audioStatus, setAudioStatus] = useState<'ready' | 'tested'>('ready');

  // Automatically switch to whichever table placed a live order & unlock ready alerts
  useEffect(() => {
    const handleNewOrder = (e: any) => {
      const ord: Order = e.detail;
      if (ord) {
        if (ord.tableNumber || ord.tableId) {
          const targetTable = normalizeTableNumber(ord.tableNumber || ord.tableId) || ord.tableNumber || 'T1';
          setSelectedTableNumber(targetTable);
          setActiveOrderType('DINE_IN');
        }
        setSelectedOrderId(ord.id);
        setShowRunningOrders(true);
      }
    };

    const handleOrderReady = () => {
      setShowRunningOrders(true);
    };

    window.addEventListener('RESTRO_NEW_ORDER', handleNewOrder);
    window.addEventListener('RESTRO_ORDER_READY', handleOrderReady);
    return () => {
      window.removeEventListener('RESTRO_NEW_ORDER', handleNewOrder);
      window.removeEventListener('RESTRO_ORDER_READY', handleOrderReady);
    };
  }, []);

  // Auto-purge any corrupted consolidated orders or legacy mock orders from browser memory
  useEffect(() => {
    const legacyIds = new Set([
      'ord-qr-1794919536194',
      'ord-live-01',
      'ord-live-02',
      'ord-online-01',
      'ord-907653',
    ]);
    const corrupt = orders.filter(
      (o) =>
        legacyIds.has(o.id) ||
        o.id?.startsWith('consolidated') ||
        o.orderNumber?.includes('ALL') ||
        o.orderNumber?.includes('Orders')
    );
    if (corrupt.length > 0) {
      corrupt.forEach((o) => {
        restroStore.cancelOrder(o.id, 'Purged legacy mock order');
      });
    }
  }, [orders]);

  // All currently running orders across all tables & types (including paid Counter/Takeaway still cooking in Kitchen)
  const runningOrders = useMemo(() => {
    return orders
      .filter((o) => o.status !== 'PAID' && o.status !== 'COMPLETED' && o.status !== 'CANCELLED')
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders]);

  // Orders marked READY by Kitchen awaiting pickup / serving
  const readyOrders = useMemo(
    () => runningOrders.filter((o) => o.status === 'READY'),
    [runningOrders]
  );

  const portalRunningOrders = useMemo(
    () => runningOrders.filter((o) => o.orderType === 'QR_ORDER'),
    [runningOrders]
  );

  const displayedRunningOrders = useMemo(
    () => (runningOrdersFilter === 'PORTAL' ? portalRunningOrders : runningOrders),
    [runningOrdersFilter, portalRunningOrders, runningOrders]
  );

  const runningOrdersGrandTotal = useMemo(
    () => displayedRunningOrders.reduce((sum, o) => sum + (o.finalTotal || 0), 0),
    [displayedRunningOrders]
  );

  // Tables that currently have active orders & live occupancy summary
  const tableOccupancy = useMemo(
    () => getTableOccupancySummary(tables, orders),
    [tables, orders]
  );

  const tablesWithActiveOrders = useMemo(() => {
    return tables.filter((t) =>
      runningOrders.some(
        (o) => (o.orderType === 'DINE_IN' || o.orderType === 'QR_ORDER') && isOrderForTable(o, t)
      )
    );
  }, [tables, runningOrders]);

  // Active order strictly isolated to the selected table / order type
  const activeOrder = useMemo(() => {
    if (selectedOrderId) {
      const explicit = runningOrders.find((o) => o.id === selectedOrderId);
      if (explicit) {
        if (activeOrderType !== 'DINE_IN') {
          if (explicit.orderType === activeOrderType) return explicit;
        } else if (
          selectedTable &&
          (explicit.orderType === 'DINE_IN' || explicit.orderType === 'QR_ORDER') &&
          isOrderForTable(explicit, selectedTable)
        ) {
          return explicit;
        }
      }
    }

    if (activeOrderType === 'DINE_IN') {
      if (!selectedTable) return null;
      const matchingOrders = runningOrders.filter(
        (o) => (o.orderType === 'DINE_IN' || o.orderType === 'QR_ORDER') && isOrderForTable(o, selectedTable)
      );
      return matchingOrders[0] || null;
    } else {
      // Counter / Takeaway starts fresh for each customer unless explicitly selected from Running Orders
      return null;
    }
  }, [runningOrders, selectedTable, activeOrderType, selectedOrderId]);

  // Draft items & optional guest booking name isolated per table / order type
  const [draftItemsByKey, setDraftItemsByKey] = useState<Record<string, OrderItem[]>>({});
  const [guestNameByKey, setGuestNameByKey] = useState<Record<string, string>>({});
  const currentDraftKey =
    activeOrderType === 'DINE_IN'
      ? `DINE_IN:${selectedTable?.id || normalizeTableNumber(selectedTableNumber) || 'T1'}`
      : activeOrderType;
  const draftItems = draftItemsByKey[currentDraftKey] || [];
  const draftGuestName = guestNameByKey[currentDraftKey] || '';
  const setDraftGuestName = (name: string) => {
    setGuestNameByKey((prev) => ({ ...prev, [currentDraftKey]: name }));
  };
  const setDraftItems = (updater: OrderItem[] | ((prev: OrderItem[]) => OrderItem[])) => {
    setDraftItemsByKey((prev) => {
      const current = prev[currentDraftKey] || [];
      const next = typeof updater === 'function' ? updater(current) : updater;
      return { ...prev, [currentDraftKey]: next };
    });
  };

  // Current items being operated on
  const currentItems = activeOrder ? activeOrder.items : draftItems;

  // Filtered menu products
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = q ? true : selectedCategoryId === 'all' || p.categoryId === selectedCategoryId;
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.shortCode.toLowerCase().includes(q);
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
          : activeOrder.items.map((it, idx) =>
              idx === itemIndex
                ? {
                    ...it,
                    quantity: newQty,
                    subtotal: it.unitPrice * newQty,
                    taxAmount: it.unitPrice * newQty * ((it.gstRate || 5) / 100),
                    total: it.unitPrice * newQty * (1 + (it.gstRate || 5) / 100),
                  }
                : it
            );

      if (updatedItems.length === 0) {
        restroStore.cancelOrder(activeOrder.id, 'All items removed by cashier');
        setSelectedOrderId(null);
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
        netAmount: recalc.taxableAmount,
        cgst: recalc.cgst,
        sgst: recalc.sgst,
        totalTax: recalc.totalTax,
        serviceCharge: recalc.serviceCharge,
        roundOff: recalc.roundOff,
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
        setSelectedOrderId(null);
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
        netAmount: recalc.taxableAmount,
        cgst: recalc.cgst,
        sgst: recalc.sgst,
        totalTax: recalc.totalTax,
        serviceCharge: recalc.serviceCharge,
        roundOff: recalc.roundOff,
        finalTotal: recalc.finalTotal,
        updatedAt: new Date().toISOString(),
      });
    } else {
      setDraftItems((prev) => prev.filter((_, idx) => idx !== itemIndex));
    }
  };

  // Fire KOT / Place Order directly to Kitchen and return the saved order
  const handleFireKOT = (options?: { resetCounterCart?: boolean }): Order | null => {
    if (currentItems.length === 0) return null;

    if (!activeOrder) {
      const prefix =
        activeOrderType === 'COUNTER' ? 'CTR' : activeOrderType === 'TAKEAWAY' ? 'TKW' : 'ORD';
      const newOrderNum = `${prefix}-${Date.now().toString().slice(-4)}`;
      const orderToSave: Order = {
        id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        outletId: currentOutletId,
        orderNumber: newOrderNum,
        orderType: activeOrderType,
        status: 'PLACED',
        tableId: activeOrderType === 'DINE_IN' ? selectedTable?.id : undefined,
        tableNumber: activeOrderType === 'DINE_IN' ? selectedTable?.number : undefined,
        customerName: draftGuestName.trim() || undefined,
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
      setDraftGuestName('');
      const kot = restroStore.fireKOT(saved.id, undefined, { keepPlaced: true });
      const updatedWithKot = restroStore.getState().orders.find((o) => o.id === saved.id) || {
        ...saved,
        status: 'PLACED' as const,
        kots: [kot],
      };

      if (activeOrderType !== 'DINE_IN') {
        setRunningOrdersFilter('ALL');
        setShowRunningOrders(true);
        if (options?.resetCounterCart) {
          setSelectedOrderId(null);
        } else {
          setSelectedOrderId(saved.id);
        }
      } else {
        setSelectedOrderId(saved.id);
      }

      return updatedWithKot;
    } else {
      restroStore.fireKOT(activeOrder.id, undefined, {
        keepPlaced: isOrderPendingAcceptance(activeOrder),
      });
      return restroStore.getState().orders.find((o) => o.id === activeOrder.id) || activeOrder;
    }
  };

  const handlePlaceOrderToKitchen = () => {
    unlockAudio();
    const placed = handleFireKOT({ resetCounterCart: true });
    if (!placed) return;
    const channelLabel =
      placed.tableNumber
        ? `Table ${placed.tableNumber}`
        : placed.orderType === 'COUNTER'
        ? 'Counter'
        : placed.orderType;
    restroStore.showNotification(
      `✅ Order #${placed.orderNumber} Placed`,
      `${channelLabel}${placed.customerName ? ` • ${placed.customerName}` : ''} sent straight to Kitchen!`,
      'success'
    );
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && activeOrderType !== 'DINE_IN') {
      setIsMobileBillOpen(false);
    }
  };

  const handleCompleteReadyOrder = (ord: Order) => {
    const updated: Order = {
      ...ord,
      status: ord.isPaid ? 'COMPLETED' : 'SERVED',
      items: ord.items.map((it) => ({ ...it, status: 'SERVED' })),
      updatedAt: new Date().toISOString(),
    };
    restroStore.saveOrder(updated);
    if (selectedOrderId === ord.id) {
      setSelectedOrderId(null);
    }
    restroStore.showNotification(
      'Order Handed Over',
      `Order #${ord.orderNumber} marked ${ord.isPaid ? 'Completed' : 'Served (awaiting payment)'}.`,
      'success'
    );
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
    return Number.isInteger(val) ? `₹${val}` : `₹${val.toFixed(2)}`;
  };

  const stockLookup: Record<string, string> = {
    'prod-dg-01': 'Fresh Brewed',
    'prod-dg-02': 'Made to Order',
    'prod-dg-03': 'Hot & Crispy',
    'prod-dg-04': 'Fresh Batch',
    'prod-dg-05': 'Fresh Batch',
    'prod-dg-06': 'Fresh Batch',
    'prod-dg-07': 'Fresh Batch',
  };

  // Category emoji lookup for that warm POS style
  const categoryIcons: Record<string, string> = {
    'cat-brews': '☕',
    'cat-specialties': '🥞',
    'cat-rabdi-buns': '🥐',
  };

  return (
    <div className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden bg-[#f5f0e8] select-none p-3 sm:p-4 lg:p-5 gap-4 lg:gap-5 pb-24 md:pb-20 lg:pb-5">
      {/* ============================================================== */}
      {/* CENTER WORKSPACE: SEARCH, CATEGORIES, & PRODUCT CARDS GRID */}
      {/* ============================================================== */}
      <div className="flex-1 flex flex-col min-w-0 lg:overflow-hidden">
        {/* Top Search & Filter Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 lg:gap-4 mb-3 sm:mb-4">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 flex-1 min-w-0">
            <div className="relative w-full sm:w-64 lg:w-72">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search category or menu"
                className="w-full pl-4 pr-10 py-2.5 rounded-full bg-white border border-[#e6d9cc] text-sm sm:text-xs text-[#5c040e] placeholder-[#8f5b60] outline-none shadow-sm focus:border-[#5c040e]"
              />
              <Search className="w-4 h-4 text-[#8f5b60] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Running Orders Summary Toggle */}
            <button
              type="button"
              onClick={() => setShowRunningOrders((prev) => !prev)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold border transition-all cursor-pointer whitespace-nowrap ${
                runningOrders.length > 0
                  ? 'bg-[#5c040e] text-[#f5f0e8] border-[#5c040e] shadow-xs'
                  : 'bg-[#fdfbf7] border-[#e6d9cc] text-[#7b3a41]'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${runningOrders.length > 0 ? 'bg-emerald-400 animate-pulse' : 'bg-[#8f5b60]'}`} />
              <span>
                Running Orders ({runningOrders.length}) • {formatPrice(runningOrdersGrandTotal)}
              </span>
            </button>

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
              className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold border transition-all cursor-pointer whitespace-nowrap ${
                audioStatus === 'tested'
                  ? 'bg-emerald-500 text-white border-emerald-500 shadow-xs scale-105'
                  : 'bg-white border-[#e6d9cc] hover:border-[#5c040e] text-[#7b3a41] hover:text-[#5c040e]'
              }`}
            >
              <Bell className={`w-3.5 h-3.5 ${audioStatus === 'tested' ? 'animate-bounce text-white' : 'text-[#5c040e]'}`} />
              <span>{audioStatus === 'tested' ? '🔔 Sound Playing!' : '🔊 Test Sound'}</span>
            </button>

            {/* Offline PC Storage & Auto-Sync Status Pill */}
            <button
              type="button"
              onClick={() => {
                if (isOnline && offlineQueue.length > 0) {
                  void restroStore.syncOfflineTransactions();
                } else {
                  restroStore.showNotification(
                    isOnline ? 'Online & Synced' : 'Offline Mode Active',
                    isOnline
                      ? 'All bills & orders are synced with server and backed up on this PC.'
                      : `No internet — ${offlineQueue.length} order(s) safely saved on this PC and will sync automatically when internet returns.`,
                    isOnline ? 'info' : 'warn'
                  );
                }
              }}
              title={
                isOnline
                  ? offlineQueue.length > 0
                    ? `Click to sync ${offlineQueue.length} offline order(s) saved on PC`
                    : 'Connected & synced to cloud + PC local backup'
                  : 'Offline mode: billing continues & saves locally on PC until internet returns'
              }
              className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold border transition-all cursor-pointer whitespace-nowrap ${
                !isOnline
                  ? 'bg-rose-50 border-rose-300 text-rose-700 animate-pulse'
                  : offlineQueue.length > 0
                  ? 'bg-amber-100 border-amber-400 text-[#5c040e]'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700'
              }`}
            >
              {!isOnline ? (
                <>
                  <WifiOff className="w-3.5 h-3.5 shrink-0" />
                  <span>Offline • Saved on PC ({offlineQueue.length})</span>
                </>
              ) : offlineQueue.length > 0 ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
                  <span>Sync {offlineQueue.length} Pending</span>
                </>
              ) : (
                <>
                  <Wifi className="w-3.5 h-3.5 shrink-0" />
                  <span>Online</span>
                </>
              )}
            </button>
          </div>

          {/* Quick Table Selector & Scanner Trigger */}
          {activeOrderType === 'DINE_IN' && (
            <div className="relative flex items-center gap-2 shrink-0">
              <button
                onClick={() => setShowTableSelector(!showTableSelector)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#fdfbf7] border border-[#e6d9cc] text-xs font-semibold text-[#5c040e] hover:bg-[#efe6da] shadow-sm transition-colors cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#5c040e]" />
                <span>Table: {selectedTable ? selectedTable.number : 'Select'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsScannerModalOpen(true)}
                title="Scan Table QR to Order"
                className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#f6e8ea] border border-[#dcb7bc] text-xs font-bold text-[#5c040e] hover:bg-[#ebd6d9] shadow-xs transition-transform active:scale-95 cursor-pointer"
              >
                <Scan className="w-3.5 h-3.5" />
                <span>Scan</span>
              </button>

              {showTableSelector && (
                <div className="absolute left-0 lg:left-auto lg:right-0 top-full mt-2 w-72 max-w-[calc(100vw-1.5rem)] bg-[#fdfbf7] border border-[#e6d9cc] rounded-2xl shadow-xl p-3 z-50">
                  <div className="flex items-center justify-between mb-2 px-1">
                    <span className="text-[11px] font-semibold text-[#8f5b60]">
                      Floor Plan • {tableOccupancy.occupiedCount}/{tableOccupancy.totalTables} Occupied
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowTableSelector(false);
                        setIsScannerModalOpen(true);
                      }}
                      className="text-[11px] font-bold text-[#5c040e] flex items-center gap-1 hover:underline cursor-pointer"
                    >
                      <Scan className="w-3 h-3" />
                      <span>Scan QR</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {tables.map((t) => {
                      const isTableOccupied = tableOccupancy.occupiedTables.some((ot) => ot.id === t.id);
                      return (
                        <button
                          key={t.id}
                          onClick={() => {
                            setSelectedTableNumber(t.number);
                            setSelectedOrderId(null);
                            setActiveOrderType('DINE_IN');
                            setShowTableSelector(false);
                          }}
                          className={`py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                            selectedTable?.id === t.id
                              ? 'bg-[#5c040e] text-[#f5f0e8] border-[#5c040e]'
                              : isTableOccupied
                              ? 'bg-[#f6e8ea] text-[#5c040e] border-[#5c040e]/40'
                              : 'bg-[#f5f0e8] text-[#5c040e] border-[#e6d9cc]'
                          }`}
                        >
                          {t.number}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2.5 pt-2 border-t border-[#efe6da] flex items-center justify-between text-[10px] font-semibold text-[#7b3a41] px-1">
                    <span>Occupied: {tableOccupancy.occupiedCount}</span>
                    <span>Free: {tableOccupancy.availableCount}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Table 1 to Table 10 Quick-Switch Bar + Live Occupancy */}
        {activeOrderType === 'DINE_IN' && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 no-scrollbar mb-3">
            <span
              title={
                tableOccupancy.occupiedNumbers.length > 0
                  ? `Occupied tables: ${tableOccupancy.occupiedNumbers.join(', ')}`
                  : 'No tables currently occupied'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap mr-1 shrink-0 border ${
                tableOccupancy.occupiedCount > 0
                  ? 'bg-[#f6e8ea] text-[#5c040e] border-[#dcb7bc]'
                  : 'bg-[#fdfbf7] text-[#7b3a41] border-[#e6d9cc]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  tableOccupancy.occupiedCount > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-[#8f5b60]/50'
                }`}
              />
              <span>
                Occupied {tableOccupancy.occupiedCount}/{tableOccupancy.totalTables}
              </span>
            </span>
            {tables.map((t) => {
              const isSelected = selectedTable?.id === t.id || selectedTable?.number === t.number;
              const isOccupied = tableOccupancy.occupiedTables.some((ot) => ot.id === t.id);
              const tableLabel = t.number.replace(/^T(\d+)$/i, 'Table $1');
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedTableNumber(t.number);
                    setSelectedOrderId(null);
                    setActiveOrderType('DINE_IN');
                    setShowTableSelector(false);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                    isSelected
                      ? 'bg-[#5c040e] text-[#f5f0e8] shadow-xs'
                      : isOccupied
                      ? 'bg-[#fdfbf7] border border-[#5c040e]/40 text-[#5c040e] hover:border-[#5c040e]'
                      : 'bg-[#fdfbf7]/80 border border-[#e6d9cc] text-[#7b3a41] hover:border-[#5c040e]/50 hover:text-[#5c040e]'
                  }`}
                >
                  {isOccupied && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  )}
                  <span>{tableLabel}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Food Ready from Kitchen Alert Banner */}
        {readyOrders.length > 0 && (
          <div className="mb-3 p-3.5 rounded-[22px] bg-emerald-600 text-white border-2 border-emerald-200 shadow-md space-y-2.5 animate-in slide-in-from-top-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-200 animate-pulse shrink-0" />
                <span className="text-xs font-black uppercase tracking-wider">
                  Food Ready from Kitchen ({readyOrders.length})
                </span>
              </div>
              <span className="text-[11px] font-semibold text-emerald-100">
                Hand over to guest &amp; mark served
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
              {readyOrders.map((ord) => {
                const label = ord.tableNumber
                  ? `Table ${ord.tableNumber}`
                  : ord.orderType === 'COUNTER'
                  ? 'Counter'
                  : ord.orderType;
                return (
                  <div
                    key={ord.id}
                    className="p-2.5 rounded-2xl bg-white text-[#5c040e] flex items-center justify-between gap-2 shadow-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-700 text-white text-[10px] font-bold">
                          {label}
                        </span>
                        <span className="text-xs font-extrabold">#{ord.orderNumber}</span>
                        {ord.isPaid && (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[9px] font-bold">
                            PAID
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-semibold text-[#7b3a41] truncate mt-0.5">
                        {ord.customerName || 'Guest'} • {ord.items.map((it) => `${it.quantity}× ${it.productName}`).join(', ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCompleteReadyOrder(ord)}
                      className="px-2.5 py-1.5 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] text-[10px] font-extrabold shrink-0 cursor-pointer"
                    >
                      {ord.isPaid ? 'Handed Over' : 'Served'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* All Running Orders Panel */}
        {showRunningOrders && (
          <div className="mb-4 p-3.5 rounded-[22px] bg-[#fdfbf7] border border-[#e6d9cc] shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 px-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`w-2 h-2 rounded-full ${displayedRunningOrders.length > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-[#8f5b60]'}`} />
                <h3 className="text-xs font-extrabold text-[#5c040e] uppercase tracking-wider">
                  Running Orders ({displayedRunningOrders.length})
                </h3>
                <div className="inline-flex items-center gap-1 bg-[#f5f0e8] p-0.5 rounded-full border border-[#e6d9cc]">
                  <button
                    type="button"
                    onClick={() => setRunningOrdersFilter('PORTAL')}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors cursor-pointer ${
                      runningOrdersFilter === 'PORTAL'
                        ? 'bg-[#5c040e] text-[#f5f0e8]'
                        : 'text-[#7b3a41] hover:text-[#5c040e]'
                    }`}
                  >
                    Customer Portal ({portalRunningOrders.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRunningOrdersFilter('ALL')}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors cursor-pointer ${
                      runningOrdersFilter === 'ALL'
                        ? 'bg-[#5c040e] text-[#f5f0e8]'
                        : 'text-[#7b3a41] hover:text-[#5c040e]'
                    }`}
                  >
                    All Running ({runningOrders.length})
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs font-extrabold text-[#5c040e] num">
                <span className="px-2.5 py-0.5 rounded-full bg-[#f6e8ea] border border-[#dcb7bc] text-[11px]">
                  Tables Occupied: {tableOccupancy.occupiedCount}/{tableOccupancy.totalTables}
                  {tableOccupancy.occupiedNumbers.length > 0
                    ? ` (${tableOccupancy.occupiedNumbers.join(', ')})`
                    : ''}
                </span>
                <span>Total Running Bill: {formatPrice(runningOrdersGrandTotal)}</span>
              </div>
            </div>

            {displayedRunningOrders.length === 0 ? (
              <div className="py-3 px-4 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc] text-xs text-[#7b3a41] flex items-center justify-between">
                <span>
                  {runningOrdersFilter === 'PORTAL'
                    ? 'No customer portal orders right now. Orders placed from /order/T-1..T-10 will appear here automatically.'
                    : 'No running orders right now. Orders placed from customer QR tables or POS will appear here live.'}
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-48 overflow-y-auto pr-1">
                {displayedRunningOrders.map((ord) => {
                  const totalQty = ord.items.reduce((sum, it) => sum + (it.quantity || 1), 0);
                  const isCurrent = activeOrder?.id === ord.id;
                  const itemsPreview = ord.items.map((it) => `${it.quantity}× ${it.productName}`).join(', ');
                  return (
                    <div
                      key={ord.id}
                      onClick={() => {
                        if (ord.tableNumber || ord.tableId) {
                          setSelectedTableNumber(normalizeTableNumber(ord.tableNumber || ord.tableId) || ord.tableNumber || 'T1');
                          setActiveOrderType('DINE_IN');
                        } else {
                          setActiveOrderType(ord.orderType === 'TAKEAWAY' ? 'TAKEAWAY' : 'DINE_IN');
                        }
                        setSelectedOrderId(ord.id);
                        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                          setIsMobileBillOpen(true);
                        }
                      }}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                        isCurrent
                          ? 'bg-[#f6e8ea] border-[#5c040e] shadow-xs'
                          : 'bg-[#f5f0e8]/80 border-[#e6d9cc] hover:border-[#5c040e]/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-extrabold text-[#5c040e]">#{ord.orderNumber}</span>
                            <span className="px-2 py-0.5 rounded-full bg-[#5c040e] text-[#f5f0e8] text-[10px] font-bold leading-none">
                              {ord.tableNumber
                                ? `Table ${ord.tableNumber}`
                                : ord.orderType === 'COUNTER'
                                ? 'Counter'
                                : ord.orderType}
                            </span>
                            {ord.orderType === 'QR_ORDER' && (
                              <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-bold leading-none">
                                Customer Portal
                              </span>
                            )}
                            {ord.status === 'READY' && (
                              <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-bold leading-none animate-pulse">
                                FOOD READY
                              </span>
                            )}
                            {ord.isPaid && (
                              <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[9px] font-bold leading-none">
                                PAID
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-semibold text-[#7b3a41] truncate mt-0.5">
                            {ord.customerName || 'Walk-in Guest'}
                            {ord.customerPhone ? ` • +91 ${ord.customerPhone}` : ''}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-sm font-extrabold text-[#5c040e] num leading-tight">
                            {formatPrice(ord.finalTotal)}
                          </div>
                          <div className="text-[10px] font-bold text-[#7b3a41] num">
                            {totalQty} {totalQty === 1 ? 'item' : 'items'}
                          </div>
                        </div>
                      </div>

                      <div className="text-[11px] text-[#5c040e]/80 line-clamp-1">
                        {itemsPreview}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#e6d9cc]">
                        <span className="text-[10px] font-bold text-[#7b3a41] uppercase">
                          {ord.status.replace('_', ' ')}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {isOrderPendingAcceptance(ord) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                unlockAudio();
                                restroStore.saveOrder(buildAcceptedOrderUpdate(ord));
                              }}
                              className="px-2.5 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-[#5c040e] text-[10px] font-black leading-none cursor-pointer transition-colors animate-pulse"
                            >
                              Accept
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              restroStore.cancelOrder(ord.id, 'Removed by cashier from Running Orders');
                              if (selectedOrderId === ord.id) setSelectedOrderId(null);
                            }}
                            title="Cancel / remove order"
                            className="p-1 rounded-full text-[#8f5b60] hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          {ord.isPaid ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCompleteReadyOrder(ord);
                              }}
                              className="px-2.5 py-1 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-bold leading-none cursor-pointer transition-colors"
                            >
                              Handed Over
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (ord.tableNumber || ord.tableId) {
                                  setSelectedTableNumber(ord.tableNumber || ord.tableId || 'T1');
                                  setActiveOrderType('DINE_IN');
                                } else {
                                  setActiveOrderType(ord.orderType);
                                }
                                setSelectedOrderId(ord.id);
                                setPaymentOrder(ord);
                                setIsPaymentModalOpen(true);
                              }}
                              className="px-2.5 py-1 rounded-full bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] text-[10px] font-bold leading-none cursor-pointer transition-colors"
                            >
                              Pay &amp; Print
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Category Pill Buttons Strip */}
        <div className="flex gap-2.5 overflow-x-auto pb-2 no-scrollbar mb-4">
          <button
            type="button"
            onClick={() => {
              setSelectedCategoryId('all');
              setSearchQuery('');
            }}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              selectedCategoryId === 'all' && !searchQuery.trim()
                ? 'bg-[#5c040e] text-[#f5f0e8] border border-[#5c040e] shadow-sm'
                : 'bg-[#fdfbf7] text-[#7b3a41] border border-[#e6d9cc] hover:bg-[#efe6da]'
            }`}
          >
            <span>✨</span>
            <span>All Menu ({products.length})</span>
          </button>
          {categories.map((cat) => {
            const isSelected = selectedCategoryId === cat.id && !searchQuery.trim();
            const emoji = categoryIcons[cat.id] || '🍴';
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategoryId(cat.id);
                  setSearchQuery('');
                }}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#5c040e] text-[#f5f0e8] border border-[#5c040e] shadow-sm'
                    : 'bg-[#fdfbf7] text-[#7b3a41] border border-[#e6d9cc] hover:bg-[#efe6da]'
                }`}
              >
                <span>{emoji}</span>
                <span>{cat.name}</span>
              </button>
            );
          })}
        </div>

        {/* Section Title */}
        <div className="flex items-center justify-between mb-4 px-1">
          <h2 className="text-lg font-bold text-[#5c040e] tracking-tight">
            {searchQuery.trim()
              ? `Search Results for "${searchQuery.trim()}"`
              : `Choose ${selectedCategoryId === 'all' ? 'All Menu' : activeCategoryName}`}
          </h2>
          <span className="text-xs text-[#8f5b60] font-medium">
            {filteredProducts.length} {filteredProducts.length === 1 ? 'Item' : 'Items'}
          </span>
        </div>

        {/* Products Grid */}
        <div className="flex-1 lg:overflow-y-auto pr-0 lg:pr-1">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-5 pb-6">
            {filteredProducts.map((prod) => {
              const displayImage = prod.imageUrl || 'https://images.unsplash.com/photo-1571934811356-5cc061b6821f?w=400';
              const availabilityText = stockLookup[prod.id] || 'Freshly Prepared';

              return (
                <div
                  key={prod.id}
                  onClick={() => handleItemClick(prod)}
                  className="relative bg-[#fdfbf7] rounded-[22px] sm:rounded-[28px] p-3 sm:p-5 border border-[#e6d9cc] hover:border-[#5c040e]/40 hover:shadow-md transition-colors transition-shadow cursor-pointer flex flex-col items-center text-center group active:scale-[0.99]"
                >
                  {canEditMenu && (onEditMenuProduct || onRemoveMenuProduct) && (
                    <div className="absolute right-2 top-2 z-10 flex gap-1 sm:right-3 sm:top-3">
                      {onEditMenuProduct && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onEditMenuProduct(prod.id);
                          }}
                          className="inline-flex min-h-9 items-center justify-center gap-1 rounded-full border border-[#dcb7bc] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#5c040e] shadow-sm transition-colors hover:bg-[#f6e8ea] sm:px-3 sm:text-xs"
                          aria-label={`Edit ${prod.name}`}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                      )}
                      {onRemoveMenuProduct && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onRemoveMenuProduct(prod.id);
                          }}
                          className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-full border border-rose-200 bg-white text-rose-700 shadow-sm transition-colors hover:bg-rose-50"
                          aria-label={`Remove ${prod.name} from menu`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  )}
                  {/* Round Dish Food Image */}
                  <div className="w-24 h-24 sm:w-32 sm:h-32 md:w-36 md:h-36 rounded-full overflow-hidden mb-3 sm:mb-4 shadow-sm group-hover:scale-105 transition-transform bg-[#f5f0e8] flex items-center justify-center">
                    <img
                      src={displayImage}
                      alt={prod.name}
                      className="w-full h-full object-cover rounded-full"
                    />
                  </div>

                  {/* Title */}
                  <h3 className="font-bold text-xs sm:text-[15px] text-[#5c040e] leading-snug line-clamp-1 mb-1">
                    {prod.name}
                  </h3>

                  {/* Price */}
                  <div className="text-sm sm:text-base font-extrabold text-[#5c040e] num mb-1">
                    {formatPrice(prod.basePrice)}
                  </div>

                  {/* Availability / Portions Available */}
                  <div className="text-[10px] sm:text-[11px] text-[#8f5b60] font-medium">
                    {availabilityText}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mobile Floating Current Order / Bill Bar */}
      <div className="lg:hidden fixed bottom-[62px] md:bottom-3 inset-x-3 z-30 pointer-events-none">
        <button
          type="button"
          onClick={() => setIsMobileBillOpen(true)}
          className="pointer-events-auto w-full py-3 px-4 rounded-2xl bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] shadow-xl border border-[#f5f0e8]/20 flex items-center justify-between gap-2 text-xs font-bold cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded-full bg-[#f5f0e8] text-[#5c040e] text-[10px] font-black shrink-0">
              {activeOrderType === 'DINE_IN' ? selectedTable?.number || 'T1' : 'TAKE'}
            </span>
            <span className="truncate">
              {currentItems.length > 0
                ? `${currentItems.reduce((acc, it) => acc + it.quantity, 0)} items • View Bill & Pay`
                : 'Open Current Bill / QR Standee'}
            </span>
          </div>
          <span className="text-sm font-extrabold num shrink-0">
            {formatPrice(financials.finalTotal)}
          </span>
        </button>
      </div>

      {/* ============================================================== */}
      {/* RIGHT PANEL: CURRENT ORDERS & RUNNING BILL                     */}
      {/* ============================================================== */}
      <div
        className={`${
          isMobileBillOpen
            ? 'fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center'
            : 'hidden'
        } lg:static lg:inset-auto lg:z-auto lg:bg-transparent lg:backdrop-blur-none lg:flex lg:w-[360px] lg:shrink-0`}
      >
        <div className="w-full lg:w-[360px] max-h-[90dvh] lg:max-h-none lg:h-full bg-[#fdfbf7] rounded-t-[28px] lg:rounded-[32px] border border-[#e6d9cc] flex flex-col shadow-2xl lg:shadow-sm overflow-hidden">
          {/* Header: Current Orders #<orderNumber> | Table <tableNumber> */}
          <div className="p-4 sm:p-6 pb-3">
            <div className="flex items-start justify-between mb-3 sm:mb-4">
              <div>
                <div className="text-xs text-[#8f5b60] font-medium">Current Orders</div>
                <div className="text-lg sm:text-xl font-extrabold text-[#5c040e] mt-0.5 flex items-center gap-2">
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
                      className="p-1 rounded-lg text-[#8f5b60] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  {!activeOrder && draftItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setDraftItems([])}
                      title="Clear draft items"
                      className="p-1 rounded-lg text-[#8f5b60] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="text-right">
                  <div className="text-xs text-[#8f5b60] font-medium">
                    {activeOrderType === 'DINE_IN' ? 'Table' : 'Order Mode'}
                  </div>
                  <div className="text-lg sm:text-xl font-extrabold text-[#5c040e] mt-0.5">
                    {activeOrderType === 'DINE_IN'
                      ? selectedTable?.number || 'T1'
                      : activeOrderType === 'COUNTER'
                      ? 'Counter'
                      : activeOrderType === 'TAKEAWAY'
                      ? 'Take Away'
                      : activeOrderType}
                  </div>
                </div>

                {/* Generate / View Customer Table QR Standee */}
                <button
                  type="button"
                  onClick={() => setIsQRStandeeOpen(true)}
                  title="Generate Customer Table QR Standee & Open Site"
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-[#f6e8ea] hover:bg-[#ebd6d9] text-[#5c040e] border border-[#dcb7bc] flex items-center justify-center shadow-xs transition-transform active:scale-95 cursor-pointer group"
                >
                  <QrCode className="w-4 h-4 sm:w-5 sm:h-5 group-hover:scale-110 transition-transform" />
                </button>

                {/* Optical Scanner right next to Table in Order */}
                <button
                  type="button"
                  onClick={() => setIsScannerModalOpen(true)}
                  title="Scan Table QR Code or Barcode to Order"
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] flex items-center justify-center shadow-xs transition-transform active:scale-95 cursor-pointer group"
                >
                  <Scan className="w-4 h-4 sm:w-5 sm:h-5 group-hover:scale-110 transition-transform text-[#f5f0e8]" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsMobileBillOpen(false)}
                  aria-label="Close bill panel"
                  className="lg:hidden w-9 h-9 rounded-2xl bg-[#f5f0e8] text-[#5c040e] border border-[#e6d9cc] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

          {activeOrder ? (
            <div className="mb-3 px-3 py-2 rounded-xl bg-[#f5f0e8] border border-[#e6d9cc] flex items-center justify-between gap-2 text-[11px]">
              <input
                type="text"
                placeholder="Booked by (Guest Name)"
                value={activeOrder.customerName || ''}
                onChange={(e) => {
                  restroStore.saveOrder({
                    ...activeOrder,
                    customerName: e.target.value,
                    updatedAt: new Date().toISOString(),
                  });
                }}
                className="bg-transparent font-bold text-[#5c040e] placeholder-[#8f5b60] outline-none min-w-0 flex-1"
              />
              {activeOrder.customerPhone && (
                <span className="text-[#7b3a41] font-semibold num shrink-0">
                  +91 {activeOrder.customerPhone}
                </span>
              )}
            </div>
          ) : (
            <div className="mb-3 px-3 py-2 rounded-xl bg-[#f5f0e8] border border-[#e6d9cc] flex items-center justify-between gap-2 text-[11px]">
              <input
                type="text"
                placeholder={
                  activeOrderType === 'DINE_IN'
                    ? `Table ${selectedTable?.number || 'T1'} Guest / Booking Name (optional)`
                    : 'Customer Name (optional)'
                }
                value={draftGuestName}
                onChange={(e) => setDraftGuestName(e.target.value)}
                className="bg-transparent font-bold text-[#5c040e] placeholder-[#8f5b60] outline-none min-w-0 flex-1"
              />
            </div>
          )}

          {/* Dine In / Counter / Take Away Segmented Pills */}
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#f5f0e8] rounded-full">
            <button
              type="button"
              onClick={() => {
                setActiveOrderType('DINE_IN');
                setSelectedOrderId(null);
              }}
              className={`py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                activeOrderType === 'DINE_IN'
                  ? 'bg-[#5c040e] text-white shadow-sm'
                  : 'text-[#7b3a41] hover:text-[#5c040e]'
              }`}
            >
              Dine In
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveOrderType('COUNTER');
                setSelectedOrderId(null);
              }}
              className={`py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                activeOrderType === 'COUNTER'
                  ? 'bg-[#5c040e] text-white shadow-sm'
                  : 'text-[#7b3a41] hover:text-[#5c040e]'
              }`}
            >
              Counter
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveOrderType('TAKEAWAY');
                setSelectedOrderId(null);
              }}
              className={`py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                activeOrderType === 'TAKEAWAY'
                  ? 'bg-[#5c040e] text-white shadow-sm'
                  : 'text-[#7b3a41] hover:text-[#5c040e]'
              }`}
            >
              Take Away
            </button>
          </div>
        </div>

        {/* Order Items List with Thumbnail, Modifiers, Price, (-) qty (+), and Delete Trash button */}
        <div className="flex-1 overflow-y-auto px-6 py-2 space-y-4">
          {currentItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-[#8f5b60] py-12">
              <div className="w-12 h-12 rounded-full bg-[#f5f0e8] flex items-center justify-center mb-2 text-[#8f5b60]">
                🍽️
              </div>
              <div className="text-xs font-semibold text-[#7b3a41]">No items in current order</div>
              <div className="text-[11px] text-[#8f5b60]">Tap items on the left to add</div>
            </div>
          ) : (
            currentItems.map((item, idx) => {
              const itemImg = products.find((p) => p.id === item.productId)?.imageUrl || 'https://images.unsplash.com/photo-1571934811356-5cc061b6821f?w=100';

              return (
                <div key={`${item.id}-${idx}`} className="flex items-center justify-between gap-3 group">
                  {/* Circular Item Thumbnail */}
                  <div className="w-12 h-12 rounded-full overflow-hidden bg-[#f5f0e8] shrink-0 border border-[#efe6da]">
                    <img src={itemImg} alt={item.productName} className="w-full h-full object-cover rounded-full" />
                  </div>

                  {/* Item Info & Modifiers */}
                  <div className="flex-1 min-w-0">
                    <h4 className="font-bold text-xs text-[#5c040e] truncate">
                      {item.productName}
                    </h4>

                    {/* Modifiers & Notes */}
                    <div className="text-[11px] text-[#8f5b60] space-y-0.5 mt-0.5 leading-tight">
                      {item.variantName && <div>Portion: {item.variantName}</div>}
                      {(item.selectedModifiers || []).map((m) => (
                        <div key={m.optionId}>{m.name.includes('Crust') ? `Crust : ${m.name}` : `Extras : ${m.name}`}</div>
                      ))}
                      {item.notes && <div className="text-[#8f5b60]">Note : {item.notes}</div>}
                    </div>

                    <div className="text-xs font-bold text-[#5c040e] num mt-1">
                      {formatPrice(item.unitPrice)}
                    </div>
                  </div>

                  {/* Quantity Controller: (-) qty (+) with Trash and Edit icons */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleUpdateQuantity(idx, -1)}
                      title="Decrease quantity (removes if 0)"
                      className="w-5 h-5 rounded-full bg-[#f5f0e8] hover:bg-[#e6d9cc] flex items-center justify-center text-[#7b3a41] text-xs font-bold cursor-pointer transition-colors"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-5 text-center text-xs font-bold text-[#5c040e] num">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUpdateQuantity(idx, 1)}
                      title="Increase quantity"
                      className="w-5 h-5 rounded-full bg-[#f5f0e8] hover:bg-[#e6d9cc] flex items-center justify-center text-[#7b3a41] text-xs font-bold cursor-pointer transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      title="Remove item from order"
                      className="p-1 text-[#8f5b60] hover:text-rose-600 transition-colors ml-0.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleItemClick(products.find((p) => p.id === item.productId) || products[0])}
                      title="Customize item"
                      className="p-1 text-[#8f5b60] hover:text-[#5c040e] transition-colors cursor-pointer"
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
        <div className="p-4 sm:p-6 border-t border-[#efe6da] bg-[#fdfbf7] space-y-2 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:pb-6">
          <div className="flex justify-between text-xs text-[#7b3a41]">
            <span>Items ({currentItems.reduce((acc, it) => acc + it.quantity, 0)})</span>
            <span className="font-semibold text-[#5c040e] num">{formatPrice(financials.subtotal)}</span>
          </div>

          <div className="flex justify-between text-xs text-[#7b3a41]">
            <span>GST (CGST + SGST)</span>
            <span className="font-semibold text-[#5c040e] num">{formatPrice(financials.totalTax)}</span>
          </div>

          {financials.serviceCharge > 0 && (
            <div className="flex justify-between text-xs text-[#7b3a41]">
              <span>Service Charge</span>
              <span className="font-semibold text-[#5c040e] num">{formatPrice(financials.serviceCharge)}</span>
            </div>
          )}

          {financials.roundOff !== 0 && (
            <div className="flex justify-between text-xs text-[#7b3a41]">
              <span>Round Off</span>
              <span className="font-semibold text-[#5c040e] num">{formatPrice(financials.roundOff)}</span>
            </div>
          )}

          <div className="flex justify-between text-base font-bold text-[#5c040e] pt-1 border-t border-[#efe6da]">
            <span>Total</span>
            <span className="text-lg text-[#5c040e] num font-extrabold">{formatPrice(financials.finalTotal)}</span>
          </div>

          {/* Action Buttons */}
          <div className="pt-3 flex gap-2">
            <button
              type="button"
              onClick={handlePlaceOrderToKitchen}
              disabled={currentItems.length === 0}
              className="px-3.5 py-3.5 rounded-2xl bg-[#f6e8ea] hover:bg-[#ebd6d9] border border-[#dcb7bc] disabled:opacity-40 text-[#5c040e] font-extrabold text-xs transition-colors cursor-pointer shrink-0 flex items-center gap-1.5"
            >
              <Send className="w-4 h-4" />
              <span>{activeOrder ? 'Send KOT' : 'Place Order'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                let targetOrder: Order | null = activeOrder;
                if (!targetOrder && currentItems.length > 0) {
                  targetOrder = handleFireKOT();
                }
                if (targetOrder) {
                  setIsMobileBillOpen(false);
                  setPaymentOrder(targetOrder);
                  setIsPaymentModalOpen(true);
                }
              }}
              disabled={currentItems.length === 0}
              className="flex-1 py-3.5 rounded-2xl bg-[#5c040e] hover:bg-[#42030a] disabled:opacity-40 text-white font-bold text-xs shadow-sm transition-colors text-center cursor-pointer flex items-center justify-center gap-2"
            >
              <Printer className="w-4 h-4" />
              <span>Pay &amp; Print Bill</span>
            </button>
          </div>
        </div>
        </div>
      </div>

      {/* Product Customization / Modifiers Modal */}
      {customizingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 space-y-4 shadow-xl border border-[#e6d9cc]">
            <div>
              <h3 className="font-bold text-base text-[#5c040e]">{customizingProduct.name}</h3>
              <p className="text-xs text-[#7b3a41]">{customizingProduct.description}</p>
            </div>

            {/* Variants */}
            {customizingProduct.variants && customizingProduct.variants.length > 0 && (
              <div>
                <label className="text-xs font-semibold text-[#5c040e] block mb-2">
                  Select Portion
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {customizingProduct.variants.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => setSelectedVariant(v)}
                      className={`p-3 rounded-2xl border text-left text-xs font-semibold transition-colors ${
                        selectedVariant?.id === v.id
                          ? 'bg-[#f6e8ea] text-[#5c040e] border-[#5c040e]'
                          : 'bg-[#f5f0e8] text-[#5c040e] border-[#e6d9cc]'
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
                <label className="text-xs font-semibold text-[#5c040e] block mb-2">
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
                            ? 'bg-[#f6e8ea] border-[#5c040e] text-[#5c040e] font-bold'
                            : 'bg-[#f5f0e8] border-[#e6d9cc] text-[#5c040e]'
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
              <label className="text-xs font-semibold text-[#5c040e] block mb-1">
                Kitchen Instructions
              </label>
              <input
                type="text"
                placeholder="e.g. Less spicy, extra sauce"
                value={itemNote}
                onChange={(e) => setItemNote(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f0e8] border border-[#e6d9cc] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setCustomizingProduct(null)}
                className="flex-1 py-2.5 rounded-xl bg-[#efe6da] text-[#7b3a41] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmCustomization}
                className="flex-1 py-2.5 rounded-xl bg-[#5c040e] text-white text-xs font-bold shadow-sm"
              >
                Add to Bill
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment Settlement Modal */}
      {(paymentOrder || activeOrder) && (
        <PaymentModal
          isOpen={isPaymentModalOpen}
          onClose={() => {
            setIsPaymentModalOpen(false);
            setPaymentOrder(null);
          }}
          order={paymentOrder || activeOrder}
          onPaymentSuccess={(settledOrder) => {
            setDraftItems([]);
            setPaymentOrder(null);
            setSelectedOrderId(null);
            if (settledOrder.status === 'KITCHEN_PREPARING' || settledOrder.status === 'PLACED') {
              setRunningOrdersFilter('ALL');
              setShowRunningOrders(true);
            }
            setSettledOrderForPrint(settledOrder);
            setPrintType('INVOICE');
            setAutoPrintOnOpen(true);
            setIsPrintModalOpen(true);
          }}
        />
      )}

      {/* Print Preview Modal */}
      <PrintPreviewModal
        isOpen={isPrintModalOpen}
        onClose={() => {
          setIsPrintModalOpen(false);
          setAutoPrintOnOpen(false);
          setSettledOrderForPrint(null);
        }}
        order={settledOrderForPrint || activeOrder || undefined}
        type={printType}
        autoPrint={autoPrintOnOpen}
      />

      {/* Table & Barcode Optical Scanner Modal */}
      <TableScannerModal
        isOpen={isScannerModalOpen}
        onClose={() => setIsScannerModalOpen(false)}
        onSelectTable={(table) => {
          setSelectedTableNumber(table.number);
          setSelectedOrderId(null);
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

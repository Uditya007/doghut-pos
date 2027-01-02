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
  Check,
  Phone,
  User,
  KeyRound,
  MessageCircle
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';
import { Product, OrderItem, Order, Table } from '@/types';
import { calculateOrderFinancials } from '@/lib/financial-engine';
import { buildFallbackTable, normalizeTableNumber, resolveTableFromParam } from '@/lib/table-utils';
import { playOrderBellSound, unlockAudio } from '@/lib/hardware/sound-effects';

const GUEST_STORAGE_KEY = 'doghut_guest_profile_v1';

interface CustomerTableOrderClientProps {
  tableId: string;
}

export default function CustomerTableOrderClient({ tableId }: CustomerTableOrderClientProps) {
  const [isMounted, setIsMounted] = useState(false);
  const [showIntro, setShowIntro] = useState(true);
  const [isIntroFading, setIsIntroFading] = useState(false);
  const tableParam = decodeURIComponent(tableId).toUpperCase();

  const { tables, products, categories, outlets, currentOutletId, orders } = useRestroStore();
  const currentOutlet = outlets.find((o) => o.id === currentOutletId) || outlets[0];

  // Guest Check-In & Mobile OTP State
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [isGuestVerified, setIsGuestVerified] = useState(false);
  const [isCheckInOpen, setIsCheckInOpen] = useState(false);
  const [otpStep, setOtpStep] = useState<'DETAILS' | 'OTP'>('DETAILS');
  const [otpCode, setOtpCode] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [demoOtpHint, setDemoOtpHint] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [isOtpLoading, setIsOtpLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    setIsMounted(true);

    try {
      const savedGuest = localStorage.getItem(GUEST_STORAGE_KEY);
      if (savedGuest) {
        const parsed = JSON.parse(savedGuest);
        if (parsed?.name && parsed?.phone && /^\d{10}$/.test(String(parsed.phone))) {
          setCustomerName(String(parsed.name));
          setCustomerPhone(String(parsed.phone));
          setIsGuestVerified(true);
          setIsCheckInOpen(false);
        } else {
          setIsCheckInOpen(true);
        }
      } else {
        setIsCheckInOpen(true);
      }
    } catch {
      setIsCheckInOpen(true);
    }

    const fadeTimer = setTimeout(() => setIsIntroFading(true), 1750);
    const hideTimer = setTimeout(() => setShowIntro(false), 2150);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleSkipIntro = () => {
    setIsIntroFading(true);
    setTimeout(() => setShowIntro(false), 250);
  };

  // Resolve Table strictly (handles "T-1", "T1", "1", "Table-2", "TBL-01")
  const currentTable: Table = useMemo(() => {
    return (
      resolveTableFromParam(tables, tableParam) ||
      buildFallbackTable(tableParam, currentOutletId)
    );
  }, [tables, tableParam, currentOutletId]);

  const canonicalTableNumber = normalizeTableNumber(currentTable.number) || currentTable.number;
  const displayTableNumber = canonicalTableNumber.replace(/^T(\d+)$/i, 'T-$1');

  // Cart & UI State
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(null);
  const [selectedModifiers, setSelectedModifiers] = useState<Array<{ groupId: string; optionId: string; name: string; price: number }>>([]);
  const [itemNote, setItemNote] = useState('');
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [readyAlertOrder, setReadyAlertOrder] = useState<Order | null>(null);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [orderSubmitError, setOrderSubmitError] = useState<string | null>(null);
  const [callWaiterSent, setCallWaiterSent] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const orderStorageKey = `doghut_active_order_${canonicalTableNumber}`;

  // Restore active order for this table and poll server every 2s for live Kitchen updates
  useEffect(() => {
    try {
      const saved = localStorage.getItem(orderStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as Order;
        if (parsed?.id && parsed.status !== 'COMPLETED' && parsed.status !== 'CANCELLED' && parsed.status !== 'PAID') {
          setPlacedOrder(parsed);
        }
      }
    } catch {}
  }, [orderStorageKey]);

  // Continuously sync live menu (added/edited/out-of-stock/removed items) from POS server
  useEffect(() => {
    let isCancelled = false;

    const syncLiveMenu = async () => {
      try {
        const res = await fetch(`/api/orders?ts=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok || isCancelled) return;
        const data = await res.json();
        if (isCancelled) return;
        if (Array.isArray(data.products)) {
          restroStore.applyServerMenu(data.products, data.categories, data.menuUpdatedAt);
        }
      } catch {}
    };

    syncLiveMenu();
    const timer = setInterval(syncLiveMenu, 2500);
    window.addEventListener('focus', syncLiveMenu);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel('restroflow_realtime_sync');
        bc.onmessage = (evt) => {
          if (evt.data?.type === 'MENU_UPDATED') {
            syncLiveMenu();
          }
        };
      } catch {}
    }

    return () => {
      isCancelled = true;
      clearInterval(timer);
      window.removeEventListener('focus', syncLiveMenu);
      bc?.close();
    };
  }, []);

  useEffect(() => {
    if (!placedOrder?.id) return;
    if (placedOrder.status === 'COMPLETED' || placedOrder.status === 'CANCELLED' || placedOrder.status === 'PAID') {
      return;
    }

    let isCancelled = false;
    const pollOrderStatus = async () => {
      try {
        const res = await fetch(`/api/orders?ts=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok || isCancelled) return;
        const data = await res.json();
        if (!Array.isArray(data.orders) || isCancelled) return;

        const latest: Order | undefined = data.orders.find((o: Order) => o.id === placedOrder.id);
        if (!latest) return;

        if (latest.status !== placedOrder.status || latest.updatedAt !== placedOrder.updatedAt) {
          if (placedOrder.status !== 'READY' && latest.status === 'READY') {
            playOrderBellSound();
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
              navigator.vibrate([250, 120, 250]);
            }
            setReadyAlertOrder(latest);
          }

          setPlacedOrder(latest);
          try {
            if (latest.status === 'COMPLETED' || latest.status === 'CANCELLED' || latest.status === 'PAID') {
              localStorage.removeItem(orderStorageKey);
            } else {
              localStorage.setItem(orderStorageKey, JSON.stringify(latest));
            }
          } catch {}
        }
      } catch {}
    };

    pollOrderStatus();
    const interval = setInterval(pollOrderStatus, 2000);
    return () => {
      isCancelled = true;
      clearInterval(interval);
    };
  }, [placedOrder?.id, placedOrder?.status, placedOrder?.updatedAt, orderStorageKey]);

  const cartFinancials = useMemo(
    () =>
      calculateOrderFinancials({
        items: cart,
        outlet: currentOutlet,
        orderType: 'DINE_IN',
      }),
    [cart, currentOutlet]
  );

  const availableCategories = useMemo(
    () => categories.filter((c) => products.some((p) => p.categoryId === c.id && p.isAvailable)),
    [categories, products]
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredProducts = products.filter((p) => {
    const matchCat = normalizedSearch ? true : selectedCategory === 'all' || p.categoryId === selectedCategory;
    const matchSearch =
      !normalizedSearch ||
      p.name.toLowerCase().includes(normalizedSearch) ||
      (p.description || '').toLowerCase().includes(normalizedSearch);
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
                taxAmount: it.unitPrice * (it.quantity + 1) * ((it.gstRate || 10) / 100),
                total: it.unitPrice * (it.quantity + 1) * (1 + (it.gstRate || 10) / 100),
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
              taxAmount: it.unitPrice * newQty * ((it.gstRate || 10) / 100),
              total: it.unitPrice * newQty * (1 + (it.gstRate || 10) / 100),
            }
          : it
      );
    });
  };

  const handleUpdateCartItemQty = (cartItemId: string, delta: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();

    setCart((prev) =>
      prev.flatMap((it) => {
        if (it.id !== cartItemId) return [it];
        const newQty = it.quantity + delta;
        if (newQty <= 0) return [];
        return [
          {
            ...it,
            quantity: newQty,
            subtotal: it.unitPrice * newQty,
            taxAmount: it.unitPrice * newQty * ((it.gstRate || 10) / 100),
            total: it.unitPrice * newQty * (1 + (it.gstRate || 10) / 100),
          },
        ];
      })
    );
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

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setOtpError(null);

    const trimmedName = customerName.trim();
    const cleanedPhone = customerPhone.replace(/\D/g, '').slice(-10);

    if (trimmedName.length < 2) {
      setOtpError('Please enter your full name.');
      return;
    }
    if (!/^\d{10}$/.test(cleanedPhone)) {
      setOtpError('Please enter a valid 10-digit mobile number.');
      return;
    }

    setCustomerPhone(cleanedPhone);
    setIsOtpLoading(true);
    try {
      const res = await fetch('/api/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'SEND', phone: cleanedPhone }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setOtpError(data.error || 'Could not send OTP. Please try again.');
        return;
      }
      setChallengeToken(data.challengeToken || '');
      setDemoOtpHint(data.demoOtp ? String(data.demoOtp) : null);
      setOtpCode('');
      setOtpStep('OTP');
      setResendCooldown(30);
    } catch {
      setOtpError('Network error while sending OTP.');
    } finally {
      setIsOtpLoading(false);
    }
  };

  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setOtpError(null);

    const trimmedOtp = otpCode.trim();
    if (!/^\d{4}$/.test(trimmedOtp)) {
      setOtpError('Enter the 4-digit OTP.');
      return;
    }

    setIsOtpLoading(true);
    try {
      const res = await fetch('/api/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'VERIFY',
          phone: customerPhone,
          otp: trimmedOtp,
          challengeToken,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setOtpError(data.error || 'Invalid OTP. Please try again.');
        return;
      }

      const trimmedName = customerName.trim();
      setCustomerName(trimmedName);
      setIsGuestVerified(true);
      setIsCheckInOpen(false);
      setDemoOtpHint(null);
      try {
        localStorage.setItem(
          GUEST_STORAGE_KEY,
          JSON.stringify({ name: trimmedName, phone: customerPhone, verifiedAt: new Date().toISOString() })
        );
      } catch {}
    } catch {
      setOtpError('Network error while verifying OTP.');
    } finally {
      setIsOtpLoading(false);
    }
  };

  const handleSwitchGuest = () => {
    setOtpStep('DETAILS');
    setOtpCode('');
    setOtpError(null);
    setDemoOtpHint(null);
    setIsGuestVerified(false);
    setIsCartOpen(false);
    setIsCheckInOpen(true);
    try {
      localStorage.removeItem(GUEST_STORAGE_KEY);
    } catch {}
  };

  const handlePlaceOrder = async () => {
    if (cart.length === 0 || isSubmittingOrder) return;

    if (!isGuestVerified || !customerName.trim() || !/^\d{10}$/.test(customerPhone)) {
      setIsCartOpen(false);
      setOtpStep('DETAILS');
      setOtpError('Please verify your name and WhatsApp OTP before placing the order.');
      setIsCheckInOpen(true);
      return;
    }

    unlockAudio();
    setOrderSubmitError(null);
    setIsSubmittingOrder(true);

    const financials = cartFinancials;
    const newOrderNumber = `QR-${Date.now().toString().slice(-4)}`;

    const newOrder: Order = {
      id: `ord-qr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      outletId: currentOutletId,
      orderNumber: newOrderNumber,
      orderType: 'QR_ORDER',
      status: 'PLACED',
      tableId: currentTable.id,
      tableNumber: currentTable.number,
      customerName: customerName.trim(),
      customerPhone,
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

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'PLACE_ORDER', order: newOrder }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || 'Could not reach POS server.');
      }

      // Save into local reactive store so same-device POS tab also updates immediately
      restroStore.saveOrder(newOrder, { fromServer: true });
      const kot = restroStore.fireKOT(newOrder.id, undefined, { keepPlaced: true });
      const updatedWithKot: Order = {
        ...newOrder,
        status: 'PLACED',
        kots: [kot],
        updatedAt: new Date().toISOString(),
      };

      setPlacedOrder(updatedWithKot);
      setReadyAlertOrder(null);
      try {
        localStorage.setItem(orderStorageKey, JSON.stringify(updatedWithKot));
        if (typeof BroadcastChannel !== 'undefined') {
          const bc = new BroadcastChannel('restroflow_realtime_sync');
          bc.postMessage({ type: 'ORDER_PLACED', orderId: newOrder.id });
          bc.close();
        }
      } catch {}
      setCart([]);
      setIsCartOpen(false);
    } catch (err: any) {
      setOrderSubmitError(err?.message || 'Failed to send order to POS. Please try again.');
    } finally {
      setIsSubmittingOrder(false);
    }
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

  const selectedCategoryName =
    selectedCategory === 'all'
      ? 'Menu'
      : availableCategories.find((c) => c.id === selectedCategory)?.name || 'Menu';

  const customizeModifierTotal = selectedModifiers.reduce((sum, m) => sum + m.price, 0);
  const customizeTotalPrice = customizingProduct ? customizingProduct.basePrice + customizeModifierTotal : 0;

  return (
    <div className="min-h-dvh bg-[#f5f0e8] text-[#5c040e] flex flex-col font-sans pb-28">
      {/* Top Customer App Bar — दोghut Brand Maroon */}
      <header className="sticky top-0 z-30 bg-[#5c040e] border-b border-[#f5f0e8]/15 px-3.5 sm:px-4 py-2.5 shadow-md">
        <div className="max-w-md mx-auto flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <img
              src="/doghut-logo-transparent.png"
              alt="दोghut"
              className="h-8 sm:h-9 w-auto object-contain shrink-0 drop-shadow"
            />
            <div className="min-w-0 flex-1">
              <h1 className="text-[13px] sm:text-sm font-bold text-[#f5f0e8] leading-tight truncate">
                {currentOutlet.name}
              </h1>
              <div className="flex items-center gap-1.5 mt-1 min-w-0">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#f5f0e8] text-[#5c040e] font-black text-[10px] leading-none tracking-wide whitespace-nowrap shrink-0">
                  TABLE {displayTableNumber}
                </span>
                <span className="text-[11px] leading-none text-[#f5f0e8]/80 whitespace-nowrap truncate">
                  • Dine-In Menu
                </span>
              </div>
            </div>
          </div>

          {/* Waiter Button */}
          <button
            type="button"
            onClick={handleCallWaiter}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[34px] rounded-full text-xs font-bold leading-none transition-all shadow-xs touch-manipulation cursor-pointer active:scale-95 whitespace-nowrap shrink-0 ${
              callWaiterSent
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                : 'bg-[#f5f0e8]/15 hover:bg-[#f5f0e8]/25 text-[#f5f0e8] border border-[#f5f0e8]/25'
            }`}
          >
            <Bell className={`w-3.5 h-3.5 shrink-0 ${callWaiterSent ? 'text-emerald-300' : 'text-amber-300'}`} />
            <span>{callWaiterSent ? 'Called' : 'Call Waiter'}</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-md mx-auto w-full px-3.5 sm:px-4 pt-3.5 flex-1 space-y-3.5">
        {/* Waiter Notification Feedback Banner */}
        {callWaiterSent && (
          <div className="p-3 rounded-2xl bg-[#fdfbf7] border border-[#5c040e]/25 text-[#5c040e] flex items-center justify-between gap-2.5 text-xs font-semibold shadow-xs animate-in slide-in-from-top-2 duration-200">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Bell className="w-4 h-4 text-[#5c040e] shrink-0" />
              <span className="leading-snug">Waiter notified for Table {displayTableNumber}! Staff is on the way.</span>
            </div>
            <button
              type="button"
              onClick={() => setCallWaiterSent(false)}
              aria-label="Dismiss waiter notification"
              className="text-[#5c040e]/70 hover:text-[#5c040e] p-1 shrink-0 touch-manipulation cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Ready Notification Popup Card when Kitchen finishes order */}
        {readyAlertOrder && (
          <div className="p-4 rounded-2xl bg-emerald-600 text-white border-2 border-emerald-200 shadow-lg flex items-start justify-between gap-3 animate-in slide-in-from-top-3 duration-300">
            <div className="flex items-start gap-2.5 min-w-0">
              <Sparkles className="w-5 h-5 text-amber-200 shrink-0 mt-0.5 animate-pulse" />
              <div className="min-w-0">
                <div className="text-sm font-black">Your Order Is Ready!</div>
                <p className="text-xs text-emerald-50 mt-0.5 leading-snug">
                  Order #{readyAlertOrder.orderNumber} for Table {displayTableNumber} is freshly prepared and on its way to you.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReadyAlertOrder(null)}
              aria-label="Dismiss ready notification"
              className="p-1 rounded-full hover:bg-emerald-500 text-white shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Placed Order Live Tracker Banner */}
        {placedOrder && (
          <div className="p-3.5 sm:p-4 rounded-2xl bg-[#5c040e] border border-[#f5f0e8]/20 text-[#f5f0e8] space-y-2.5 shadow-md animate-in slide-in-from-top-4 duration-300">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2
                  className={`w-5 h-5 shrink-0 ${
                    placedOrder.status === 'READY' || placedOrder.status === 'SERVED'
                      ? 'text-emerald-300'
                      : 'text-amber-300'
                  }`}
                />
                <span className="font-bold text-sm truncate">Order #{placedOrder.orderNumber}</span>
              </div>
              <span
                className={`text-[11px] leading-none px-2.5 py-1 rounded-full font-bold whitespace-nowrap shrink-0 ${
                  placedOrder.status === 'READY'
                    ? 'bg-emerald-400 text-[#052e16]'
                    : placedOrder.status === 'SERVED' || placedOrder.status === 'COMPLETED'
                    ? 'bg-emerald-200 text-[#052e16]'
                    : 'bg-[#f5f0e8] text-[#5c040e]'
                }`}
              >
                {placedOrder.status === 'READY'
                  ? '✨ Ready to Serve!'
                  : placedOrder.status === 'SERVED'
                  ? 'Served'
                  : placedOrder.status === 'COMPLETED' || placedOrder.status === 'PAID'
                  ? 'Paid & Completed'
                  : placedOrder.status === 'KITCHEN_PREPARING'
                  ? 'Preparing in Kitchen'
                  : 'Order Received'}
              </span>
            </div>

            {/* 3-Step Live Kitchen Progress */}
            {placedOrder.status !== 'CANCELLED' && (
              <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold text-center">
                <div className="py-1 px-1.5 rounded-lg bg-[#f5f0e8]/20 text-[#f5f0e8]">
                  1. Received
                </div>
                <div
                  className={`py-1 px-1.5 rounded-lg ${
                    placedOrder.status === 'KITCHEN_PREPARING' ||
                    placedOrder.status === 'READY' ||
                    placedOrder.status === 'SERVED' ||
                    placedOrder.status === 'COMPLETED'
                      ? 'bg-amber-300 text-[#5c040e]'
                      : 'bg-[#f5f0e8]/10 text-[#f5f0e8]/60'
                  }`}
                >
                  2. Preparing
                </div>
                <div
                  className={`py-1 px-1.5 rounded-lg ${
                    placedOrder.status === 'READY' ||
                    placedOrder.status === 'SERVED' ||
                    placedOrder.status === 'COMPLETED'
                      ? 'bg-emerald-400 text-[#052e16]'
                      : 'bg-[#f5f0e8]/10 text-[#f5f0e8]/60'
                  }`}
                >
                  3. Ready
                </div>
              </div>
            )}

            <p className="text-xs text-[#f5f0e8]/85 leading-relaxed">
              {placedOrder.status === 'READY'
                ? `Your order is ready! Freshly prepared for Table ${displayTableNumber}.`
                : placedOrder.status === 'SERVED'
                ? `Enjoy your order at Table ${displayTableNumber}!`
                : `Your order was received on Table ${displayTableNumber} and sent to the kitchen. This page updates automatically when ready.`}
            </p>
            <div className="flex items-center justify-between text-xs font-semibold pt-2 border-t border-[#f5f0e8]/15 tabular-nums">
              <span>{placedOrder.items.length} items ordered</span>
              <span className="text-amber-300 font-bold">₹{placedOrder.finalTotal.toFixed(2)}</span>
            </div>
          </div>
        )}

        {/* Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#5c040e]/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search dum tea, coffee, benne dosa, rabdi bun..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-9 py-2.5 min-h-[42px] rounded-2xl bg-[#fdfbf7] border border-[#5c040e]/15 text-sm sm:text-xs text-[#5c040e] placeholder-[#5c040e]/45 outline-none focus:border-[#5c040e] shadow-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#5c040e]/50 hover:text-[#5c040e] touch-manipulation cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Category Pills Strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar -mx-3.5 px-3.5 sm:-mx-4 sm:px-4">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3.5 py-2 rounded-full text-xs font-bold leading-none whitespace-nowrap shrink-0 transition-all shadow-xs touch-manipulation cursor-pointer active:scale-95 ${
              selectedCategory === 'all' && !normalizedSearch
                ? 'bg-[#5c040e] text-[#f5f0e8]'
                : 'bg-[#fdfbf7] text-[#5c040e]/75 border border-[#5c040e]/15 hover:text-[#5c040e]'
            }`}
          >
            All Menu
          </button>
          {availableCategories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setSelectedCategory(c.id);
                setSearchQuery('');
              }}
              className={`px-3.5 py-2 rounded-full text-xs font-bold leading-none whitespace-nowrap shrink-0 transition-all shadow-xs touch-manipulation cursor-pointer active:scale-95 ${
                selectedCategory === c.id && !normalizedSearch
                  ? 'bg-[#5c040e] text-[#f5f0e8]'
                  : 'bg-[#fdfbf7] text-[#5c040e]/75 border border-[#5c040e]/15 hover:text-[#5c040e]'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        {/* Section Heading */}
        <div className="flex items-center justify-between gap-2 text-xs px-0.5">
          <span className="font-bold text-[#5c040e] truncate">
            {normalizedSearch ? `Results for "${searchQuery.trim()}"` : `Choose ${selectedCategoryName}`}
          </span>
          <span className="text-[#5c040e]/65 whitespace-nowrap shrink-0 tabular-nums">
            {filteredProducts.length} {filteredProducts.length === 1 ? 'item' : 'items'} available
          </span>
        </div>

        {/* Product List Cards */}
        {filteredProducts.length === 0 ? (
          <div className="p-6 rounded-[20px] bg-[#fdfbf7] border border-[#5c040e]/15 text-center space-y-2.5 shadow-xs">
            <UtensilsCrossed className="w-7 h-7 text-[#5c040e]/40 mx-auto" />
            <div className="text-sm font-bold text-[#5c040e]">No matching dishes found</div>
            <p className="text-xs text-[#5c040e]/65">
              Try a different search term or browse all available menu items.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
              }}
              className="inline-flex items-center justify-center px-4 py-2 rounded-full bg-[#5c040e] text-[#f5f0e8] text-xs font-bold touch-manipulation cursor-pointer"
            >
              Show Full Menu
            </button>
          </div>
        ) : (
          <div className="space-y-2.5 sm:space-y-3">
            {filteredProducts.map((prod) => {
              const inCartCount = cart
                .filter((it) => it.productId === prod.id)
                .reduce((sum, it) => sum + it.quantity, 0);

              const hasModifiers = prod.modifierGroups && prod.modifierGroups.length > 0;

              return (
                <div
                  key={prod.id}
                  onClick={() => handleOpenCustomize(prod)}
                  className="p-3 sm:p-3.5 rounded-[20px] bg-[#fdfbf7] border border-[#5c040e]/15 shadow-xs flex items-center gap-3 hover:border-[#5c040e]/40 transition-colors cursor-pointer"
                >
                  {/* Circular Dish Image */}
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden bg-[#f5f0e8] shrink-0 border border-[#5c040e]/10 shadow-xs flex items-center justify-center">
                    {prod.imageUrl ? (
                      <img
                        src={prod.imageUrl}
                        alt={prod.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <UtensilsCrossed className="w-6 h-6 text-[#5c040e]/45" />
                    )}
                  </div>

                  {/* Details */}
                  <div className="flex-1 min-w-0 flex flex-col justify-center">
                    <h3 className="font-bold text-sm text-[#5c040e] leading-snug truncate">{prod.name}</h3>
                    <p className="text-xs sm:text-[11px] text-[#5c040e]/65 line-clamp-2 mt-0.5 leading-snug">
                      {prod.description}
                    </p>
                    <div className="flex items-center flex-wrap gap-1.5 mt-1.5">
                      <span className="text-sm font-extrabold text-[#5c040e] tabular-nums leading-none">
                        ₹{prod.basePrice.toFixed(0)}
                      </span>
                      {hasModifiers && (
                        <span className="inline-flex items-center text-[10px] leading-none text-[#5c040e] font-semibold bg-[#f5f0e8] px-2 py-1 rounded-full border border-[#5c040e]/20">
                          Customize
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Add / Quantity Buttons */}
                  <div className="shrink-0 flex items-center" onClick={(e) => e.stopPropagation()}>
                    {inCartCount === 0 ? (
                      <button
                        type="button"
                        onClick={(e) => handleDirectAdd(prod, e)}
                        className="min-h-[34px] px-3.5 py-1.5 rounded-full bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] text-xs font-bold leading-none transition-all shadow-xs inline-flex items-center justify-center gap-1 whitespace-nowrap touch-manipulation cursor-pointer active:scale-95"
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>Add</span>
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 bg-[#f5f0e8] p-1 rounded-full border border-[#5c040e]/25 shadow-xs">
                        <button
                          type="button"
                          onClick={(e) => handleUpdateQty(prod.id, -1, e)}
                          aria-label={`Decrease quantity of ${prod.name}`}
                          className="w-7 h-7 rounded-full bg-white text-[#5c040e] flex items-center justify-center font-bold text-xs leading-none shadow-xs touch-manipulation cursor-pointer active:scale-90"
                        >
                          -
                        </button>
                        <span className="text-xs font-extrabold text-[#5c040e] min-w-5 text-center tabular-nums">
                          {inCartCount}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleDirectAdd(prod, e)}
                          aria-label={`Increase quantity of ${prod.name}`}
                          className="w-7 h-7 rounded-full bg-[#5c040e] text-[#f5f0e8] flex items-center justify-center font-bold text-xs leading-none shadow-xs touch-manipulation cursor-pointer active:scale-90"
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
        )}
      </main>

      {/* Floating Sticky Bottom Cart Pill (when cart has items) */}
      {cart.length > 0 && (
        <div className="fixed bottom-3 sm:bottom-4 inset-x-0 z-40 px-3.5 sm:px-4 pointer-events-none pb-[env(safe-area-inset-bottom)] animate-in slide-in-from-bottom-4 duration-200">
          <div className="max-w-md mx-auto pointer-events-auto">
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="w-full py-3 px-4 rounded-full bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] flex items-center justify-between gap-2 shadow-xl font-bold text-xs transition-transform active:scale-98 touch-manipulation cursor-pointer border border-[#f5f0e8]/20"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-6 h-6 rounded-full bg-[#f5f0e8]/20 flex items-center justify-center text-xs shrink-0 tabular-nums">
                  {cartTotalCount}
                </div>
                <span className="truncate">
                  Table {displayTableNumber} Order ({cartTotalCount} {cartTotalCount === 1 ? 'item' : 'items'})
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-sm font-extrabold tabular-nums">
                  ₹{cartSubtotal.toFixed(0)}
                </span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Cart Review Slide-over Modal */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in">
          <div className="bg-[#fdfbf7] border border-[#5c040e]/20 rounded-t-[28px] sm:rounded-[28px] w-full max-w-md max-h-[88dvh] flex flex-col overflow-hidden shadow-2xl">
            {/* Cart Header */}
            <div className="p-4 bg-[#5c040e] text-[#f5f0e8] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold leading-tight">Your Order Summary</h2>
                <div className="text-[11px] text-amber-300 font-semibold mt-0.5">
                  Dine-In • Table {displayTableNumber}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                aria-label="Close order summary"
                className="p-1.5 rounded-full bg-[#f5f0e8]/15 text-[#f5f0e8] hover:bg-[#f5f0e8]/25 shrink-0 touch-manipulation cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Cart Item List */}
            <div className="p-4 overflow-y-auto space-y-3 flex-1">
              {cart.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-2xl bg-[#f5f0e8]/70 border border-[#5c040e]/15 flex items-center gap-2.5"
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-[#5c040e] truncate">{item.productName}</div>
                    <div className="text-[11px] text-[#5c040e]/65 tabular-nums">
                      ₹{item.unitPrice.toFixed(0)} each
                    </div>
                    {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                      <div className="text-[10px] text-[#5c040e]/80 mt-0.5 leading-snug break-words">
                        {item.selectedModifiers.map((m) => m.name).join(', ')}
                      </div>
                    )}
                    {item.notes && (
                      <div className="text-[10px] text-[#5c040e]/65 italic mt-0.5 truncate">
                        Note: {item.notes}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => handleUpdateCartItemQty(item.id, -1, e)}
                      aria-label={`Decrease quantity of ${item.productName}`}
                      className="w-7 h-7 rounded-full bg-white border border-[#5c040e]/25 text-[#5c040e] flex items-center justify-center font-bold text-xs leading-none touch-manipulation cursor-pointer active:scale-90"
                    >
                      -
                    </button>
                    <span className="text-xs font-bold min-w-5 text-center text-[#5c040e] tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => handleUpdateCartItemQty(item.id, 1, e)}
                      aria-label={`Increase quantity of ${item.productName}`}
                      className="w-7 h-7 rounded-full bg-[#5c040e] text-[#f5f0e8] flex items-center justify-center font-bold text-xs leading-none touch-manipulation cursor-pointer active:scale-90"
                    >
                      +
                    </button>
                  </div>

                  <div className="text-xs font-extrabold text-[#5c040e] min-w-[3.25rem] text-right tabular-nums shrink-0">
                    ₹{item.subtotal.toFixed(0)}
                  </div>
                </div>
              ))}

              {/* Verified Guest Details */}
              <div className="p-3.5 rounded-2xl bg-white border border-[#5c040e]/15 flex items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-[#5c040e] truncate">
                      {customerName || `Table ${displayTableNumber} Guest`}
                    </span>
                    {isGuestVerified && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold leading-none whitespace-nowrap shrink-0">
                        <ShieldCheck className="w-3 h-3" />
                        <span>Verified</span>
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#5c040e]/65 mt-0.5 tabular-nums">
                    {customerPhone ? `+91 ${customerPhone}` : 'Mobile verification required'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSwitchGuest}
                  className="px-2.5 py-1.5 rounded-full bg-[#f5f0e8] hover:bg-[#ebe1d1] text-[#5c040e] text-[11px] font-bold leading-none whitespace-nowrap shrink-0 touch-manipulation cursor-pointer"
                >
                  {isGuestVerified ? 'Change' : 'Verify'}
                </button>
              </div>

              {/* Totals Breakdown */}
              <div className="p-3.5 rounded-2xl bg-[#f5f0e8] border border-[#5c040e]/15 space-y-1.5 text-xs tabular-nums">
                <div className="flex items-center justify-between text-[#5c040e]/75">
                  <span>Subtotal</span>
                  <span>₹{cartFinancials.subtotal.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between text-[#5c040e]/75">
                  <span>GST (CGST + SGST)</span>
                  <span>₹{cartFinancials.totalTax.toFixed(2)}</span>
                </div>
                {cartFinancials.serviceCharge > 0 && (
                  <div className="flex items-center justify-between text-[#5c040e]/75">
                    <span>Service Charge</span>
                    <span>₹{cartFinancials.serviceCharge.toFixed(2)}</span>
                  </div>
                )}
                {cartFinancials.roundOff !== 0 && (
                  <div className="flex items-center justify-between text-[#5c040e]/75">
                    <span>Round Off</span>
                    <span>₹{cartFinancials.roundOff.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between font-extrabold text-sm text-[#5c040e] pt-1.5 border-t border-[#5c040e]/15">
                  <span>Total Payable</span>
                  <span>₹{cartFinancials.finalTotal.toFixed(2)}</span>
                </div>
              </div>

              {orderSubmitError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                  {orderSubmitError}
                </div>
              )}
            </div>

            {/* Place Order Button */}
            <div className="p-4 border-t border-[#5c040e]/10 bg-[#fdfbf7] shrink-0 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <button
                type="button"
                disabled={isSubmittingOrder}
                onClick={handlePlaceOrder}
                className="w-full py-3.5 rounded-2xl bg-[#5c040e] hover:bg-[#42030a] disabled:opacity-60 text-[#f5f0e8] font-bold text-xs shadow-md flex items-center justify-center gap-2 transition-transform active:scale-98 touch-manipulation cursor-pointer"
              >
                <ChefHat className="w-4 h-4 shrink-0" />
                <span>{isSubmittingOrder ? 'Sending to POS...' : 'Send Order to Kitchen & POS'}</span>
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
          <div className="bg-[#fdfbf7] border border-[#5c040e]/20 rounded-t-[28px] sm:rounded-[28px] w-full max-w-md max-h-[88dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 sm:p-5 pb-3 border-b border-[#5c040e]/10 flex justify-between items-start gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="font-extrabold text-sm text-[#5c040e] leading-snug">{customizingProduct.name}</h3>
                <div className="text-xs font-bold text-[#5c040e]/80 mt-0.5 tabular-nums">
                  Base: ₹{customizingProduct.basePrice.toFixed(0)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustomizingProduct(null)}
                aria-label="Close item customizer"
                className="p-1.5 rounded-full bg-[#f5f0e8] text-[#5c040e]/70 hover:text-[#5c040e] shrink-0 touch-manipulation cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
              {/* Modifier Groups */}
              {customizingProduct.modifierGroups?.map((group) => (
                <div key={group.id} className="space-y-2">
                  <div className="text-xs font-bold text-[#5c040e]/80">Select {group.name}</div>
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
                          className={`p-2.5 rounded-xl border text-left text-xs font-bold transition-all flex flex-col justify-between gap-1 touch-manipulation cursor-pointer ${
                            isSelected
                              ? 'bg-[#5c040e] text-[#f5f0e8] border-[#5c040e]'
                              : 'bg-[#f5f0e8]/70 text-[#5c040e] border-[#5c040e]/20'
                          }`}
                        >
                          <div className="leading-snug">{opt.name}</div>
                          <div className={`text-[10px] tabular-nums ${isSelected ? 'text-amber-300' : 'text-[#5c040e]/70'}`}>
                            +₹{opt.price.toFixed(0)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div>
                <label className="text-[11px] font-bold text-[#5c040e]/75 block mb-1.5">
                  Kitchen Instructions
                </label>
                <input
                  type="text"
                  placeholder="e.g. Less sugar, extra crispy"
                  value={itemNote}
                  onChange={(e) => setItemNote(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#5c040e]/20 text-sm sm:text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
              </div>
            </div>

            <div className="p-4 border-t border-[#5c040e]/10 bg-[#fdfbf7] shrink-0 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => handleAddToCartFromCustomize(customizingProduct)}
                className="w-full py-3.5 rounded-2xl bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] font-bold text-xs shadow-md transition-colors touch-manipulation cursor-pointer active:scale-98 tabular-nums"
              >
                Add to Order — ₹{customizeTotalPrice.toFixed(0)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Guest Check-In Modal: Name + Mobile OTP */}
      {isCheckInOpen && !showIntro && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in">
          <div className="bg-[#fdfbf7] border border-[#5c040e]/20 rounded-t-[28px] sm:rounded-[28px] w-full max-w-md overflow-hidden shadow-2xl">
            <div className="p-4 sm:p-5 bg-[#5c040e] text-[#f5f0e8] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src="/doghut-logo-transparent.png"
                  alt="दोghut"
                  className="h-8 w-auto object-contain shrink-0"
                />
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold leading-tight">Welcome to दोghut</h2>
                  <div className="text-[11px] text-amber-300 font-semibold mt-0.5">
                    Table {displayTableNumber} • WhatsApp Check-In
                  </div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#f5f0e8]/15 text-[#f5f0e8] text-[10px] font-bold whitespace-nowrap shrink-0">
                {otpStep === 'DETAILS' ? 'Step 1 of 2' : 'Step 2 of 2'}
              </span>
            </div>

            {otpStep === 'DETAILS' ? (
              <form onSubmit={handleSendOtp} className="p-4 sm:p-5 space-y-3.5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
                <p className="text-xs text-[#5c040e]/75 leading-relaxed">
                  Enter your name and WhatsApp number to receive a 4-digit verification OTP and bill updates.
                </p>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-[#5c040e]/80 block">Your Name</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#5c040e]/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      autoComplete="name"
                      placeholder="Enter your full name"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 min-h-[44px] rounded-xl bg-white border border-[#5c040e]/20 text-sm text-[#5c040e] placeholder-[#5c040e]/40 outline-none focus:border-[#5c040e]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-[#5c040e]/80 block">WhatsApp Mobile Number</label>
                  <div className="flex items-center rounded-xl bg-white border border-[#5c040e]/20 focus-within:border-[#5c040e] overflow-hidden min-h-[44px]">
                    <span className="px-3 py-2.5 bg-[#f5f0e8] text-[#5c040e] text-xs font-extrabold border-r border-[#5c040e]/15 shrink-0 flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" />
                      <span>+91</span>
                    </span>
                    <input
                      type="tel"
                      required
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={10}
                      placeholder="10-digit WhatsApp number"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      className="flex-1 min-w-0 px-3 py-2.5 text-sm text-[#5c040e] placeholder-[#5c040e]/40 outline-none bg-transparent tabular-nums"
                    />
                  </div>
                </div>

                {otpError && (
                  <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                    {otpError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isOtpLoading}
                  className="w-full py-3.5 rounded-2xl bg-[#5c040e] hover:bg-[#42030a] disabled:opacity-60 text-[#f5f0e8] font-bold text-xs shadow-md flex items-center justify-center gap-2 transition-colors touch-manipulation cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span>{isOtpLoading ? 'Sending on WhatsApp...' : 'Send OTP on WhatsApp'}</span>
                  <ChevronRight className="w-4 h-4 shrink-0" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="p-4 sm:p-5 space-y-3.5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#5c040e]/80 flex items-center gap-1.5 min-w-0">
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate">
                      WhatsApp OTP sent to <strong className="text-[#5c040e] tabular-nums">+91 {customerPhone}</strong>
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpStep('DETAILS');
                      setOtpError(null);
                    }}
                    className="text-[#5c040e] font-bold underline underline-offset-2 shrink-0 cursor-pointer"
                  >
                    Edit
                  </button>
                </div>

                {demoOtpHint && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs text-emerald-950">
                    <span>
                      WhatsApp OTP (Demo): <strong className="font-extrabold tracking-widest tabular-nums">{demoOtpHint}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setOtpCode(demoOtpHint)}
                      className="px-2.5 py-1 rounded-full bg-[#5c040e] text-[#f5f0e8] text-[10px] font-bold shrink-0 cursor-pointer"
                    >
                      Auto-fill
                    </button>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-[#5c040e]/80 block">Enter 4-Digit OTP</label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#5c040e]/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={4}
                      placeholder="••••"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      className="w-full pl-10 pr-3.5 py-2.5 min-h-[46px] rounded-xl bg-white border border-[#5c040e]/20 text-base font-extrabold tracking-[0.45em] text-center text-[#5c040e] placeholder-[#5c040e]/30 outline-none focus:border-[#5c040e] tabular-nums"
                    />
                  </div>
                </div>

                {otpError && (
                  <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                    {otpError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isOtpLoading}
                  className="w-full py-3.5 rounded-2xl bg-[#5c040e] hover:bg-[#42030a] disabled:opacity-60 text-[#f5f0e8] font-bold text-xs shadow-md flex items-center justify-center gap-2 transition-colors touch-manipulation cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isOtpLoading ? 'Verifying...' : 'Verify & Open Menu'}</span>
                </button>

                <div className="text-center text-[11px] text-[#5c040e]/65">
                  {resendCooldown > 0 ? (
                    <span className="tabular-nums">Resend OTP in {resendCooldown}s</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSendOtp()}
                      disabled={isOtpLoading}
                      className="font-bold text-[#5c040e] underline underline-offset-2 cursor-pointer"
                    >
                      Resend OTP
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Branded दोghut Starting Splash Animation */}
      {showIntro && (
        <div
          onClick={handleSkipIntro}
          className={`fixed inset-0 z-[70] bg-[#5c040e] text-[#f5f0e8] flex flex-col items-center justify-between p-6 text-center transition-opacity duration-350 cursor-pointer select-none ${
            isIntroFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <div className="w-full max-w-md flex items-center justify-between text-[11px] text-[#f5f0e8]/70">
            <span className="px-2.5 py-1 rounded-full bg-[#f5f0e8]/10 border border-[#f5f0e8]/20 font-bold tracking-wide">
              TABLE {displayTableNumber}
            </span>
            <span className="font-semibold">Tap to skip</span>
          </div>

          <div className="relative flex flex-col items-center justify-center my-auto">
            <div className="w-36 h-36 rounded-full border border-[#f5f0e8]/25 absolute animate-doghut-ring pointer-events-none" />
            <div className="w-28 h-28 rounded-full bg-[#f5f0e8]/10 blur-xl absolute pointer-events-none" />
            <img
              src="/doghut-logo-transparent.png"
              alt="दोghut"
              className="h-16 sm:h-20 w-auto object-contain relative z-10 animate-doghut-logo drop-shadow-lg"
            />
            <div className="mt-4 space-y-1.5 relative z-10 animate-doghut-fade-up">
              <p className="text-sm sm:text-base font-bold tracking-wide text-amber-200">
                &ldquo;Ek Ghut. Mood Set.&rdquo;
              </p>
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#f5f0e8]/75 font-semibold">
                Premium Chai &amp; Artisanal Rabdi Buns
              </p>
            </div>
          </div>

          <div className="w-full max-w-xs space-y-2 pb-[env(safe-area-inset-bottom)]">
            <div className="h-1 w-full rounded-full bg-[#f5f0e8]/15 overflow-hidden">
              <div className="h-full w-full bg-[#f5f0e8] origin-left animate-doghut-progress" />
            </div>
            <div className="text-[10px] text-[#f5f0e8]/65 tracking-wider uppercase font-semibold">
              Preparing Table {displayTableNumber} Menu...
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

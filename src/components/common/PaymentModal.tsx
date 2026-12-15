'use client';

import React, { useState } from 'react';
import { 
  X, 
  CreditCard, 
  Banknote, 
  QrCode, 
  Split, 
  UserCheck, 
  CheckCircle2, 
  Printer, 
  ArrowRight,
  ShieldCheck
} from 'lucide-react';
import { Order, PaymentMethod, PaymentRecord } from '@/types';
import { restroStore } from '@/lib/db/store';
import { useRestroStore } from '@/lib/db/useRestroStore';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order | null;
  onPaymentSuccess: (settledOrder: Order) => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  order,
  onPaymentSuccess,
}) => {
  const { currentUser } = useRestroStore();
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('UPI');
  const [tenderedCash, setTenderedCash] = useState<string>('');
  const [transactionRef, setTransactionRef] = useState<string>('');
  
  // Split payment inputs
  const [splitCash, setSplitCash] = useState<string>('');
  const [splitUPI, setSplitUPI] = useState<string>('');
  const [paymentError, setPaymentError] = useState<string | null>(null);

  if (!isOpen || !order) return null;

  const totalPayable = order.finalTotal;
  const hasCashInput = tenderedCash.trim() !== '';
  const cashGiven = hasCashInput ? parseFloat(tenderedCash) || 0 : totalPayable;
  const returnChange = Math.max(0, cashGiven - totalPayable);

  const handleSettle = () => {
    setPaymentError(null);
    let payments: PaymentRecord[] = [];
    const timestamp = new Date().toISOString();

    if (selectedMethod === 'CASH') {
      if (hasCashInput && cashGiven < totalPayable) {
        setPaymentError(`Cash received (₹${cashGiven.toFixed(2)}) is less than bill total (₹${totalPayable.toFixed(2)}).`);
        return;
      }
      payments.push({
        id: `pay-${Date.now()}-cash`,
        orderId: order.id,
        method: 'CASH',
        amount: totalPayable,
        referenceNo: `TENDERED_₹${cashGiven}_CHANGE_₹${returnChange}`,
        paidAt: timestamp,
        collectedBy: currentUser.name,
      });
    } else if (selectedMethod === 'UPI') {
      payments.push({
        id: `pay-${Date.now()}-upi`,
        orderId: order.id,
        method: 'UPI',
        amount: totalPayable,
        referenceNo: transactionRef || `UPI-${Date.now().toString().slice(-6)}`,
        paidAt: timestamp,
        collectedBy: currentUser.name,
      });
    } else if (selectedMethod === 'CREDIT_CARD' || selectedMethod === 'DEBIT_CARD') {
      payments.push({
        id: `pay-${Date.now()}-card`,
        orderId: order.id,
        method: selectedMethod,
        amount: totalPayable,
        referenceNo: transactionRef || `TXN-POS-${Date.now().toString().slice(-6)}`,
        paidAt: timestamp,
        collectedBy: currentUser.name,
      });
    } else if (selectedMethod === 'SPLIT') {
      const c = parseFloat(splitCash) || 0;
      const u = parseFloat(splitUPI) || 0;
      if (c + u + 0.01 < totalPayable) {
        setPaymentError(`Split amount (₹${(c + u).toFixed(2)}) must cover the full bill (₹${totalPayable.toFixed(2)}).`);
        return;
      }
      if (c > 0) {
        payments.push({
          id: `pay-${Date.now()}-split-cash`,
          orderId: order.id,
          method: 'CASH',
          amount: c,
          paidAt: timestamp,
          collectedBy: currentUser.name,
        });
      }
      if (u > 0) {
        payments.push({
          id: `pay-${Date.now()}-split-upi`,
          orderId: order.id,
          method: 'UPI',
          amount: u,
          referenceNo: transactionRef,
          paidAt: timestamp,
          collectedBy: currentUser.name,
        });
      }
    } else {
      payments.push({
        id: `pay-${Date.now()}-credit`,
        orderId: order.id,
        method: 'CUSTOMER_CREDIT',
        amount: totalPayable,
        paidAt: timestamp,
        collectedBy: currentUser.name,
      });
    }

    const settled = restroStore.settleOrder(order.id, payments);
    onPaymentSuccess(settled);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
      <div className="bg-white border border-[#e6d9cc] rounded-t-[28px] sm:rounded-[28px] w-full max-w-xl max-h-[90dvh] shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-[#e6d9cc] flex items-center justify-between bg-white shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-[#5c040e]">Settle & Print Invoice</h3>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#f6e8ea] text-[#5c040e] font-bold border border-[#dcb7bc]">
                {order.orderNumber}
              </span>
            </div>
            <p className="text-xs text-[#7b3a41] mt-0.5">
              {order.tableNumber ? `Table: ${order.tableNumber}` : order.orderType} • {order.items.length} items
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded-full text-[#7b3a41] hover:text-[#5c040e] hover:bg-[#efe6da]">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {/* Total Payable Banner */}
          <div className="p-4 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs text-[#7b3a41] font-medium">Total Net Payable (Inc. GST)</div>
              <div className="text-2xl font-bold text-[#5c040e] num mt-0.5">
                ₹{totalPayable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </div>
            </div>
            <div className="sm:text-right text-xs text-[#7b3a41] space-y-0.5">
              <div>Subtotal: ₹{order.subtotal}</div>
              <div>GST (CGST+SGST): ₹{order.totalTax}</div>
              {order.serviceCharge > 0 && <div>Service Charge: ₹{order.serviceCharge}</div>}
              {order.billDiscountAmount > 0 && <div className="text-emerald-600 font-medium">Discount: -₹{order.billDiscountAmount}</div>}
            </div>
          </div>

          {/* Payment Method Selector */}
          <div>
            <label className="block text-xs font-semibold text-[#7b3a41] mb-2 font-medium">
              Select Payment Mode
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {[
                { id: 'UPI', name: 'UPI / QR', icon: QrCode },
                { id: 'CASH', name: 'Cash', icon: Banknote },
                { id: 'CREDIT_CARD', name: 'Card / POS', icon: CreditCard },
                { id: 'SPLIT', name: 'Split Bill', icon: Split },
                { id: 'CUSTOMER_CREDIT', name: 'Khata / Credit', icon: UserCheck },
              ].map((m) => {
                const Icon = m.icon;
                const isSelected = selectedMethod === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => setSelectedMethod(m.id as PaymentMethod)}
                    className={`p-3 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-all ${
                      isSelected
                        ? 'bg-[#f6e8ea] text-[#5c040e] font-bold border-[#5c040e] shadow-sm'
                        : 'bg-[#f5f0e8] text-[#7b3a41] border-[#e6d9cc] hover:bg-[#efe6da]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-[11px] text-center leading-tight">{m.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Method Specific Controls */}
          <div className="p-4 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc]">
            {selectedMethod === 'CASH' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#7b3a41]">Cash Received from Guest:</span>
                  <div className="flex gap-1.5">
                    {[500, 1000, 2000].map((quickAmt) => (
                      <button
                        key={quickAmt}
                        type="button"
                        onClick={() => setTenderedCash(String(quickAmt))}
                        className="px-2.5 py-1 rounded-lg bg-white border border-[#cbd5e1] hover:bg-[#efe6da] text-[11px] font-bold text-[#5c040e]"
                      >
                        ₹{quickAmt}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="number"
                  placeholder={`Min ₹${totalPayable}`}
                  value={tenderedCash}
                  onChange={(e) => setTenderedCash(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#cbd5e1] text-[#5c040e] text-lg font-bold outline-none focus:border-[#5c040e]"
                />
                {cashGiven >= totalPayable && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs font-semibold text-emerald-800">
                    <span>Return Change to Guest:</span>
                    <span className="text-base font-bold text-emerald-700">₹{returnChange.toFixed(2)}</span>
                  </div>
                )}
              </div>
            )}

            {selectedMethod === 'UPI' && (
              <div className="flex items-center gap-4">
                {/* Dynamic QR Display */}
                <div className="w-24 h-24 bg-white p-2 rounded-2xl border border-[#cbd5e1] flex items-center justify-center shrink-0 shadow-sm">
                  <QrCode className="w-20 h-20 text-[#5c040e]" />
                </div>
                <div className="flex-1 space-y-2">
                  <div className="text-xs text-[#5c040e] font-semibold">
                    Scan using any UPI App (GPay, PhonePe, Paytm)
                  </div>
                  <input
                    type="text"
                    placeholder="UPI Reference / UTR Number (Optional)"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#cbd5e1] text-[#5c040e] text-xs outline-none focus:border-[#5c040e]"
                  />
                  <div className="text-[11px] text-emerald-700 flex items-center gap-1 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    NPCI Verified Merchant Account: saffron@icici
                  </div>
                </div>
              </div>
            )}

            {(selectedMethod === 'CREDIT_CARD' || selectedMethod === 'DEBIT_CARD') && (
              <div className="space-y-3">
                <div className="text-xs text-[#7b3a41]">
                  Swipe or Tap card on POS Terminal and verify authorization code:
                </div>
                <input
                  type="text"
                  placeholder="POS Auth Code / Card Last 4 Digits"
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#cbd5e1] text-[#5c040e] text-xs outline-none focus:border-[#5c040e]"
                />
              </div>
            )}

            {selectedMethod === 'SPLIT' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-[#7b3a41] block mb-1">Cash Part (₹)</label>
                    <input
                      type="number"
                      placeholder="0"
                      value={splitCash}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setSplitCash(e.target.value);
                        setSplitUPI(String(Math.max(0, totalPayable - val)));
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#cbd5e1] text-[#5c040e] font-bold text-sm outline-none focus:border-[#5c040e]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#7b3a41] block mb-1">UPI Part (₹)</label>
                    <input
                      type="number"
                      placeholder="0"
                      value={splitUPI}
                      onChange={(e) => setSplitUPI(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#cbd5e1] text-[#5c040e] font-bold text-sm outline-none focus:border-[#5c040e]"
                    />
                  </div>
                </div>
                <div className="text-[11px] text-[#7b3a41] flex justify-between font-medium">
                  <span>Combined: ₹{(parseFloat(splitCash) || 0) + (parseFloat(splitUPI) || 0)}</span>
                  <span>Required: ₹{totalPayable}</span>
                </div>
              </div>
            )}

            {selectedMethod === 'CUSTOMER_CREDIT' && (
              <div className="space-y-2 text-xs text-[#7b3a41]">
                <div className="font-bold text-[#5c040e]">Customer Khata / Ledger Credit</div>
                <div>Account: <strong className="text-[#5c040e]">{order.customerName || 'Registered VIP Client'}</strong></div>
                <div>Phone: <strong className="text-[#5c040e]">{order.customerPhone || 'N/A'}</strong></div>
                <div className="text-[11px] text-[#7b3a41]">
                  Amount ₹{totalPayable} will be added to the customer’s outstanding balance. Manager authorization is required.
                </div>
              </div>
            )}
          </div>

          {paymentError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {paymentError}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-[#e6d9cc] bg-[#f5f0e8] flex items-center justify-between">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-2xl bg-white border border-[#cbd5e1] hover:bg-[#efe6da] text-[#7b3a41] text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleSettle}
            className="flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-[#5c040e] hover:bg-[#42030a] text-white text-xs font-bold shadow-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Payment Received — Print Bill</span>
          </button>
        </div>
      </div>
    </div>
  );
};

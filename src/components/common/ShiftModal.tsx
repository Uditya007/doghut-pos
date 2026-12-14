'use client';

import React, { useState } from 'react';
import { X, Coins, ArrowDownRight, ArrowUpRight, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';

interface ShiftModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ShiftModal: React.FC<ShiftModalProps> = ({ isOpen, onClose }) => {
  const { currentShift, currentUser } = useRestroStore();
  const [openingFloat, setOpeningFloat] = useState<string>('5000');
  const [closingCash, setClosingCash] = useState<string>('');
  const [closingNotes, setClosingNotes] = useState<string>('');
  const [isClosingStep, setIsClosingStep] = useState(false);

  if (!isOpen) return null;

  const handleOpenShift = (e: React.FormEvent) => {
    e.preventDefault();
    const floatAmount = parseFloat(openingFloat) || 0;
    restroStore.openShift(currentUser.id, floatAmount);
    onClose();
  };

  const handleCloseShift = (e: React.FormEvent) => {
    e.preventDefault();
    const actual = parseFloat(closingCash) || 0;
    restroStore.closeShift(actual, closingNotes);
    setIsClosingStep(false);
    onClose();
  };

  const expectedCash = currentShift ? currentShift.expectedCashInDrawer : 0;
  const countedCash = parseFloat(closingCash) || 0;
  const diff = countedCash - expectedCash;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white border border-[#eef1f6] rounded-[28px] w-full max-w-lg shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#eef1f6] flex items-center justify-between bg-white">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-2xl bg-[#fff4ed] text-[#ea580c]">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#191f2d]">Cashier Shift Drawer Manager</h3>
              <p className="text-xs text-[#64748b]">Cash Float, Drawer Audits & Shift Handover</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-full text-[#64748b] hover:text-[#191f2d] hover:bg-[#f1f5f9]">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 flex-1 overflow-y-auto">
          {currentShift && currentShift.status === 'OPEN' ? (
            <div>
              {!isClosingStep ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                    <span className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      Shift Active: {currentShift.cashierName}
                    </span>
                    <span>Started {new Date(currentShift.openedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>

                  {/* Summary Metric Cards */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0]">
                      <div className="text-[11px] text-[#64748b] font-medium">Opening Float</div>
                      <div className="text-lg font-bold text-[#191f2d]">₹{currentShift.openingCash.toLocaleString('en-IN')}</div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0]">
                      <div className="text-[11px] text-[#64748b] font-medium">Cash Sales</div>
                      <div className="text-lg font-bold text-emerald-600">+₹{currentShift.cashSales.toLocaleString('en-IN')}</div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0]">
                      <div className="text-[11px] text-[#64748b] font-medium">UPI / QR Sales</div>
                      <div className="text-lg font-bold text-[#ea580c]">₹{currentShift.upiSales.toLocaleString('en-IN')}</div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0]">
                      <div className="text-[11px] text-[#64748b] font-medium">Card / POS Machine</div>
                      <div className="text-lg font-bold text-blue-600">₹{currentShift.cardSales.toLocaleString('en-IN')}</div>
                    </div>
                  </div>

                  {/* Expected Cash in Drawer */}
                  <div className="p-4 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0] flex items-center justify-between">
                    <div>
                      <div className="text-xs text-[#64748b] font-medium">Expected Physical Cash in Drawer</div>
                      <div className="text-2xl font-bold text-[#ea580c] num mt-0.5">
                        ₹{currentShift.expectedCashInDrawer.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <button
                      onClick={() => setIsClosingStep(true)}
                      className="px-4 py-2.5 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs shadow-md transition-colors"
                    >
                      Close & Reconcile Shift
                    </button>
                  </div>
                </div>
              ) : (
                /* Reconciliation form */
                <form onSubmit={handleCloseShift} className="space-y-4">
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
                    Please count all cash notes and coins in the physical drawer and enter the total below.
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Actual Cash Counted (₹)
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="1"
                      value={closingCash}
                      onChange={(e) => setClosingCash(e.target.value)}
                      placeholder={`Expected: ₹${expectedCash}`}
                      className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#cbd5e1] text-[#191f2d] text-base font-bold focus:border-[#ea580c] outline-none"
                    />
                  </div>

                  {closingCash !== '' && (
                    <div className={`p-3.5 rounded-2xl border flex items-center justify-between text-xs font-semibold ${
                      diff === 0 
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800' 
                        : diff > 0 
                        ? 'bg-blue-50 border-blue-200 text-blue-800'
                        : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}>
                      <span>Reconciliation Difference:</span>
                      <span className="text-sm font-bold">
                        {diff === 0 ? '✓ Balanced (₹0 diff)' : `${diff > 0 ? '+₹' : '-₹'}${Math.abs(diff)} (${diff > 0 ? 'Excess' : 'Shortage'})`}
                      </span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Closing Handover Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={closingNotes}
                      onChange={(e) => setClosingNotes(e.target.value)}
                      placeholder="e.g. ₹500 paid for delivery diesel expense"
                      className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#cbd5e1] text-[#191f2d] text-xs focus:border-[#ea580c] outline-none"
                    />
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsClosingStep(false)}
                      className="flex-1 py-2.5 rounded-2xl bg-white border border-[#cbd5e1] text-[#64748b] hover:bg-[#f1f5f9] text-xs font-semibold"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold shadow-md transition-colors"
                    >
                      Confirm & Print Handover
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            /* Open Shift Form */
            <form onSubmit={handleOpenShift} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0] text-[#64748b] text-xs">
                No active cashier shift for this terminal. Enter opening drawer cash float to start billing orders.
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                  Opening Drawer Cash Float (₹)
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  value={openingFloat}
                  onChange={(e) => setOpeningFloat(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#cbd5e1] text-[#191f2d] text-base font-bold focus:border-[#ea580c] outline-none"
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0] text-[11px] text-[#64748b] space-y-1">
                <div>Logged Cashier: <strong className="text-[#191f2d]">{currentUser.name}</strong> ({currentUser.role})</div>
                <div>Terminal: <strong className="text-[#191f2d]">Main Counter Terminal 1</strong></div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-[#ea580c] hover:bg-[#d94e08] text-white text-xs font-bold shadow-md transition-colors whitespace-nowrap"
              >
                Open Shift & Begin Billing
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

'use client';

import React, { useState, useEffect } from 'react';
import { 
  X, 
  Scan, 
  QrCode, 
  Camera, 
  Barcode, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw,
  Sparkles,
  ExternalLink
} from 'lucide-react';
import { Table, Product } from '@/types';
import { useRestroStore } from '@/lib/db/useRestroStore';

interface TableScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTable: (table: Table) => void;
  onScanProduct?: (product: Product) => void;
}

export const TableScannerModal: React.FC<TableScannerModalProps> = ({
  isOpen,
  onClose,
  onSelectTable,
  onScanProduct,
}) => {
  const { tables, products } = useRestroStore();
  const [manualCode, setManualCode] = useState('');
  const [scannedFeedback, setScannedFeedback] = useState<string | null>(null);
  const [scanMode, setScanMode] = useState<'TABLE' | 'PRODUCT'>('TABLE');

  useEffect(() => {
    if (!isOpen) {
      setScannedFeedback(null);
      setManualCode('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSimulateScan = (tbl: Table) => {
    setScannedFeedback(`Scanned QR Code for Table ${tbl.number}! Linking order...`);
    setTimeout(() => {
      onSelectTable(tbl);
      onClose();
    }, 700);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;

    // Check if matches table number (e.g. T1, T2, 1, 2)
    const normalized = manualCode.trim().toUpperCase();
    const matchedTable = tables.find(
      (t) => t.number.toUpperCase() === normalized || t.number.toUpperCase() === `T${normalized}`
    );

    if (matchedTable) {
      handleSimulateScan(matchedTable);
      return;
    }

    // Check if matches product shortCode or ID
    const matchedProduct = products.find(
      (p) => p.shortCode.toUpperCase() === normalized || p.id.toUpperCase() === normalized
    );

    if (matchedProduct && onScanProduct) {
      setScannedFeedback(`Scanned Barcode: ${matchedProduct.name} (₹${matchedProduct.basePrice})`);
      setTimeout(() => {
        onScanProduct(matchedProduct);
        onClose();
      }, 700);
      return;
    }

    setScannedFeedback(`No table or product found matching "${manualCode}"`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4 select-none">
      <div className="bg-white border border-[#e6d9cc] rounded-t-[28px] sm:rounded-[28px] w-full max-w-lg max-h-[90dvh] shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#e6d9cc] flex items-center justify-between bg-white">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#f6e8ea] text-[#5c040e]">
              <Scan className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-[#5c040e]">Optical Scanner</h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#f6e8ea] text-[#5c040e] font-bold border border-[#dcb7bc]">
                  Ready
                </span>
              </div>
              <p className="text-xs text-[#7b3a41]">Scan Table QR or Menu Barcode to take order</p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className="p-1 rounded-full text-[#7b3a41] hover:text-[#5c040e] hover:bg-[#efe6da] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Viewfinder Camera Simulation */}
        <div className="p-6 space-y-5 bg-[#f5f0e8]">
          <div className="relative w-full h-52 bg-[#5c040e] rounded-2xl overflow-hidden flex flex-col items-center justify-center border-2 border-[#e6d9cc] shadow-inner">
            {/* Viewfinder Target Brackets */}
            <div className="relative w-36 h-36 border-2 border-dashed border-[#5c040e]/60 rounded-2xl flex items-center justify-center">
              {/* Corner Accents */}
              <div className="absolute -top-1 -left-1 w-4 h-4 border-t-2 border-l-2 border-[#5c040e]" />
              <div className="absolute -top-1 -right-1 w-4 h-4 border-t-2 border-r-2 border-[#5c040e]" />
              <div className="absolute -bottom-1 -left-1 w-4 h-4 border-b-2 border-l-2 border-[#5c040e]" />
              <div className="absolute -bottom-1 -right-1 w-4 h-4 border-b-2 border-r-2 border-[#5c040e]" />

              {/* Animated Laser Scan Line */}
              <div className="absolute inset-x-2 top-0 h-0.5 bg-[#5c040e] shadow-[0_0_12px_#5c040e] animate-bounce" />

              <QrCode className="w-16 h-16 text-white/40" />
            </div>

            {/* Status Overlay */}
            <div className="absolute bottom-3 text-center px-4">
              <span className="text-[11px] font-medium text-white/80 bg-black/40 px-3 py-1 rounded-full backdrop-blur-xs">
                Align Table Standee QR or Menu Barcode in Frame
              </span>
            </div>
          </div>

          {/* Feedback banner */}
          {scannedFeedback && (
            <div className={`p-3 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
              scannedFeedback.includes('Scanned')
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{scannedFeedback}</span>
            </div>
          )}

          {/* Manual Input or Hardware Scanner Gun */}
          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Scan with gun or type code (e.g. T1, T2, AMF)..."
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                autoFocus
                className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#cbd5e1] text-xs text-[#5c040e] placeholder-[#8f5b60] outline-none focus:border-[#5c040e] shadow-xs"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-white text-xs font-bold shadow-sm transition-colors whitespace-nowrap"
            >
              Simulate Scan
            </button>
          </form>

          {/* Quick Table Scan Buttons (All 10 Tables) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-[#7b3a41] px-0.5">
              <span className="font-semibold">Quick Table QR Simulation (1-Click)</span>
              <span className="text-[11px] text-[#8f5b60]">10 Tables Ready</span>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {tables.map((t) => (
                <button
                  key={t.id}
                  onClick={() => handleSimulateScan(t)}
                  type="button"
                  className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all hover:scale-105 active:scale-95 cursor-pointer ${
                    t.status === 'OCCUPIED'
                      ? 'bg-[#f6e8ea] text-[#5c040e] border-[#dcb7bc] shadow-xs'
                      : t.status === 'BILL_PRINTED'
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-white text-[#5c040e] border-[#e6d9cc] hover:border-[#5c040e]'
                  }`}
                >
                  <QrCode className="w-4 h-4" />
                  <span className="text-xs font-bold">{t.number}</span>
                  <span className="text-[9px] uppercase font-semibold opacity-75">
                    {t.status === 'OCCUPIED' ? 'Active' : t.status === 'BILL_PRINTED' ? 'Bill' : 'Open'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[#e6d9cc] bg-white flex items-center justify-between text-xs text-[#7b3a41]">
          <a
            href="/order/T1"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-[#5c040e] font-bold hover:underline"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open Table 1 Customer Site</span>
          </a>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#efe6da] hover:bg-[#e6d9cc] text-[#5c040e] font-semibold text-xs transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

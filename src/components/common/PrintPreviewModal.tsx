'use client';

import React, { useState } from 'react';
import { X, Printer, FileText, Check } from 'lucide-react';
import { Order, KOT } from '@/types';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { generateThermalInvoiceHTML, generateKOTPrintHTML } from '@/lib/hardware/print-engine';

interface PrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  order?: Order;
  kot?: KOT;
  type: 'INVOICE' | 'KOT';
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  isOpen,
  onClose,
  order,
  kot,
  type,
}) => {
  const { outlets, currentOutletId } = useRestroStore();
  const [paperWidth, setPaperWidth] = useState<'80mm' | '58mm'>('80mm');
  const currentOutlet = outlets.find((o) => o.id === currentOutletId) || outlets[0];

  if (!isOpen || (!order && !kot)) return null;

  const handlePrint = () => {
    const printWindow = window.open('', '_blank', 'width=400,height=600');
    if (!printWindow) return;

    const contentHtml =
      type === 'INVOICE' && order
        ? generateThermalInvoiceHTML(order, currentOutlet, { width: paperWidth, showGST: true })
        : kot
        ? generateKOTPrintHTML(kot, currentOutlet.name)
        : '';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${type === 'INVOICE' ? 'Tax Invoice' : 'Kitchen KOT'}</title>
          <style>
            @page {
              margin: 0;
              size: ${paperWidth === '80mm' ? '80mm auto' : '58mm auto'};
            }
            body {
              margin: 0;
              padding: 0;
              background: #fff;
            }
          </style>
        </head>
        <body onload="window.print(); window.close();">
          ${contentHtml}
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const previewHtml =
    type === 'INVOICE' && order
      ? generateThermalInvoiceHTML(order, currentOutlet, { width: paperWidth, showGST: true })
      : kot
      ? generateKOTPrintHTML(kot, currentOutlet.name)
      : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white border border-[#eef1f6] rounded-[28px] w-full max-w-md shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#eef1f6] flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-2xl bg-[#fff4ed] text-[#ea580c]">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#191f2d]">
                {type === 'INVOICE' ? 'Thermal Receipt Printer' : 'Kitchen KOT Printer'}
              </h3>
              <p className="text-[11px] text-[#64748b]">ESC/POS Thermal Abstraction</p>
            </div>
          </div>

          {/* Width Selector */}
          <div className="flex items-center gap-1 bg-[#f1f5f9] p-0.5 rounded-xl border border-[#e2e8f0]">
            <button
              onClick={() => setPaperWidth('80mm')}
              className={`px-2.5 py-1 text-[10px] font-bold rounded-lg transition-colors ${
                paperWidth === '80mm' ? 'bg-[#fff4ed] text-[#ea580c] border border-orange-200 shadow-xs' : 'text-[#64748b] hover:text-[#191f2d]'
              }`}
            >
              80mm
            </button>
            <button
              onClick={() => setPaperWidth('58mm')}
              className={`px-2.5 py-1 text-[10px] font-bold rounded-lg transition-colors ${
                paperWidth === '58mm' ? 'bg-[#fff4ed] text-[#ea580c] border border-orange-200 shadow-xs' : 'text-[#64748b] hover:text-[#191f2d]'
              }`}
            >
              58mm
            </button>
          </div>

          <button onClick={onClose} className="p-1 rounded-full text-[#64748b] hover:text-[#191f2d] hover:bg-[#f1f5f9]">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Thermal Preview Paper Simulation */}
        <div className="p-6 overflow-y-auto flex-1 bg-[#f8fafc] flex justify-center">
          <div className="bg-white text-black p-4 rounded-xl shadow-md border border-[#e2e8f0] font-mono">
            <div dangerouslySetInnerHTML={{ __html: previewHtml }} />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-[#eef1f6] bg-white flex items-center justify-between">
          <div className="text-xs text-[#64748b]">
            Port: <span className="font-mono text-emerald-600 font-bold">USB001 (Thermal ESC/POS)</span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-3.5 py-2 rounded-2xl bg-white border border-[#cbd5e1] hover:bg-[#f1f5f9] text-[#64748b] text-xs font-semibold"
            >
              Dismiss
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-2 px-5 py-2 rounded-2xl bg-[#ea580c] hover:bg-[#d94e08] text-white text-xs font-bold shadow-md transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print to Hardware</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

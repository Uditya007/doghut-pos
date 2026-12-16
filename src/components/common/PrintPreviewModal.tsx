'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { X, Printer, FileText, Check } from 'lucide-react';
import { Order, KOT } from '@/types';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { generateThermalInvoiceHTML, generateKOTPrintHTML } from '@/lib/hardware/print-engine';

interface DesktopBridge {
  isDesktop?: boolean;
  printHtml?: (html: string, options?: { silent?: boolean }) => Promise<{ ok: boolean; error?: string | null; silent?: boolean }>;
}

interface PrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  order?: Order;
  kot?: KOT;
  type: 'INVOICE' | 'KOT';
  autoPrint?: boolean;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  isOpen,
  onClose,
  order,
  kot,
  type,
  autoPrint = false,
}) => {
  const { outlets, currentOutletId } = useRestroStore();
  const [paperWidth, setPaperWidth] = useState<'80mm' | '58mm'>('80mm');
  const [printStatus, setPrintStatus] = useState<string | null>(null);
  const autoPrintedOrderRef = useRef<string | null>(null);
  const currentOutlet = outlets.find((o) => o.id === currentOutletId) || outlets[0];

  const buildPrintableDocument = useCallback(
    (contentHtml: string) => `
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
        <body>
          ${contentHtml}
        </body>
      </html>
    `,
    [paperWidth, type]
  );

  const handlePrint = useCallback(() => {
    const contentHtml =
      type === 'INVOICE' && order
        ? generateThermalInvoiceHTML(order, currentOutlet, { width: paperWidth, showGST: true })
        : kot
        ? generateKOTPrintHTML(kot, currentOutlet.name)
        : '';

    if (!contentHtml) return;
    const fullDoc = buildPrintableDocument(contentHtml);

    const desktopBridge = (typeof window !== 'undefined'
      ? (window as unknown as { doghutDesktop?: DesktopBridge }).doghutDesktop
      : undefined);

    if (desktopBridge?.isDesktop && typeof desktopBridge.printHtml === 'function') {
      desktopBridge
        .printHtml(fullDoc)
        .then((res) => {
          if (res?.ok) {
            setPrintStatus(res.silent ? 'Printed directly on POS printer' : 'Sent to Windows POS printer');
          } else {
            setPrintStatus(res?.error ? `Print cancelled (${res.error})` : 'Print cancelled');
          }
        })
        .catch(() => {
          setPrintStatus('Desktop printer unavailable');
        });
      return;
    }

    // Prefer hidden iframe so browser popup blockers don't block POS thermal printing
    try {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const frameDoc = iframe.contentWindow?.document;
      if (frameDoc && iframe.contentWindow) {
        frameDoc.open();
        frameDoc.write(fullDoc);
        frameDoc.close();
        setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
            setPrintStatus('Sent to POS printer dialog');
          } catch {
            // Fallback to popup window
            const printWindow = window.open('', '_blank', 'width=420,height=640');
            if (printWindow) {
              printWindow.document.write(fullDoc);
              printWindow.document.close();
              printWindow.focus();
              printWindow.print();
            }
          } finally {
            setTimeout(() => {
              if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
            }, 1500);
          }
        }, 120);
        return;
      }
    } catch {}

    const printWindow = window.open('', '_blank', 'width=420,height=640');
    if (printWindow) {
      printWindow.document.write(fullDoc);
      printWindow.document.close();
      printWindow.focus();
      printWindow.print();
      setPrintStatus('Sent to POS printer dialog');
    }
  }, [buildPrintableDocument, currentOutlet, kot, order, paperWidth, type]);

  useEffect(() => {
    if (!isOpen) {
      autoPrintedOrderRef.current = null;
      setPrintStatus(null);
      return;
    }
    const targetId = order?.id || kot?.id || null;
    if (autoPrint && targetId && autoPrintedOrderRef.current !== targetId) {
      autoPrintedOrderRef.current = targetId;
      const t = setTimeout(() => {
        handlePrint();
      }, 250);
      return () => clearTimeout(t);
    }
  }, [autoPrint, handlePrint, isOpen, kot?.id, order?.id]);

  if (!isOpen || (!order && !kot)) return null;

  const previewHtml =
    type === 'INVOICE' && order
      ? generateThermalInvoiceHTML(order, currentOutlet, { width: paperWidth, showGST: true })
      : kot
      ? generateKOTPrintHTML(kot, currentOutlet.name)
      : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white border border-[#e6d9cc] rounded-[28px] w-full max-w-md shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#e6d9cc] flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-2xl bg-[#f6e8ea] text-[#5c040e]">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#5c040e]">
                {type === 'INVOICE' ? 'Thermal Receipt Printer' : 'Kitchen KOT Printer'}
              </h3>
              <p className="text-[11px] text-[#7b3a41]">ESC/POS Thermal Abstraction</p>
            </div>
          </div>

          {/* Width Selector */}
          <div className="flex items-center gap-1 bg-[#efe6da] p-0.5 rounded-xl border border-[#e6d9cc]">
            <button
              onClick={() => setPaperWidth('80mm')}
              className={`px-2.5 py-1 text-[10px] font-bold rounded-lg transition-colors ${
                paperWidth === '80mm' ? 'bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc] shadow-xs' : 'text-[#7b3a41] hover:text-[#5c040e]'
              }`}
            >
              80mm
            </button>
            <button
              onClick={() => setPaperWidth('58mm')}
              className={`px-2.5 py-1 text-[10px] font-bold rounded-lg transition-colors ${
                paperWidth === '58mm' ? 'bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc] shadow-xs' : 'text-[#7b3a41] hover:text-[#5c040e]'
              }`}
            >
              58mm
            </button>
          </div>

          <button onClick={onClose} className="p-1 rounded-full text-[#7b3a41] hover:text-[#5c040e] hover:bg-[#efe6da]">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Thermal Preview Paper Simulation */}
        <div className="p-6 overflow-y-auto flex-1 bg-[#f5f0e8] flex justify-center">
          <div className="bg-white text-black p-4 rounded-xl shadow-md border border-[#e6d9cc] font-mono">
            <div dangerouslySetInnerHTML={{ __html: previewHtml }} />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-[#e6d9cc] bg-white flex items-center justify-between gap-2">
          <div className="text-xs text-[#7b3a41]">
            {printStatus ? (
              <span className="text-emerald-700 font-bold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>{printStatus}</span>
              </span>
            ) : (
              <>
                Port: <span className="font-mono text-emerald-600 font-bold">POS Thermal ESC/POS</span>
              </>
            )}
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-3.5 py-2 rounded-2xl bg-white border border-[#cbd5e1] hover:bg-[#efe6da] text-[#7b3a41] text-xs font-semibold cursor-pointer"
            >
              Dismiss
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-2 px-5 py-2 rounded-2xl bg-[#5c040e] hover:bg-[#42030a] text-white text-xs font-bold shadow-md transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Bill</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

'use client';

import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { 
  X, 
  Printer, 
  ExternalLink, 
  Copy, 
  Check, 
  Smartphone, 
  Sparkles,
  Download,
  Share2
} from 'lucide-react';
import { Table } from '@/types';
import { useRestroStore } from '@/lib/db/useRestroStore';

interface TableQRStandeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  table?: Table | null;
}

export const TableQRStandeeModal: React.FC<TableQRStandeeModalProps> = ({
  isOpen,
  onClose,
  table,
}) => {
  const { tables, outlets, currentOutletId } = useRestroStore();
  const currentOutlet = outlets.find((o) => o.id === currentOutletId) || outlets[0];
  
  const activeTable = table || tables.find((t) => t.number === 'T1') || tables[0];
  const [selectedTable, setSelectedTable] = useState<Table>(activeTable);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [originUrl, setOriginUrl] = useState<string>('');

  useEffect(() => {
    if (activeTable) {
      setSelectedTable(activeTable);
    }
  }, [activeTable]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const origin = window.location.origin;
      setOriginUrl(origin);
      const targetUrl = `${origin}/order/${selectedTable.number}`;
      
      QRCode.toDataURL(targetUrl, {
        width: 320,
        margin: 2,
        color: {
          dark: '#191f2d',
          light: '#ffffff',
        },
      })
        .then((url) => setQrDataUrl(url))
        .catch((err) => console.error('Failed to generate QR:', err));
    }
  }, [selectedTable]);

  if (!isOpen) return null;

  const targetUrl = `${originUrl}/order/${selectedTable.number}`;

  const handleCopyLink = () => {
    if (typeof navigator !== 'undefined') {
      navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handlePrint = () => {
    const printWindow = window.open('', '_blank', 'width=600,height=750');
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Table ${selectedTable.number} Standee - ${currentOutlet.name}</title>
          <style>
            @page { size: auto; margin: 15mm; }
            body {
              font-family: system-ui, -apple-system, sans-serif;
              display: flex;
              align-items: center;
              justify-content: center;
              height: 100vh;
              margin: 0;
              background: #fff;
              color: #191f2d;
            }
            .standee {
              width: 380px;
              border: 3px solid #191f2d;
              border-radius: 28px;
              padding: 32px 24px;
              text-align: center;
              box-shadow: 0 10px 30px rgba(0,0,0,0.08);
            }
            .logo { font-size: 20px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #191f2d; }
            .subtitle { font-size: 12px; color: #64748b; margin-top: 4px; }
            .badge {
              display: inline-block;
              background: #ea580c;
              color: #fff;
              font-size: 22px;
              font-weight: 900;
              padding: 8px 24px;
              border-radius: 999px;
              margin: 18px 0;
              letter-spacing: 2px;
            }
            .qr-wrap {
              background: #fff;
              padding: 16px;
              border-radius: 20px;
              border: 2px dashed #cbd5e1;
              display: inline-block;
            }
            .qr-wrap img { width: 220px; height: 220px; display: block; }
            .instruction { font-size: 14px; font-weight: 700; color: #191f2d; margin-top: 18px; }
            .note { font-size: 11px; color: #64748b; margin-top: 6px; }
          </style>
        </head>
        <body onload="window.print(); window.close();">
          <div class="standee">
            <div class="logo">${currentOutlet.name}</div>
            <div class="subtitle">Direct Table Dine-In Ordering</div>
            <div><span class="badge">TABLE ${selectedTable.number}</span></div>
            <div class="qr-wrap">
              <img src="${qrDataUrl}" alt="Table ${selectedTable.number} QR" />
            </div>
            <div class="instruction">Scan with your Phone Camera</div>
            <div class="note">Instant Digital Menu • Auto-Sends to Kitchen & POS</div>
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 select-none">
      <div className="bg-white border border-[#eef1f6] rounded-[28px] w-full max-w-lg shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#eef1f6] flex items-center justify-between bg-white">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#fff4ed] text-[#ea580c]">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-[#191f2d]">Customer Table QR Generator</h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#fff4ed] text-[#ea580c] font-bold border border-orange-200">
                  Live Scanner
                </span>
              </div>
              <p className="text-xs text-[#64748b]">Table {selectedTable.number} digital self-ordering standee</p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className="p-1 rounded-full text-[#64748b] hover:text-[#191f2d] hover:bg-[#f1f5f9] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 bg-[#f8fafc] space-y-5 overflow-y-auto max-h-[75vh]">
          {/* Table Switcher pills */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#64748b]">Select Table:</span>
            <div className="flex gap-1.5 overflow-x-auto max-w-[340px] pb-1 scrollbar-none">
              {tables.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSelectedTable(t)}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    selectedTable.id === t.id
                      ? 'bg-[#ea580c] text-white shadow-xs scale-105'
                      : 'bg-white text-[#64748b] border border-[#e2e8f0] hover:text-[#191f2d]'
                  }`}
                >
                  {t.number}
                </button>
              ))}
            </div>
          </div>

          {/* Standee Preview Card */}
          <div className="bg-white rounded-[24px] border border-[#e2e8f0] p-6 shadow-sm flex flex-col items-center text-center space-y-4">
            <div>
              <div className="text-xs font-bold text-[#ea580c] uppercase tracking-wider">
                {currentOutlet.name}
              </div>
              <div className="text-[11px] text-[#64748b] mt-0.5">Contactless Dine-in Ordering</div>
            </div>

            {/* Table Badge */}
            <div className="px-5 py-1.5 rounded-full bg-[#191f2d] text-white font-extrabold text-sm tracking-widest shadow-xs">
              TABLE {selectedTable.number}
            </div>

            {/* Real Scannable QR Code */}
            <div className="p-3 bg-white rounded-2xl border-2 border-dashed border-[#cbd5e1] shadow-inner flex items-center justify-center">
              {qrDataUrl ? (
                <img 
                  src={qrDataUrl} 
                  alt={`QR code for Table ${selectedTable.number}`} 
                  className="w-52 h-52 object-contain rounded-lg"
                />
              ) : (
                <div className="w-52 h-52 flex items-center justify-center text-xs text-[#94a3b8]">
                  Generating QR...
                </div>
              )}
            </div>

            <div className="space-y-1">
              <div className="text-xs font-bold text-[#191f2d]">
                Scan with your phone camera to order
              </div>
              <div className="text-[11px] text-[#64748b]">
                Orders placed here directly ring on POS and send tickets to KDS
              </div>
            </div>

            {/* Target URL Box */}
            <div className="w-full flex items-center justify-between p-2.5 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] text-xs">
              <span className="font-mono text-[#ea580c] truncate max-w-[280px]">
                {targetUrl}
              </span>
              <button
                onClick={handleCopyLink}
                className="p-1 rounded-lg hover:bg-white text-[#64748b] hover:text-[#191f2d] transition-colors"
                title="Copy URL"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-[#eef1f6] bg-white flex items-center justify-between">
          <button
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white border border-[#cbd5e1] hover:bg-[#f1f5f9] text-[#191f2d] font-bold text-xs shadow-xs transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 text-[#64748b]" />
            <span>Print Standee</span>
          </button>

          <a
            href={`/order/${selectedTable.number}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#ea580c] hover:bg-[#d94e08] text-white font-bold text-xs shadow-sm transition-transform active:scale-95 cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Open Customer Site (Table {selectedTable.number})</span>
          </a>
        </div>
      </div>
    </div>
  );
};

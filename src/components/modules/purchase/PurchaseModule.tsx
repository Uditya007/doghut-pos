'use client';

import React, { useState } from 'react';
import { 
  ShoppingBag, 
  Truck, 
  Plus, 
  CheckCircle2, 
  Search, 
  Building2, 
  FileText, 
  ArrowDownLeft,
  Clock,
  Check
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';
import { PurchaseOrder, Supplier } from '@/types';

export const PurchaseModule: React.FC = () => {
  const { purchaseOrders, suppliers, inventory, currentOutletId } = useRestroStore();
  const [activeTab, setActiveTab] = useState<'PO_LIST' | 'SUPPLIERS'>('PO_LIST');
  const [searchQuery, setSearchQuery] = useState('');

  // GRN Modal
  const [selectedPoForGrn, setSelectedPoForGrn] = useState<PurchaseOrder | null>(null);
  const [grnNumber, setGrnNumber] = useState('GRN-2026-101');
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('');

  const filteredPos = purchaseOrders.filter(
    (po) => po.poNumber.toLowerCase().includes(searchQuery.toLowerCase()) || po.supplierName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalOutstanding = suppliers.reduce((acc, s) => acc + s.outstandingBalance, 0);

  const handleCommitGrn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPoForGrn) return;

    restroStore.receiveGoodsReceivedNote(
      selectedPoForGrn.id,
      grnNumber,
      supplierInvoiceNo || `INV-SUP-${Math.floor(1000 + Math.random() * 9000)}`
    );
    setSelectedPoForGrn(null);
  };

  // Quick Create PO simulation
  const handleCreateMockPO = () => {
    const supplier = suppliers[0];
    const invItem = inventory[0];
    const newPO: PurchaseOrder = {
      id: `po-${Date.now()}`,
      outletId: currentOutletId,
      poNumber: `PO-2026-${Math.floor(100 + Math.random() * 900)}`,
      supplierId: supplier.id,
      supplierName: supplier.name,
      items: [
        {
          inventoryItemId: invItem.id,
          itemName: invItem.name,
          quantityOrdered: 20,
          quantityReceived: 0,
          unit: invItem.unit,
          unitRate: invItem.costPricePerUnit,
          gstRate: 0,
          totalAmount: 20 * invItem.costPricePerUnit,
        },
      ],
      subtotal: 20 * invItem.costPricePerUnit,
      taxAmount: 0,
      grandTotal: 20 * invItem.costPricePerUnit,
      status: 'ORDERED',
      expectedDeliveryDate: '2026-11-20',
      createdDate: new Date().toISOString(),
      paymentStatus: 'UNPAID',
    };

    restroStore.getState().purchaseOrders.unshift(newPO);
    restroStore.showNotification('Purchase Order Raised', `PO ${newPO.poNumber} sent to ${supplier.name}`, 'success');
  };

  return (
    <div className="flex-1 flex flex-col bg-[#f4f5f9] text-[#191f2d] overflow-hidden select-none">
      {/* Top Header */}
      <div className="p-6 border-b border-[#eef1f6] bg-white space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <Truck className="w-6 h-6 text-[#ea580c]" />
              <h2 className="text-xl font-extrabold text-[#191f2d]">Purchase & Procurement Manager</h2>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                Auto-Replenish Inventory on GRN
              </span>
            </div>
            <p className="text-xs text-[#8e9bb0] mt-1">
              PO lifecycle, Goods Received Notes (GRN) & vendor accounts payable tracking
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleCreateMockPO}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Raise Purchase Order</span>
            </button>

            {/* Sub-tabs */}
            <div className="flex bg-[#f4f5f9] p-1 rounded-xl border border-[#eef1f6] text-xs">
              <button
                onClick={() => setActiveTab('PO_LIST')}
                className={`px-3.5 py-2 rounded-lg font-bold transition-colors cursor-pointer ${
                  activeTab === 'PO_LIST' ? 'bg-[#fff4ed] text-[#ea580c] border border-[#fed7aa] shadow-sm' : 'text-[#64748b] hover:text-[#191f2d]'
                }`}
              >
                Purchase Orders ({purchaseOrders.length})
              </button>
              <button
                onClick={() => setActiveTab('SUPPLIERS')}
                className={`px-3.5 py-2 rounded-lg font-bold transition-colors cursor-pointer ${
                  activeTab === 'SUPPLIERS' ? 'bg-[#fff4ed] text-[#ea580c] border border-[#fed7aa] shadow-sm' : 'text-[#64748b] hover:text-[#191f2d]'
                }`}
              >
                Suppliers ({suppliers.length})
              </button>
            </div>
          </div>
        </div>

        {/* Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-[#f8fafc] border border-[#eef1f6]">
            <div className="text-xs text-[#8e9bb0] font-medium">Pending Supplier Accounts Payable</div>
            <div className="text-2xl font-black text-rose-600 mt-0.5">
              ₹{totalOutstanding.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-[#8e9bb0] mt-0.5">Across {suppliers.length} active registered vendors</div>
          </div>

          <div className="p-5 rounded-2xl bg-[#f8fafc] border border-[#eef1f6]">
            <div className="text-xs text-[#8e9bb0] font-medium">Orders Awaiting Inward GRN</div>
            <div className="text-2xl font-black text-[#ea580c] mt-0.5">
              {purchaseOrders.filter((p) => p.status === 'ORDERED').length} Shipments
            </div>
            <div className="text-[11px] text-[#8e9bb0] mt-0.5">Ready for gate receiving</div>
          </div>

          <div className="p-5 rounded-2xl bg-[#f8fafc] border border-[#eef1f6]">
            <div className="text-xs text-[#8e9bb0] font-medium">Total Procurement YTD</div>
            <div className="text-2xl font-black text-emerald-600 mt-0.5">
              ₹{purchaseOrders.reduce((acc, p) => acc + p.grandTotal, 0).toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-[#8e9bb0] mt-0.5">100% matched with inventory inward logs</div>
          </div>
        </div>
      </div>

      {/* PO LIST TAB */}
      {activeTab === 'PO_LIST' && (
        <div className="flex-1 p-6 overflow-y-auto">
          <div className="rounded-[24px] border border-[#eef1f6] bg-white overflow-hidden shadow-sm">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#f1f4f8] bg-[#f8fafc] text-[#64748b] font-bold text-[11px]">
                  <th className="p-4">PO Number</th>
                  <th className="p-4">Supplier Name</th>
                  <th className="p-4">Items Summary</th>
                  <th className="p-4 text-right">PO Total</th>
                  <th className="p-4 text-center">GRN Status</th>
                  <th className="p-4 text-center">Payment</th>
                  <th className="p-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f4f8]">
                {filteredPos.map((po) => (
                  <tr key={po.id} className="hover:bg-[#f8fafc] transition-colors">
                    <td className="p-4">
                      <div className="font-bold text-[#191f2d] text-sm">{po.poNumber}</div>
                      <div className="text-[10px] text-[#8e9bb0] font-mono">
                        {new Date(po.createdDate).toLocaleDateString('en-IN')}
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="font-semibold text-[#191f2d]">{po.supplierName}</div>
                      {po.grnNumber && <div className="text-[10px] text-[#ea580c] font-bold">Ref: {po.grnNumber}</div>}
                    </td>
                    <td className="p-4 text-[#475569]">
                      {po.items.map((it) => `${it.quantityOrdered} ${it.unit} ${it.itemName}`).join(', ')}
                    </td>
                    <td className="p-4 text-right font-black text-[#ea580c] text-sm">
                      ₹{po.grandTotal.toLocaleString('en-IN')}
                    </td>
                    <td className="p-4 text-center">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        po.status === 'GRN_RECEIVED'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-[#fff4ed] text-[#ea580c] border border-[#fed7aa]'
                      }`}>
                        {po.status === 'GRN_RECEIVED' ? '✓ Received & Stocked' : 'Pending Inward'}
                      </span>
                    </td>
                    <td className="p-4 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        po.paymentStatus === 'PAID' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}>
                        {po.paymentStatus}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      {po.status !== 'GRN_RECEIVED' ? (
                        <button
                          onClick={() => {
                            setSelectedPoForGrn(po);
                            setGrnNumber(`GRN-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`);
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
                        >
                          Receive GRN
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#8e9bb0]">Stock Inward Done</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUPPLIERS TAB */}
      {activeTab === 'SUPPLIERS' && (
        <div className="flex-1 p-6 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {suppliers.map((s) => (
              <div key={s.id} className="p-6 rounded-2xl bg-white border border-[#eef1f6] shadow-sm space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-extrabold text-base text-[#191f2d]">{s.name}</h3>
                    <p className="text-xs text-[#8e9bb0] mt-0.5">{s.address}</p>
                    <div className="text-[11px] text-[#8e9bb0] mt-1">GSTIN: {s.gstin || 'Unregistered'}</div>
                  </div>
                  <span className="text-xs px-2.5 py-1 rounded-lg bg-[#f4f5f9] font-bold text-[#475569] border border-[#e2e8f0]">
                    {s.paymentTerms}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-[#f8fafc] border border-[#f1f4f8] flex items-center justify-between text-xs">
                  <span className="text-[#64748b] font-medium">Outstanding Balance Payable:</span>
                  <span className="font-black text-rose-600 text-sm">
                    ₹{s.outstandingBalance.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="text-xs text-[#8e9bb0]">
                  <span className="font-semibold text-[#191f2d]">Supplied Products: </span>
                  {s.suppliedItems.join(', ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* GRN Receipt Modal */}
      {selectedPoForGrn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <form onSubmit={handleCommitGrn} className="bg-white border border-[#e8ecf2] rounded-3xl w-full max-w-lg p-6 space-y-4 shadow-xl">
            <h3 className="font-extrabold text-base text-[#191f2d]">
              Process Goods Received Note (GRN)
            </h3>
            <p className="text-xs text-[#8e9bb0]">
              Receiving shipment for PO <strong className="text-[#ea580c]">{selectedPoForGrn.poNumber}</strong> from {selectedPoForGrn.supplierName}
            </p>

            <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#f1f4f8] space-y-2 text-xs">
              <div className="font-bold text-[#191f2d]">Items being received into kitchen store:</div>
              {selectedPoForGrn.items.map((it) => (
                <div key={it.inventoryItemId} className="flex justify-between text-[#334155]">
                  <span>{it.itemName}</span>
                  <span className="font-mono font-bold text-[#ea580c]">+{it.quantityOrdered} {it.unit}</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[#191f2d] block mb-1">Generated GRN #</label>
                <input
                  type="text"
                  required
                  value={grnNumber}
                  onChange={(e) => setGrnNumber(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#e8ecf2] text-xs text-[#191f2d] outline-none font-mono focus:border-[#ea580c]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#191f2d] block mb-1">Supplier Invoice / Challan #</label>
                <input
                  type="text"
                  placeholder="e.g. INV-9941"
                  value={supplierInvoiceNo}
                  onChange={(e) => setSupplierInvoiceNo(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#e8ecf2] text-xs text-[#191f2d] outline-none font-mono focus:border-[#ea580c]"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              ✓ Submitting this GRN will automatically increment live inventory quantities and log an audit trail.
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedPoForGrn(null)}
                className="flex-1 py-2.5 rounded-xl bg-[#f4f5f9] hover:bg-[#e9ecf2] text-[#475569] text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
              >
                Confirm Inward & Replenish Stock
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

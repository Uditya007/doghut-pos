'use client';

import React, { useState, useMemo } from 'react';
import { 
  BarChart3, 
  TrendingUp, 
  Download, 
  Calendar, 
  CreditCard, 
  ShoppingBag, 
  Users, 
  DollarSign,
  PieChart,
  FileSpreadsheet,
  Layers,
  ArrowUpRight
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';

export const ReportingModule: React.FC = () => {
  const { orders, inventory, customers, currentOutletId, outlets } = useRestroStore();
  const [dateRange, setDateRange] = useState<'TODAY' | 'WEEK' | 'MONTH' | 'ALL'>('ALL');
  const [activeReportTab, setActiveReportTab] = useState<'SALES' | 'PROFITABILITY' | 'OPERATIONS'>('SALES');

  const currentOutlet = outlets.find((o) => o.id === currentOutletId) || outlets[0];

  // Completed / billed orders
  const settledOrders = useMemo(() => {
    return orders.filter((o) => o.status === 'COMPLETED' || o.status === 'BILLED' || o.isPaid);
  }, [orders]);

  // Financial aggregates
  const totalGrossSales = settledOrders.reduce((acc, o) => acc + o.subtotal, 0);
  const totalTaxCollected = settledOrders.reduce((acc, o) => acc + o.totalTax, 0);
  const totalDiscountsGiven = settledOrders.reduce((acc, o) => acc + o.billDiscountAmount + o.itemDiscountTotal, 0);
  const totalNetRevenue = settledOrders.reduce((acc, o) => acc + o.finalTotal, 0);
  const averageOrderValue = settledOrders.length > 0 ? totalNetRevenue / settledOrders.length : 0;

  // Payment Breakdown
  const paymentMethodBreakdown = useMemo(() => {
    const stats: Record<string, number> = { CASH: 0, UPI: 0, CREDIT_CARD: 0, ONLINE_GATEWAY: 0 };
    settledOrders.forEach((o) => {
      o.payments.forEach((p) => {
        const method = p.method === 'DEBIT_CARD' ? 'CREDIT_CARD' : p.method;
        stats[method] = (stats[method] || 0) + p.amount;
      });
    });
    return stats;
  }, [settledOrders]);

  // Order Type Breakdown
  const orderTypeBreakdown = useMemo(() => {
    const stats: Record<string, number> = {};
    settledOrders.forEach((o) => {
      stats[o.orderType] = (stats[o.orderType] || 0) + 1;
    });
    return stats;
  }, [settledOrders]);

  // Top Selling Products
  const topProducts = useMemo(() => {
    const map: Record<string, { name: string; qty: number; revenue: number }> = {};
    settledOrders.forEach((o) => {
      o.items.forEach((it) => {
        if (!map[it.productName]) {
          map[it.productName] = { name: it.productName, qty: 0, revenue: 0 };
        }
        map[it.productName].qty += it.quantity;
        map[it.productName].revenue += it.subtotal;
      });
    });
    return Object.values(map).sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  }, [settledOrders]);

  // Export to CSV
  const handleExportCSV = () => {
    const headers = ['Order Number', 'Date', 'Type', 'Table', 'Customer', 'Subtotal', 'Tax', 'Discount', 'Final Total', 'Payment Status'];
    const rows = settledOrders.map((o) => [
      o.orderNumber,
      new Date(o.createdAt).toLocaleString('en-IN'),
      o.orderType,
      o.tableNumber || 'N/A',
      o.customerName || 'Walk-in Guest',
      o.subtotal,
      o.totalTax,
      o.billDiscountAmount,
      o.finalTotal,
      o.isPaid ? 'PAID' : 'PENDING',
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `RestroFlow_Sales_Report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex-1 flex flex-col bg-[#f5f0e8] text-[#5c040e] overflow-hidden select-none">
      {/* Top Bar */}
      <div className="p-6 border-b border-[#e6d9cc] bg-white">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <BarChart3 className="w-6 h-6 text-[#5c040e]" />
              <h2 className="text-xl font-extrabold text-[#5c040e]">Business Intelligence & Financial Reports</h2>
            </div>
            <p className="text-xs text-[#8f5b60] mt-1">
              Deterministic transaction aggregates, gross margin yields and audit reconciliation
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Date filter */}
            <div className="flex bg-[#f5f0e8] p-1 rounded-xl border border-[#e6d9cc] text-xs">
              {(['TODAY', 'WEEK', 'MONTH', 'ALL'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setDateRange(r)}
                  className={`px-3.5 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                    dateRange === r ? 'bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc] shadow-sm' : 'text-[#7b3a41] hover:text-[#5c040e]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            {/* CSV Export */}
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-[#f5f0e8] text-[#5c040e] text-xs font-bold border border-[#e6d9cc] shadow-sm transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#5c040e]" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* 4 Primary Top Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
          <div className="p-5 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc]">
            <div className="text-xs text-[#8f5b60] font-medium">Total Net Revenue</div>
            <div className="text-2xl font-black text-[#5c040e] mt-1">
              ₹{totalNetRevenue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-emerald-600 flex items-center gap-1 mt-1 font-bold">
              <TrendingUp className="w-3.5 h-3.5" />
              From {settledOrders.length} settled orders
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc]">
            <div className="text-xs text-[#8f5b60] font-medium">Average Order Value (AOV)</div>
            <div className="text-2xl font-black text-[#5c040e] mt-1">
              ₹{averageOrderValue.toFixed(2)}
            </div>
            <div className="text-[11px] text-[#8f5b60] mt-1">Per transaction ticket</div>
          </div>

          <div className="p-5 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc]">
            <div className="text-xs text-[#8f5b60] font-medium">Total GST Output Liability</div>
            <div className="text-2xl font-black text-indigo-600 mt-1">
              ₹{totalTaxCollected.toFixed(2)}
            </div>
            <div className="text-[11px] text-[#8f5b60] mt-1">CGST + SGST (Ready for GSTR-1)</div>
          </div>

          <div className="p-5 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc]">
            <div className="text-xs text-[#8f5b60] font-medium">Total Discounts Absorbed</div>
            <div className="text-2xl font-black text-rose-600 mt-1">
              ₹{totalDiscountsGiven.toFixed(2)}
            </div>
            <div className="text-[11px] text-[#8f5b60] mt-1">Bill & coupon concessions</div>
          </div>
        </div>
      </div>

      {/* Main Body */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Payment Method Breakdown Bar */}
          <div className="bg-white border border-[#e6d9cc] rounded-[24px] p-6 shadow-sm space-y-4">
            <h3 className="font-extrabold text-sm text-[#5c040e]">Payment Method Collection Breakdown</h3>
            <div className="space-y-3.5">
              {Object.entries(paymentMethodBreakdown).map(([method, amount]) => {
                const percent = totalNetRevenue > 0 ? (amount / totalNetRevenue) * 100 : 0;
                return (
                  <div key={method} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-[#7b3a41]">{method}</span>
                      <span className="text-[#5c040e] font-bold">₹{amount.toFixed(0)} ({percent.toFixed(1)}%)</span>
                    </div>
                    <div className="w-full bg-[#f5f0e8] h-2.5 rounded-full overflow-hidden border border-[#e6d9cc]">
                      <div
                        className="bg-[#5c040e] h-full rounded-full transition-colors duration-300"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Top Selling Products List */}
          <div className="bg-white border border-[#e6d9cc] rounded-[24px] p-6 shadow-sm space-y-4">
            <h3 className="font-extrabold text-sm text-[#5c040e]">Top 5 Revenue Generating Menu Items</h3>
            <div className="space-y-3">
              {topProducts.map((p, idx) => (
                <div key={p.name} className="flex items-center justify-between text-xs p-3 rounded-xl bg-[#f5f0e8] border border-[#efe6da]">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#f6e8ea] text-[#5c040e] font-bold flex items-center justify-center text-[11px] border border-[#dcb7bc]">
                      {idx + 1}
                    </span>
                    <div>
                      <div className="font-bold text-[#5c040e] line-clamp-1">{p.name}</div>
                      <div className="text-[11px] text-[#8f5b60]">{p.qty} portions sold</div>
                    </div>
                  </div>
                  <div className="text-right font-black text-[#5c040e]">
                    ₹{p.revenue.toFixed(0)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Channel / Order Type Share */}
          <div className="bg-white border border-[#e6d9cc] rounded-[24px] p-6 shadow-sm space-y-4">
            <h3 className="font-extrabold text-sm text-[#5c040e]">Order Channel Share</h3>
            <div className="space-y-2.5">
              {Object.entries(orderTypeBreakdown).map(([type, count]) => {
                const total = settledOrders.length || 1;
                const ratio = ((count / total) * 100).toFixed(0);
                return (
                  <div key={type} className="p-3.5 rounded-xl bg-[#f5f0e8] border border-[#efe6da] flex items-center justify-between text-xs">
                    <div className="font-semibold text-[#5c040e]">{type.replace('_', ' ')}</div>
                    <div className="font-bold text-[#5c040e]">{count} orders ({ratio}%)</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Detailed Transactions Audit Table */}
        <div className="bg-white border border-[#e6d9cc] rounded-[24px] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[#efe6da] bg-[#fcfdfe] flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-[#5c040e]">Live Transactions Ledger</h3>
            <span className="text-xs text-[#8f5b60]">{settledOrders.length} records</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#efe6da] bg-[#f5f0e8] text-[#7b3a41] font-bold text-[11px]">
                  <th className="p-3.5">Invoice / Order #</th>
                  <th className="p-3.5">Channel</th>
                  <th className="p-3.5">Table / Customer</th>
                  <th className="p-3.5 text-right">Subtotal</th>
                  <th className="p-3.5 text-right">GST Output</th>
                  <th className="p-3.5 text-right">Discount</th>
                  <th className="p-3.5 text-right">Grand Total</th>
                  <th className="p-3.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efe6da]">
                {settledOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-[#f5f0e8] transition-colors">
                    <td className="p-3.5">
                      <div className="font-bold text-[#5c040e]">{ord.invoiceNumber || ord.orderNumber}</div>
                      <div className="text-[10px] text-[#8f5b60] font-mono">
                        {new Date(ord.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <span className="px-2 py-0.5 rounded-full bg-[#efe6da] text-[10px] font-semibold text-[#7b3a41] border border-[#e6d9cc]">
                        {ord.orderType}
                      </span>
                    </td>
                    <td className="p-3.5 text-[#7b3a41]">
                      {ord.tableNumber ? `Table ${ord.tableNumber}` : ord.customerName || 'Walk-in'}
                    </td>
                    <td className="p-3.5 text-right text-[#7b3a41]">₹{ord.subtotal.toFixed(2)}</td>
                    <td className="p-3.5 text-right text-[#8f5b60]">₹{ord.totalTax.toFixed(2)}</td>
                    <td className="p-3.5 text-right text-emerald-600 font-semibold">
                      {ord.billDiscountAmount > 0 ? `-₹${ord.billDiscountAmount.toFixed(2)}` : '—'}
                    </td>
                    <td className="p-3.5 text-right font-black text-[#5c040e]">₹{ord.finalTotal.toFixed(2)}</td>
                    <td className="p-3.5 text-center">
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                        {ord.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

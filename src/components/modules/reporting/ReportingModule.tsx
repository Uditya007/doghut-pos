'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  TrendingUp,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';
import { Order } from '@/types';
import {
  SalesPeriod,
  computePeriodSalesSummary,
  computeProductBreakdown,
  filterOrdersByPeriod,
  getTableBookingDetails,
  isSettledSaleOrder,
} from '@/lib/sales-report-utils';

export const ReportingModule: React.FC = () => {
  const { orders } = useRestroStore();
  const [dateRange, setDateRange] = useState<SalesPeriod>('TODAY');
  const [selectedTableFilter, setSelectedTableFilter] = useState<string>('ALL');

  // Ensure historical Day / Week / Month orders stored on server/Supabase are synced when opening Reports
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/orders?ts=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!Array.isArray(data.orders) || cancelled) return;

        const existingById = new Map(restroStore.getState().orders.map((o) => [o.id, o]));
        data.orders.forEach((srvOrd: Order) => {
          if (restroStore.isOrderCancelled(srvOrd.id) || restroStore.isOrderSyncPending(srvOrd.id)) return;
          const local = existingById.get(srvOrd.id);
          if (!local && srvOrd.status !== 'CANCELLED') {
            restroStore.saveOrder(srvOrd, { fromServer: true });
          } else if (local && new Date(srvOrd.updatedAt || 0).getTime() > new Date(local.updatedAt || 0).getTime()) {
            restroStore.saveOrder(srvOrd, { fromServer: true });
          }
        });
      } catch (err) {
        console.error('Report server sync error:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // All settled/paid orders across all dates
  const allSettledOrders = useMemo(() => {
    return orders
      .filter(isSettledSaleOrder)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders]);

  // Period comparison summary: Today vs This Week (7d) vs This Month vs All-Time
  const periodSummaries = useMemo(
    () => computePeriodSalesSummary(allSettledOrders),
    [allSettledOrders]
  );

  // Active running (not yet settled) table bookings so staff see who currently booked which table
  const activeBookedOrders = useMemo(() => {
    return orders
      .filter(
        (o) =>
          o.status !== 'PAID' &&
          o.status !== 'COMPLETED' &&
          o.status !== 'CANCELLED' &&
          (o.tableNumber || o.tableId || o.customerName)
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders]);

  // Orders filtered by selected date range + optional table filter
  const settledOrders = useMemo(() => {
    const byDate = filterOrdersByPeriod(allSettledOrders, dateRange);
    if (selectedTableFilter === 'ALL') return byDate;
    return byDate.filter((o) => getTableBookingDetails(o).tableLabel === selectedTableFilter);
  }, [allSettledOrders, dateRange, selectedTableFilter]);

  const availableTableFilters = useMemo(() => {
    const labels = new Set<string>();
    allSettledOrders.forEach((o) => labels.add(getTableBookingDetails(o).tableLabel));
    return ['ALL', ...Array.from(labels).sort()];
  }, [allSettledOrders]);

  // Financial aggregates for the selected period
  const totalTaxCollected = settledOrders.reduce((acc, o) => acc + (o.totalTax || 0), 0);
  const totalDiscountsGiven = settledOrders.reduce(
    (acc, o) => acc + (o.billDiscountAmount || 0) + (o.itemDiscountTotal || 0),
    0
  );
  const totalNetRevenue = settledOrders.reduce((acc, o) => acc + (o.finalTotal || 0), 0);
  const totalPortionsSold = settledOrders.reduce(
    (acc, o) => acc + (o.items || []).reduce((s, it) => s + (it.quantity || 1), 0),
    0
  );
  const averageOrderValue = settledOrders.length > 0 ? totalNetRevenue / settledOrders.length : 0;

  // Payment Breakdown
  const paymentMethodBreakdown = useMemo(() => {
    const stats: Record<string, number> = { CASH: 0, UPI: 0, CREDIT_CARD: 0, ONLINE_GATEWAY: 0 };
    settledOrders.forEach((o) => {
      (o.payments || []).forEach((p) => {
        const method = p.method === 'DEBIT_CARD' ? 'CREDIT_CARD' : p.method;
        stats[method] = (stats[method] || 0) + p.amount;
      });
    });
    return stats;
  }, [settledOrders]);

  // Order Type Breakdown
  const orderTypeBreakdown = useMemo(() => {
    const stats: Record<string, { count: number; revenue: number }> = {};
    settledOrders.forEach((o) => {
      if (!stats[o.orderType]) stats[o.orderType] = { count: 0, revenue: 0 };
      stats[o.orderType].count += 1;
      stats[o.orderType].revenue += o.finalTotal || 0;
    });
    return stats;
  }, [settledOrders]);

  // Complete Food & Beverage Item Sales Breakdown
  const soldProducts = useMemo(() => computeProductBreakdown(settledOrders), [settledOrders]);

  // Export CSV with Table & Booked By (Customer Name + Phone)
  const handleExportCSV = () => {
    const headers = [
      'Order Number',
      'Date',
      'Channel',
      'Table',
      'Booked By (Name)',
      'Phone',
      'Items Ordered',
      'Subtotal',
      'Tax',
      'Discount',
      'Final Total',
      'Payment Status',
    ];
    const rows = settledOrders.map((o) => {
      const booking = getTableBookingDetails(o);
      const itemsText = (o.items || []).map((it) => `${it.quantity}x ${it.productName}`).join(' | ');
      return [
        o.invoiceNumber || o.orderNumber,
        `"${new Date(o.createdAt).toLocaleString('en-IN')}"`,
        o.orderType,
        `"${booking.tableLabel}"`,
        `"${booking.bookedByName.replace(/"/g, '""')}"`,
        `"${booking.bookedByPhone}"`,
        `"${itemsText.replace(/"/g, '""')}"`,
        (o.subtotal || 0).toFixed(2),
        (o.totalTax || 0).toFixed(2),
        ((o.billDiscountAmount || 0) + (o.itemDiscountTotal || 0)).toFixed(2),
        (o.finalTotal || 0).toFixed(2),
        o.isPaid ? 'PAID' : o.status,
      ];
    });

    const csvContent =
      'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `DoGhut_Sales_${dateRange}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatINR = (val: number) =>
    `₹${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div className="flex-1 flex flex-col bg-[#f5f0e8] text-[#5c040e] overflow-y-auto select-none pb-24 md:pb-8">
      {/* Top Bar + Day / Week / Month / All Summary Cards */}
      <div className="p-4 sm:p-6 border-b border-[#e6d9cc] bg-white">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <BarChart3 className="w-6 h-6 text-[#5c040e] shrink-0" />
              <h2 className="text-lg sm:text-xl font-extrabold text-[#5c040e]">
                दोghut Sales &amp; Table Booking Reports
              </h2>
            </div>
            <p className="text-xs text-[#8f5b60] mt-1">
              Day, Week &amp; Month stored sales totals, food item sales, and table booking guest names
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Working Date Range Filter */}
            <div className="flex bg-[#f5f0e8] p-1 rounded-xl border border-[#e6d9cc] text-xs">
              {(['TODAY', 'WEEK', 'MONTH', 'ALL'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setDateRange(r)}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                    dateRange === r
                      ? 'bg-[#5c040e] text-[#f5f0e8] shadow-xs'
                      : 'text-[#7b3a41] hover:text-[#5c040e]'
                  }`}
                >
                  {r === 'TODAY' ? 'Day (Today)' : r === 'WEEK' ? 'Week (7d)' : r === 'MONTH' ? 'Month' : 'All'}
                </button>
              ))}
            </div>

            {/* CSV Export */}
            <button
              type="button"
              onClick={handleExportCSV}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-[#f5f0e8] text-[#5c040e] text-xs font-bold border border-[#e6d9cc] shadow-xs transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#5c040e]" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Always-Visible Day / Week / Month / All-Time Stored Sales Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-5">
          {(['TODAY', 'WEEK', 'MONTH', 'ALL'] as const).map((periodKey) => {
            const metric = periodSummaries[periodKey];
            const isActive = dateRange === periodKey;
            return (
              <button
                key={periodKey}
                type="button"
                onClick={() => setDateRange(periodKey)}
                className={`text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#5c040e] text-[#f5f0e8] border-[#5c040e] shadow-md'
                    : 'bg-[#f5f0e8] text-[#5c040e] border-[#e6d9cc] hover:border-[#5c040e]/50'
                }`}
              >
                <div className={`text-xs font-bold ${isActive ? 'text-[#f5f0e8]/80' : 'text-[#8f5b60]'}`}>
                  {periodKey === 'TODAY'
                    ? "Today's Sale"
                    : periodKey === 'WEEK'
                    ? 'This Week (7 Days)'
                    : periodKey === 'MONTH'
                    ? 'This Month Sale'
                    : 'All-Time Stored Sale'}
                </div>
                <div className="text-xl sm:text-2xl font-black mt-1 tabular-nums">
                  {formatINR(metric.revenue)}
                </div>
                <div
                  className={`text-[11px] mt-1 font-semibold flex items-center gap-1.5 ${
                    isActive ? 'text-amber-200' : 'text-emerald-700'
                  }`}
                >
                  <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {metric.orderCount} {metric.orderCount === 1 ? 'order' : 'orders'} • {metric.itemsCount} items
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Period Detailed KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-3">
          <div className="p-3.5 rounded-2xl bg-[#fdfbf7] border border-[#e6d9cc]">
            <div className="text-[11px] text-[#8f5b60] font-semibold">Filtered Net Sales ({dateRange})</div>
            <div className="text-lg font-black text-[#5c040e] mt-0.5 tabular-nums">{formatINR(totalNetRevenue)}</div>
            <div className="text-[10px] text-[#7b3a41]">{totalPortionsSold} total portions sold</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#fdfbf7] border border-[#e6d9cc]">
            <div className="text-[11px] text-[#8f5b60] font-semibold">Average Order Value</div>
            <div className="text-lg font-black text-[#5c040e] mt-0.5 tabular-nums">{formatINR(averageOrderValue)}</div>
            <div className="text-[10px] text-[#7b3a41]">Across {settledOrders.length} settled bills</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#fdfbf7] border border-[#e6d9cc]">
            <div className="text-[11px] text-[#8f5b60] font-semibold">Total GST Collected</div>
            <div className="text-lg font-black text-indigo-700 mt-0.5 tabular-nums">{formatINR(totalTaxCollected)}</div>
            <div className="text-[10px] text-[#7b3a41]">CGST + SGST</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#fdfbf7] border border-[#e6d9cc]">
            <div className="text-[11px] text-[#8f5b60] font-semibold">Total Discounts Given</div>
            <div className="text-lg font-black text-rose-700 mt-0.5 tabular-nums">{formatINR(totalDiscountsGiven)}</div>
            <div className="text-[10px] text-[#7b3a41]">Bill &amp; coupon concessions</div>
          </div>
        </div>
      </div>

      {/* Main Body */}
      <div className="p-4 sm:p-6 space-y-6">
        {/* Live Active Table Bookings (Unsettled Running Tables + Booked Name) */}
        {activeBookedOrders.length > 0 && (
          <div className="bg-white border border-[#e6d9cc] rounded-[24px] p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#5c040e]" />
                <h3 className="font-extrabold text-sm text-[#5c040e]">
                  Currently Booked / Running Tables ({activeBookedOrders.length})
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-[#7b3a41]">
                Running Bill Total: {formatINR(activeBookedOrders.reduce((s, o) => s + (o.finalTotal || 0), 0))}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {activeBookedOrders.map((ord) => {
                const booking = getTableBookingDetails(ord);
                return (
                  <div
                    key={ord.id}
                    className="p-3 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded-full bg-[#5c040e] text-[#f5f0e8] text-[10px] font-bold">
                          {booking.tableLabel}
                        </span>
                        <span className="font-extrabold text-[#5c040e] truncate">{booking.bookedByName}</span>
                      </div>
                      <div className="text-[11px] text-[#7b3a41] mt-1 truncate">
                        #{ord.orderNumber}
                        {booking.bookedByPhone ? ` • +91 ${booking.bookedByPhone}` : ''} • {ord.status.replace('_', ' ')}
                      </div>
                    </div>
                    <div className="font-black text-[#5c040e] shrink-0 tabular-nums">
                      {formatINR(ord.finalTotal || 0)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Payment Method Breakdown */}
          <div className="bg-white border border-[#e6d9cc] rounded-[24px] p-5 sm:p-6 shadow-xs space-y-4">
            <h3 className="font-extrabold text-sm text-[#5c040e]">Payment Collection Breakdown</h3>
            <div className="space-y-3.5">
              {Object.entries(paymentMethodBreakdown).map(([method, amount]) => {
                const percent = totalNetRevenue > 0 ? (amount / totalNetRevenue) * 100 : 0;
                return (
                  <div key={method} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-[#7b3a41]">{method.replace('_', ' ')}</span>
                      <span className="text-[#5c040e] font-bold tabular-nums">
                        {formatINR(amount)} ({percent.toFixed(1)}%)
                      </span>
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

          {/* All Sold Food & Beverage Items */}
          <div className="bg-white border border-[#e6d9cc] rounded-[24px] p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-extrabold text-sm text-[#5c040e] flex items-center gap-1.5">
                <UtensilsCrossed className="w-4 h-4" />
                <span>Food &amp; Beverage Item Sales</span>
              </h3>
              <span className="text-[11px] font-bold text-[#8f5b60]">{soldProducts.length} items</span>
            </div>
            {soldProducts.length === 0 ? (
              <div className="text-xs text-[#8f5b60] py-6 text-center bg-[#f5f0e8] rounded-2xl">
                No settled item sales in this period yet.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {soldProducts.map((p, idx) => (
                  <div
                    key={p.name}
                    className="flex items-center justify-between text-xs p-3 rounded-xl bg-[#f5f0e8] border border-[#efe6da]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-[#f6e8ea] text-[#5c040e] font-bold flex items-center justify-center text-[11px] border border-[#dcb7bc] shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-[#5c040e] truncate">{p.name}</div>
                        <div className="text-[11px] text-[#8f5b60]">
                          {p.qty} portions • {p.sharePercent.toFixed(1)}% share
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-black text-[#5c040e] shrink-0 tabular-nums">
                      ₹{p.revenue.toFixed(0)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Order Channel Share */}
          <div className="bg-white border border-[#e6d9cc] rounded-[24px] p-5 sm:p-6 shadow-xs space-y-4">
            <h3 className="font-extrabold text-sm text-[#5c040e]">Order Channel Sales</h3>
            {Object.keys(orderTypeBreakdown).length === 0 ? (
              <div className="text-xs text-[#8f5b60] py-6 text-center bg-[#f5f0e8] rounded-2xl">
                No settled orders in this period yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {Object.entries(orderTypeBreakdown).map(([type, info]) => {
                  const total = settledOrders.length || 1;
                  const ratio = ((info.count / total) * 100).toFixed(0);
                  return (
                    <div
                      key={type}
                      className="p-3.5 rounded-xl bg-[#f5f0e8] border border-[#efe6da] flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-[#5c040e]">{type.replace('_', ' ')}</div>
                        <div className="text-[11px] text-[#8f5b60]">
                          {info.count} orders ({ratio}%)
                        </div>
                      </div>
                      <div className="font-black text-[#5c040e] tabular-nums">{formatINR(info.revenue)}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Detailed Transactions Ledger with Table + Booked By Guest Name */}
        <div className="bg-white border border-[#e6d9cc] rounded-[24px] shadow-xs overflow-hidden">
          <div className="p-4 border-b border-[#efe6da] bg-[#fcfdfe] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-extrabold text-sm text-[#5c040e]">
                Table Booking &amp; Sales Ledger ({settledOrders.length} bills)
              </h3>
              <p className="text-[11px] text-[#8f5b60]">
                Shows every table, the guest name who booked/ordered, items sold, and payment total
              </p>
            </div>
            <select
              value={selectedTableFilter}
              onChange={(e) => setSelectedTableFilter(e.target.value)}
              aria-label="Filter report by table"
              className="px-3 py-1.5 rounded-xl bg-[#f5f0e8] border border-[#e6d9cc] text-xs font-bold text-[#5c040e] outline-none cursor-pointer"
            >
              {availableTableFilters.map((lbl) => (
                <option key={lbl} value={lbl}>
                  {lbl === 'ALL' ? 'All Tables & Channels' : lbl}
                </option>
              ))}
            </select>
          </div>

          {settledOrders.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#8f5b60]">
              No settled orders found for this period. Try selecting Week, Month, or All.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#efe6da] bg-[#f5f0e8] text-[#7b3a41] font-bold text-[11px]">
                    <th className="p-3.5">Invoice / Order #</th>
                    <th className="p-3.5">Table</th>
                    <th className="p-3.5">Booked By (Name)</th>
                    <th className="p-3.5">Items Ordered</th>
                    <th className="p-3.5 text-right">Subtotal</th>
                    <th className="p-3.5 text-right">GST</th>
                    <th className="p-3.5 text-right">Discount</th>
                    <th className="p-3.5 text-right">Grand Total</th>
                    <th className="p-3.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efe6da]">
                  {settledOrders.map((ord) => {
                    const booking = getTableBookingDetails(ord);
                    const itemsText = (ord.items || []).map((it) => `${it.quantity}× ${it.productName}`).join(', ');
                    return (
                      <tr key={ord.id} className="hover:bg-[#f5f0e8]/70 transition-colors">
                        <td className="p-3.5 whitespace-nowrap">
                          <div className="font-bold text-[#5c040e]">{ord.invoiceNumber || ord.orderNumber}</div>
                          <div className="text-[10px] text-[#8f5b60] font-mono">
                            {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                            })}{' '}
                            •{' '}
                            {new Date(ord.createdAt).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </td>
                        <td className="p-3.5 whitespace-nowrap">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#5c040e] text-[#f5f0e8] text-[10px] font-bold">
                            {booking.tableLabel}
                          </span>
                          <div className="text-[10px] text-[#8f5b60] mt-0.5">{ord.orderType.replace('_', ' ')}</div>
                        </td>
                        <td className="p-3.5">
                          <div className="font-extrabold text-[#5c040e]">{booking.bookedByName}</div>
                          {booking.bookedByPhone && (
                            <div className="text-[10px] text-[#7b3a41] font-mono">+91 {booking.bookedByPhone}</div>
                          )}
                        </td>
                        <td className="p-3.5 max-w-[220px]">
                          <div className="text-[#5c040e]/85 line-clamp-2" title={itemsText}>
                            {itemsText || '—'}
                          </div>
                        </td>
                        <td className="p-3.5 text-right text-[#7b3a41] tabular-nums">
                          ₹{(ord.subtotal || 0).toFixed(2)}
                        </td>
                        <td className="p-3.5 text-right text-[#8f5b60] tabular-nums">
                          ₹{(ord.totalTax || 0).toFixed(2)}
                        </td>
                        <td className="p-3.5 text-right text-emerald-700 font-semibold tabular-nums">
                          {ord.billDiscountAmount > 0 ? `-₹${ord.billDiscountAmount.toFixed(2)}` : '—'}
                        </td>
                        <td className="p-3.5 text-right font-black text-[#5c040e] tabular-nums">
                          ₹{(ord.finalTotal || 0).toFixed(2)}
                        </td>
                        <td className="p-3.5 text-center whitespace-nowrap">
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                            {ord.isPaid ? 'PAID' : ord.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

'use client';

import React, { useState } from 'react';
import { 
  Users, 
  Crown, 
  Search, 
  Gift, 
  Phone, 
  Mail, 
  Calendar, 
  Award, 
  Sparkles,
  ShoppingBag,
  Tag,
  Star
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { Customer } from '@/types';

export const CrmModule: React.FC = () => {
  const { customers, orders } = useRestroStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTier, setSelectedTier] = useState<string>('ALL');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(customers[0] || null);

  const filteredCustomers = customers.filter((c) => {
    const matchSearch = c.name.toLowerCase().includes(searchQuery.toLowerCase()) || c.phone.includes(searchQuery);
    const matchTier = selectedTier === 'ALL' || c.tier === selectedTier;
    return matchSearch && matchTier;
  });

  const totalLoyaltyPointsIssued = customers.reduce((acc, c) => acc + c.loyaltyPoints, 0);
  const totalCustomerSpend = customers.reduce((acc, c) => acc + c.totalSpend, 0);

  // Customer order history
  const customerOrders = selectedCustomer
    ? orders.filter((o) => o.customerPhone === selectedCustomer.phone)
    : [];

  return (
    <div className="flex-1 flex flex-col bg-[#f4f5f9] text-[#191f2d] overflow-hidden select-none">
      {/* Top Banner */}
      <div className="p-6 border-b border-[#eef1f6] bg-white">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <Users className="w-6 h-6 text-[#ea580c]" />
              <h2 className="text-xl font-extrabold text-[#191f2d]">CRM & Guest Loyalty Management</h2>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                Omnichannel Single Guest Profile
              </span>
            </div>
            <p className="text-xs text-[#8e9bb0] mt-1">
              Automated visit frequency tracking, tier upgrades & loyalty rewards redemption
            </p>
          </div>

          <div className="flex items-center gap-4">
            <div className="p-4 rounded-2xl bg-[#f8fafc] border border-[#eef1f6] text-right">
              <div className="text-[11px] text-[#8e9bb0] font-medium">Circulating Loyalty Points</div>
              <div className="text-lg font-black text-[#ea580c]">{totalLoyaltyPointsIssued.toLocaleString('en-IN')} Pts</div>
            </div>
            <div className="p-4 rounded-2xl bg-[#f8fafc] border border-[#eef1f6] text-right">
              <div className="text-[11px] text-[#8e9bb0] font-medium">Tracked Guest LTV</div>
              <div className="text-lg font-black text-emerald-600">₹{totalCustomerSpend.toLocaleString('en-IN')}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="flex-1 flex overflow-hidden p-6 gap-6">
        {/* Customer Directory List */}
        <div className="w-96 bg-white border border-[#eef1f6] rounded-[24px] shadow-sm flex flex-col shrink-0 overflow-hidden">
          {/* Search & Filter */}
          <div className="p-4 border-b border-[#f1f4f8] bg-[#fcfdfe] space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#8e9bb0] absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Search phone or guest name"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white border border-[#e8ecf2] text-xs text-[#191f2d] placeholder-[#8e9bb0] outline-none shadow-sm focus:border-[#ea580c]"
              />
            </div>

            <div className="flex gap-1 overflow-x-auto pb-1 scrollbar-none text-[11px]">
              {['ALL', 'PLATINUM', 'GOLD', 'SILVER', 'BRONZE'].map((tier) => (
                <button
                  key={tier}
                  onClick={() => setSelectedTier(tier)}
                  className={`px-3 py-1.5 rounded-full font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    selectedTier === tier 
                      ? 'bg-[#fff4ed] text-[#ea580c] border border-[#fed7aa] shadow-sm' 
                      : 'bg-[#f4f5f9] text-[#64748b] hover:bg-[#e9ecf2]'
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>
          </div>

          {/* List items */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {filteredCustomers.map((c) => {
              const isSelected = selectedCustomer?.id === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedCustomer(c)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#fff4ed] text-[#ea580c] font-bold border-[#ea580c] shadow-sm'
                      : 'bg-[#f8fafc] text-[#334155] border-[#e2e8f0] hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-[#191f2d]">{c.name}</span>
                    <span
                      className={`text-[9px] px-2 py-0.5 rounded-full font-bold ${
                        isSelected
                          ? 'bg-[#ea580c] text-white'
                          : c.tier === 'PLATINUM'
                          ? 'bg-purple-50 text-purple-700 border border-purple-200'
                          : c.tier === 'GOLD'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-[#f1f5f9] text-[#475569] border border-[#e2e8f0]'
                      }`}
                    >
                      {c.tier}
                    </span>
                  </div>
                  <div className="flex justify-between items-center mt-1 text-[11px] text-[#64748b]">
                    <span>{c.phone}</span>
                    <span className="font-semibold text-[#191f2d]">₹{c.totalSpend.toLocaleString('en-IN')} spend</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Customer Profile Detail */}
        {selectedCustomer ? (
          <div className="flex-1 bg-white border border-[#eef1f6] rounded-[24px] p-6 shadow-sm flex flex-col overflow-y-auto space-y-6">
            {/* Header info */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#f1f4f8] gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-[#fff4ed] border border-[#fed7aa] flex items-center justify-center text-[#ea580c] font-bold text-lg">
                  {selectedCustomer.name.charAt(0)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-[#191f2d]">{selectedCustomer.name}</h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#f1f5f9] text-[#475569] text-[10px] font-bold border border-[#e2e8f0]">
                      {selectedCustomer.tier} Member
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-[#8e9bb0] mt-1">
                    <span className="flex items-center gap-1 font-mono">
                      <Phone className="w-3.5 h-3.5 text-[#8e9bb0]" />
                      +91 {selectedCustomer.phone}
                    </span>
                    {selectedCustomer.email && (
                      <span className="flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5 text-[#8e9bb0]" />
                        {selectedCustomer.email}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                <div className="p-3.5 rounded-2xl bg-[#f8fafc] border border-[#eef1f6] text-right">
                  <div className="text-[10px] text-[#8e9bb0] font-medium">Available Points</div>
                  <div className="text-xl font-black text-[#ea580c]">{selectedCustomer.loyaltyPoints} Pts</div>
                  <div className="text-[9px] text-[#8e9bb0]">Worth ₹{(selectedCustomer.loyaltyPoints * 0.5).toFixed(0)}</div>
                </div>
              </div>
            </div>

            {/* Quick Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-[#f8fafc] border border-[#eef1f6]">
                <div className="text-[11px] text-[#8e9bb0]">Total Visits / Orders</div>
                <div className="text-xl font-bold text-[#191f2d] mt-0.5">{selectedCustomer.totalOrders} visits</div>
              </div>
              <div className="p-4 rounded-2xl bg-[#f8fafc] border border-[#eef1f6]">
                <div className="text-[11px] text-[#8e9bb0]">Average Spend per Visit</div>
                <div className="text-xl font-bold text-emerald-600 mt-0.5">
                  ₹{selectedCustomer.totalOrders > 0 ? (selectedCustomer.totalSpend / selectedCustomer.totalOrders).toFixed(0) : 0}
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-[#f8fafc] border border-[#eef1f6]">
                <div className="text-[11px] text-[#8e9bb0]">Customer Tags</div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {selectedCustomer.tags.map((t) => (
                    <span key={t} className="px-2.5 py-0.5 rounded-full bg-[#f1f5f9] text-[#475569] text-[10px] font-semibold border border-[#e2e8f0]">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Guest Notes & Dining Preferences */}
            <div className="p-4 rounded-2xl bg-[#f8fafc] border border-[#eef1f6] space-y-1 text-xs">
              <div className="font-bold text-[#ea580c]">Dining Preferences & Staff Notes:</div>
              <div className="text-[#475569] leading-relaxed">
                {selectedCustomer.notes || 'No special dietary preferences logged yet.'}
              </div>
              {selectedCustomer.address && (
                <div className="text-[#8e9bb0] text-[11px] pt-1">Delivery Address: {selectedCustomer.address}</div>
              )}
            </div>

            {/* Order History */}
            <div>
              <h4 className="text-xs font-bold text-[#191f2d] mb-2">
                Order & Billing History ({customerOrders.length})
              </h4>
              <div className="rounded-2xl border border-[#eef1f6] overflow-hidden bg-white shadow-sm">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#f1f4f8] bg-[#f8fafc] text-[#64748b] font-bold">
                      <th className="p-3.5">Order / Bill #</th>
                      <th className="p-3.5">Date</th>
                      <th className="p-3.5">Channel</th>
                      <th className="p-3.5 text-right">Bill Total</th>
                      <th className="p-3.5 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1f4f8]">
                    {customerOrders.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-4 text-center text-[#8e9bb0]">
                          No past orders linked to this phone yet.
                        </td>
                      </tr>
                    ) : (
                      customerOrders.map((ord) => (
                        <tr key={ord.id} className="hover:bg-[#f8fafc] transition-colors">
                          <td className="p-3.5 font-bold text-[#191f2d]">{ord.invoiceNumber || ord.orderNumber}</td>
                          <td className="p-3.5 text-[#8e9bb0]">{new Date(ord.createdAt).toLocaleDateString('en-IN')}</td>
                          <td className="p-3.5 font-mono text-[11px] text-[#475569]">{ord.orderType}</td>
                          <td className="p-3.5 text-right font-black text-[#ea580c]">₹{ord.finalTotal}</td>
                          <td className="p-3.5 text-center">
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              {ord.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-[#8e9bb0] text-xs">
            Select a guest to inspect CRM profile
          </div>
        )}
      </div>
    </div>
  );
};

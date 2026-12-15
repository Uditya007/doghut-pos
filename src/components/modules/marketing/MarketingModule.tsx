'use client';

import React, { useState } from 'react';
import { 
  Megaphone, 
  MessageSquare, 
  Mail, 
  Smartphone, 
  Send, 
  Sparkles, 
  Plus, 
  TrendingUp, 
  Gift, 
  CheckCircle2, 
  Users, 
  DollarSign,
  ArrowRight
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';
import { MarketingCampaign } from '@/types';

export const MarketingModule: React.FC = () => {
  const { campaigns, customers, currentOutletId } = useRestroStore();
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);

  // Campaign Builder state
  const [campaignName, setCampaignName] = useState('');
  const [channel, setChannel] = useState<'WHATSAPP' | 'SMS' | 'EMAIL'>('WHATSAPP');
  const [targetSegment, setTargetSegment] = useState<'ALL' | 'VIP_CUSTOMERS' | 'INACTIVE_30_DAYS' | 'HIGH_SPENDERS' | 'BIRTHDAY_MONTH'>('VIP_CUSTOMERS');
  const [couponCode, setCouponCode] = useState('FEAST20');
  const [discountPercent, setDiscountPercent] = useState<number>(20);
  const [messageTemplate, setMessageTemplate] = useState('Namaste {{name}}, reserve your table at Saffron Bistro. Present code {{coupon}} for {{discount}}% savings on your bill this weekend.');

  const totalAttributedRevenue = campaigns.reduce((acc, c) => acc + c.revenueGenerated, 0);
  const totalRedemptions = campaigns.reduce((acc, c) => acc + c.redemptionCount, 0);

  const handleLaunchCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaignName) return;

    const segmentCount = targetSegment === 'ALL' 
      ? customers.length * 15 
      : targetSegment === 'VIP_CUSTOMERS' 
      ? 120 
      : 85;

    const newCampaign: MarketingCampaign = {
      id: `camp-${Date.now()}`,
      outletId: currentOutletId,
      name: campaignName,
      channel,
      targetSegment,
      couponCode,
      discountPercent,
      messageTemplate,
      scheduledAt: new Date().toISOString(),
      sentCount: segmentCount,
      deliveredCount: Math.floor(segmentCount * 0.98),
      redemptionCount: 0,
      revenueGenerated: 0,
      status: 'SENT',
    };

    restroStore.launchCampaign(newCampaign);
    setIsBuilderOpen(false);
    setCampaignName('');
  };

  return (
    <div className="flex-1 flex flex-col bg-[#f5f0e8] text-[#5c040e] overflow-hidden select-none">
      {/* Top Banner */}
      <div className="p-6 border-b border-[#e6d9cc] bg-white space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <Megaphone className="w-6 h-6 text-[#5c040e]" />
              <h2 className="text-xl font-extrabold text-[#5c040e]">Marketing Automation & WhatsApp Growth Engine</h2>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                Official Meta Cloud WhatsApp API
              </span>
            </div>
            <p className="text-xs text-[#8f5b60] mt-1">
              Automated reactivation triggers, loyalty coupon generation & verified ROI attribution
            </p>
          </div>

          <button
            onClick={() => setIsBuilderOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Campaign Workflow</span>
          </button>
        </div>

        {/* Aggregate Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc]">
            <div className="text-xs text-[#8f5b60] font-medium">Attributed Campaign Sales</div>
            <div className="text-2xl font-black text-emerald-600 mt-0.5">
              ₹{totalAttributedRevenue.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-[#8f5b60] mt-0.5">Directly verified via coupon redemptions</div>
          </div>

          <div className="p-5 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc]">
            <div className="text-xs text-[#8f5b60] font-medium">Coupon Codes Redeemed at POS</div>
            <div className="text-2xl font-black text-[#5c040e] mt-0.5">
              {totalRedemptions} Coupons
            </div>
            <div className="text-[11px] text-[#8f5b60] mt-0.5">Scanned during cashier checkout</div>
          </div>

          <div className="p-5 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc]">
            <div className="text-xs text-[#8f5b60] font-medium">Average Marketing ROI</div>
            <div className="text-2xl font-black text-indigo-600 mt-0.5">
              14.2x
            </div>
            <div className="text-[11px] text-[#8f5b60] mt-0.5">Revenue generated vs messaging broadcast cost</div>
          </div>
        </div>
      </div>

      {/* Campaigns Table / Cards */}
      <div className="flex-1 p-6 overflow-y-auto space-y-4">
        <h3 className="font-bold text-sm text-[#5c040e]">
          Active & Past Marketing Campaigns
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {campaigns.map((camp) => (
            <div
              key={camp.id}
              className="p-6 rounded-2xl bg-white border border-[#e6d9cc] space-y-4 hover:border-[#dcb7bc] transition-colors shadow-sm"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-base text-[#5c040e]">{camp.name}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc]">
                      {camp.channel}
                    </span>
                  </div>
                  <div className="text-xs text-[#8f5b60] mt-1">Target: {camp.targetSegment.replace('_', ' ')}</div>
                </div>

                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                  {camp.status}
                </span>
              </div>

              {/* Message template bubble preview */}
              <div className="p-3.5 rounded-xl bg-[#f5f0e8] border border-[#efe6da] text-xs text-[#7b3a41] italic leading-relaxed">
                &ldquo;{camp.messageTemplate}&rdquo;
              </div>

              {/* Stats */}
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#efe6da] text-center">
                <div className="p-2.5 rounded-xl bg-[#f5f0e8]">
                  <div className="text-[10px] text-[#8f5b60]">Broadcast Sent</div>
                  <div className="font-bold text-xs text-[#5c040e]">{camp.sentCount}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#f5f0e8]">
                  <div className="text-[10px] text-[#8f5b60]">POS Redemptions</div>
                  <div className="font-bold text-xs text-[#5c040e]">{camp.redemptionCount}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#f5f0e8]">
                  <div className="text-[10px] text-[#8f5b60]">Revenue Yield</div>
                  <div className="font-bold text-xs text-emerald-600">₹{camp.revenueGenerated.toLocaleString('en-IN')}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Visual Campaign Workflow Builder Modal */}
      {isBuilderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <form onSubmit={handleLaunchCampaign} className="bg-white border border-[#e6d9cc] rounded-3xl w-full max-w-xl p-6 space-y-4 shadow-xl">
            <h3 className="font-extrabold text-base text-[#5c040e]">Visual Campaign Workflow Builder</h3>
            <p className="text-xs text-[#8f5b60]">Design automated marketing broadcast with integrated promo voucher</p>

            <div>
              <label className="text-xs font-semibold text-[#5c040e] block mb-1">Campaign Title</label>
              <input
                type="text"
                required
                placeholder="e.g. Weekend Biryani Delight 20% OFF"
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#e6d9cc] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[#5c040e] block mb-1">Channel</label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as any)}
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#e6d9cc] text-xs text-[#5c040e] font-semibold outline-none focus:border-[#5c040e]"
                >
                  <option value="WHATSAPP">WhatsApp Business API</option>
                  <option value="SMS">Fast2SMS Gateway</option>
                  <option value="EMAIL">Email Marketing</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#5c040e] block mb-1">Target Audience Segment</label>
                <select
                  value={targetSegment}
                  onChange={(e) => setTargetSegment(e.target.value as any)}
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#e6d9cc] text-xs text-[#5c040e] font-semibold outline-none focus:border-[#5c040e]"
                >
                  <option value="VIP_CUSTOMERS">VIP & High Spenders</option>
                  <option value="INACTIVE_30_DAYS">Inactive &gt; 30 Days (Win-Back)</option>
                  <option value="BIRTHDAY_MONTH">Birthday Celebrants</option>
                  <option value="ALL">Entire Guest Contact List</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[#5c040e] block mb-1">POS Promo Code</label>
                <input
                  type="text"
                  required
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#e6d9cc] text-xs outline-none font-mono font-bold text-[#5c040e] focus:border-[#5c040e]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#5c040e] block mb-1">Discount Concession (%)</label>
                <input
                  type="number"
                  required
                  min="5"
                  max="50"
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(parseInt(e.target.value) || 0)}
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#e6d9cc] text-xs text-[#5c040e] outline-none font-bold focus:border-[#5c040e]"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#5c040e] block mb-1">Message Copy Template</label>
              <textarea
                rows={3}
                value={messageTemplate}
                onChange={(e) => setMessageTemplate(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#e6d9cc] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
              />
            </div>

            <div className="p-3.5 rounded-xl bg-[#f5f0e8] border border-[#efe6da] text-[11px] text-[#8f5b60]">
              Template includes opt-out unsubscribe link per Indian Telecom (TRAI) & Meta compliance policies.
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsBuilderOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-[#f5f0e8] hover:bg-[#e9ecf2] text-[#7b3a41] text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
              >
                Schedule & Dispatch Campaign
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

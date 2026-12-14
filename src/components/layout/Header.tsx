'use client';

import React, { useState } from 'react';
import { 
  Building2, 
  Wifi, 
  WifiOff, 
  Search, 
  ChevronDown, 
  Coins, 
  AlertCircle 
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';

interface HeaderProps {
  onOpenShiftModal: () => void;
  onQuickNewOrder?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenShiftModal }) => {
  const { outlets, currentOutletId, currentUser, users, isOnline, offlineQueue, currentShift, inventory } = useRestroStore();
  const [showOutletDropdown, setShowOutletDropdown] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);

  const currentOutlet = outlets.find((o) => o.id === currentOutletId) || outlets[0];
  const lowStockCount = inventory.filter((i) => i.currentStock <= i.minAlertLevel).length;

  const handleToggleOnline = () => {
    restroStore.setOnlineStatus(!isOnline);
  };

  return (
    <header className="h-16 bg-white border-b border-[#e8ecf2] flex items-center justify-between px-6 shrink-0 select-none">
      {/* Left: Outlet & Search Bar matching screenshot */}
      <div className="flex items-center gap-4 flex-1 max-w-xl">
        {/* Outlet Switcher */}
        <div className="relative">
          <button
            onClick={() => setShowOutletDropdown(!showOutletDropdown)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#f8fafc] hover:bg-[#f1f5f9] border border-[#e2e8f0] text-[#191f2d] transition-colors"
          >
            <Building2 className="w-4 h-4 text-[#ea580c]" />
            <div className="text-left">
              <div className="text-xs font-bold leading-tight">
                {currentOutlet.name}
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-[#94a3b8] ml-1" />
          </button>

          {showOutletDropdown && (
            <div className="absolute top-full left-0 mt-2 w-72 bg-white border border-[#e2e8f0] rounded-2xl shadow-xl py-2 z-50">
              <div className="px-3 py-1.5 text-[11px] font-semibold text-[#64748b] border-b border-[#f1f5f9]">
                Switch Restaurant Outlet
              </div>
              {outlets.map((outlet) => (
                <button
                  key={outlet.id}
                  onClick={() => {
                    restroStore.switchOutlet(outlet.id);
                    setShowOutletDropdown(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-[#f8fafc] transition-colors ${
                    outlet.id === currentOutletId ? 'bg-[#fff4ed] text-[#ea580c] font-semibold' : 'text-[#334155]'
                  }`}
                >
                  <div>
                    <div className="font-medium">{outlet.name}</div>
                    <div className="text-[11px] text-[#94a3b8]">{outlet.city}</div>
                  </div>
                  {outlet.id === currentOutletId && (
                    <span className="text-[10px] bg-[#ea580c] text-white px-1.5 py-0.5 rounded font-bold">ACTIVE</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Global Out of Stock Alert Indicator as in screenshot */}
        {lowStockCount > 0 && (
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#ea580c] bg-[#fff4ed] px-3 py-1.5 rounded-full border border-[#fed7aa]">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>{lowStockCount} items low / out of stock</span>
          </div>
        )}
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-3">
        {/* Offline / Online status indicator */}
        <button
          onClick={handleToggleOnline}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
            isOnline
              ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#16a34a]'
              : 'bg-[#fef2f2] border-[#fecaca] text-[#dc2626]'
          }`}
        >
          {isOnline ? (
            <>
              <Wifi className="w-3.5 h-3.5" />
              <span>Online</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5" />
              <span>Offline ({offlineQueue.length})</span>
            </>
          )}
        </button>

        {/* Shift Drawer Button */}
        <button
          onClick={onOpenShiftModal}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#f8fafc] hover:bg-[#f1f5f9] border border-[#e2e8f0] text-[#334155] text-xs font-medium transition-colors"
        >
          <Coins className="w-3.5 h-3.5 text-[#ea580c]" />
          <span>Shift #{currentShift?.id.slice(-4) || 'None'}</span>
        </button>

        {/* User Role Switcher */}
        <div className="relative">
          <button
            onClick={() => setShowUserDropdown(!showUserDropdown)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#f8fafc] hover:bg-[#f1f5f9] border border-[#e2e8f0] text-[#334155] text-xs transition-colors"
          >
            <div className="w-6 h-6 rounded-full bg-[#ea580c] text-white font-bold flex items-center justify-center text-[10px]">
              {currentUser.name.charAt(0)}
            </div>
            <span className="font-semibold">{currentUser.name}</span>
            <ChevronDown className="w-3 h-3 text-[#94a3b8]" />
          </button>

          {showUserDropdown && (
            <div className="absolute right-0 top-full mt-2 w-56 bg-white border border-[#e2e8f0] rounded-2xl shadow-xl py-2 z-50">
              <div className="px-3 py-1.5 text-[11px] font-semibold text-[#64748b] border-b border-[#f1f5f9]">
                Switch Operator
              </div>
              {users.map((user) => (
                <button
                  key={user.id}
                  onClick={() => {
                    restroStore.switchUser(user.id);
                    setShowUserDropdown(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-[#f8fafc] transition-colors ${
                    user.id === currentUser.id ? 'bg-[#fff4ed] text-[#ea580c] font-semibold' : 'text-[#334155]'
                  }`}
                >
                  <div>
                    <div className="font-medium">{user.name}</div>
                    <div className="text-[10px] text-[#94a3b8]">{user.role}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

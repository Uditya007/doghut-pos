'use client';

import React, { useState } from 'react';
import { 
  Building2, 
  Wifi, 
  WifiOff, 
  Search, 
  ChevronDown, 
  Coins, 
  AlertCircle,
  ChefHat,
  Lock
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';
import { getTableOccupancySummary } from '@/lib/table-utils';

interface HeaderProps {
  onOpenShiftModal: () => void;
  onQuickNewOrder?: () => void;
  onLockTerminal?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenShiftModal, onLockTerminal }) => {
  const { outlets, currentOutletId, currentUser, users, isOnline, offlineQueue, currentShift, inventory, tables, orders } = useRestroStore();
  const [showOutletDropdown, setShowOutletDropdown] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);

  const currentOutlet = outlets.find((o) => o.id === currentOutletId) || outlets[0];
  const lowStockCount = inventory.filter((i) => i.currentStock <= i.minAlertLevel).length;
  const occupancy = getTableOccupancySummary(tables, orders);

  const handleToggleOnline = () => {
    restroStore.setOnlineStatus(!isOnline);
  };

  return (
    <header className="min-h-14 py-2 bg-[#fdfbf7] border-b border-[#e6d9cc] flex flex-wrap items-center justify-between gap-2 px-3 sm:px-6 shrink-0 select-none">
      {/* Left: Outlet & Stock Indicator */}
      <div className="flex items-center gap-2 sm:gap-4 flex-1 min-w-0">
        {/* Outlet Switcher */}
        <div className="relative min-w-0">
          <button
            onClick={() => setShowOutletDropdown(!showOutletDropdown)}
            className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#f5f0e8] hover:bg-[#efe6da] border border-[#e6d9cc] text-[#5c040e] transition-colors max-w-full"
          >
            <Building2 className="w-4 h-4 text-[#5c040e] shrink-0" />
            <div className="text-left min-w-0">
              <div className="text-xs font-bold leading-tight truncate max-w-[140px] sm:max-w-[260px]">
                {currentOutlet.name}
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-[#8f5b60] ml-0.5 shrink-0" />
          </button>

          {showOutletDropdown && (
            <div className="absolute top-full left-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] bg-[#fdfbf7] border border-[#e6d9cc] rounded-2xl shadow-xl py-2 z-50">
              <div className="px-3 py-1.5 text-[11px] font-semibold text-[#7b3a41] border-b border-[#efe6da]">
                Switch Restaurant Outlet
              </div>
              {outlets.map((outlet) => (
                <button
                  key={outlet.id}
                  onClick={() => {
                    restroStore.switchOutlet(outlet.id);
                    setShowOutletDropdown(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-[#f5f0e8] transition-colors ${
                    outlet.id === currentOutletId ? 'bg-[#f6e8ea] text-[#5c040e] font-semibold' : 'text-[#5c040e]/85'
                  }`}
                >
                  <div>
                    <div className="font-medium">{outlet.name}</div>
                    <div className="text-[11px] text-[#8f5b60]">{outlet.city}</div>
                  </div>
                  {outlet.id === currentOutletId && (
                    <span className="text-[10px] bg-[#5c040e] text-[#f5f0e8] px-1.5 py-0.5 rounded font-bold">ACTIVE</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Live Occupied Tables Counter */}
        <div
          title={
            occupancy.occupiedNumbers.length > 0
              ? `Occupied: ${occupancy.occupiedNumbers.join(', ')} (${occupancy.availableCount} free)`
              : `All ${occupancy.totalTables} tables free`
          }
          className={`flex items-center gap-1.5 text-xs font-bold px-2.5 sm:px-3 py-1.5 rounded-full border whitespace-nowrap ${
            occupancy.occupiedCount > 0
              ? 'bg-[#5c040e] text-[#f5f0e8] border-[#5c040e]'
              : 'bg-[#f5f0e8] text-[#5c040e] border-[#e6d9cc]'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              occupancy.occupiedCount > 0 ? 'bg-emerald-400 animate-pulse' : 'bg-[#8f5b60]/50'
            }`}
          />
          <span>
            {occupancy.occupiedCount}/{occupancy.totalTables} Occupied
          </span>
        </div>

        {/* Global Out of Stock Alert Indicator */}
        {lowStockCount > 0 && (
          <div className="hidden lg:flex items-center gap-1.5 text-xs font-semibold text-[#5c040e] bg-[#f6e8ea] px-3 py-1.5 rounded-full border border-[#dcb7bc] whitespace-nowrap">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{lowStockCount} items low / out of stock</span>
          </div>
        )}
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Open Dedicated Kitchen Staff Portal */}
        <a
          href="/kitchen"
          target="_blank"
          rel="noopener noreferrer"
          title="Open Standalone Kitchen Staff Portal (/kitchen)"
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#f6e8ea] hover:bg-[#ebd6d9] border border-[#dcb7bc] text-[#5c040e] text-xs font-bold transition-colors"
        >
          <ChefHat className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden md:inline">Kitchen Portal</span>
        </a>

        {/* Offline / Online status indicator */}
        <button
          onClick={handleToggleOnline}
          className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
            isOnline
              ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#16a34a]'
              : 'bg-[#fef2f2] border-[#fecaca] text-[#dc2626]'
          }`}
        >
          {isOnline ? (
            <>
              <Wifi className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Online</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>Offline ({offlineQueue.length})</span>
            </>
          )}
        </button>

        {/* Shift Drawer Button */}
        <button
          onClick={onOpenShiftModal}
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#f5f0e8] hover:bg-[#efe6da] border border-[#e6d9cc] text-[#5c040e] text-xs font-medium transition-colors"
        >
          <Coins className="w-3.5 h-3.5 text-[#5c040e]" />
          <span>Shift #{currentShift?.id.slice(-4) || 'None'}</span>
        </button>

        {/* User Role Switcher */}
        <div className="relative">
          <button
            onClick={() => setShowUserDropdown(!showUserDropdown)}
            className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#f5f0e8] hover:bg-[#efe6da] border border-[#e6d9cc] text-[#5c040e] text-xs transition-colors"
          >
            <div className="w-6 h-6 rounded-full bg-[#5c040e] text-[#f5f0e8] font-bold flex items-center justify-center text-[10px] shrink-0">
              {currentUser.name.charAt(0)}
            </div>
            <span className="font-semibold hidden sm:inline">{currentUser.name}</span>
            <ChevronDown className="w-3 h-3 text-[#8f5b60] shrink-0" />
          </button>

          {showUserDropdown && (
            <div className="absolute right-0 top-full mt-2 w-56 bg-[#fdfbf7] border border-[#e6d9cc] rounded-2xl shadow-xl py-2 z-50">
              <div className="px-3 py-1.5 text-[11px] font-semibold text-[#7b3a41] border-b border-[#efe6da]">
                Switch Operator
              </div>
              {users.map((user) => (
                <button
                  key={user.id}
                  onClick={() => {
                    restroStore.switchUser(user.id);
                    setShowUserDropdown(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-[#f5f0e8] transition-colors ${
                    user.id === currentUser.id ? 'bg-[#f6e8ea] text-[#5c040e] font-semibold' : 'text-[#5c040e]/85'
                  }`}
                >
                  <div>
                    <div className="font-medium">{user.name}</div>
                    <div className="text-[10px] text-[#8f5b60]">{user.role}</div>
                  </div>
                </button>
              ))}
              {onLockTerminal && (
                <div className="mt-1 pt-1 border-t border-[#efe6da] px-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowUserDropdown(false);
                      onLockTerminal();
                    }}
                    className="w-full px-2.5 py-2 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Lock POS / Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

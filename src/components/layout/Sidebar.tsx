'use client';

import React, { useState } from 'react';
import { 
  LayoutGrid, 
  UtensilsCrossed, 
  ShoppingBag, 
  PieChart, 
  Boxes, 
  Truck, 
  Users, 
  Clock, 
  Megaphone, 
  ChefHat, 
  Settings,
  BookOpenCheck,
  User,
  Menu,
  X,
  Lock
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { canManageMenu } from '@/lib/menu-permissions';

export type ActiveModule = 
  | 'billing'
  | 'inventory'
  | 'online-ordering'
  | 'reporting'
  | 'menu'
  | 'crm'
  | 'purchase'
  | 'offline-pos'
  | 'marketing'
  | 'kds'
  | 'captain'
  | 'saas-admin';

interface SidebarProps {
  activeModule: ActiveModule;
  onSelectModule: (module: ActiveModule) => void;
  onOpenTableModal?: () => void;
  onOpenProfileModal?: () => void;
  onLockTerminal?: () => void;
}

interface NavItem {
  id: ActiveModule | 'tables-action';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  hasDot?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({ 
  activeModule, 
  onSelectModule,
  onOpenTableModal,
  onOpenProfileModal,
  onLockTerminal
}) => {
  const { offlineQueue, tenant, currentUser } = useRestroStore();
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);
  const isCustomBrand = Boolean(tenant?.name && tenant.name.trim() !== 'दोghut');

  const navItems: NavItem[] = [
    { id: 'billing', label: 'Menu', icon: UtensilsCrossed },
    ...(canManageMenu(currentUser.role)
      ? [{ id: 'menu' as const, label: 'Catalog', icon: BookOpenCheck }]
      : []),
    { id: 'online-ordering', label: 'Order', icon: ShoppingBag },
    { id: 'reporting', label: 'Report', icon: PieChart },
    { id: 'inventory', label: 'Stock', icon: Boxes },
    { id: 'purchase', label: 'Supply', icon: Truck },
    { id: 'crm', label: 'CRM', icon: Users },
    { id: 'offline-pos', label: 'Offline', icon: Clock, badge: offlineQueue.length > 0 ? `${offlineQueue.length}` : undefined },
    { id: 'marketing', label: 'Promo', icon: Megaphone },
    { id: 'kds', label: 'Kitchen', icon: ChefHat },
    { id: 'captain', label: 'Captain', icon: LayoutGrid },
    { id: 'saas-admin', label: 'Settings', icon: Settings },
  ];

  const primaryMobileIds: Array<ActiveModule> = ['billing', 'online-ordering', 'kds', 'inventory'];
  const primaryMobileItems = navItems.filter((it) => primaryMobileIds.includes(it.id as ActiveModule));
  const secondaryMobileItems = navItems.filter((it) => !primaryMobileIds.includes(it.id as ActiveModule));

  const handleNavClick = (item: NavItem) => {
    if (item.id === 'tables-action') {
      if (onOpenTableModal) onOpenTableModal();
      else onSelectModule('billing');
    } else {
      onSelectModule(item.id as ActiveModule);
    }
    setIsMobileMoreOpen(false);
  };

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex w-[84px] bg-[#5c040e] border-r border-[#42030a] flex-col items-center py-4 shrink-0 select-none z-30 shadow-md">
        {/* Dynamic Brand Logo (DoGhut logo for default, customizable white-label badge for client companies) */}
        <div className="mb-4 flex items-center justify-center px-2">
          <button
            type="button"
            onClick={() => onSelectModule('billing')}
            title={`${tenant?.name || 'दोghut'} POS`}
            className="w-full py-1.5 px-1.5 rounded-2xl bg-[#f5f0e8]/10 hover:bg-[#f5f0e8]/20 border border-[#f5f0e8]/15 flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
          >
            {isCustomBrand ? (
              <span className="text-[11px] font-black text-[#f5f0e8] leading-tight text-center px-1 line-clamp-2">
                {tenant.name}
              </span>
            ) : (
              <img
                src="/doghut-logo-transparent.png"
                alt="दोghut"
                className="h-7 w-auto object-contain"
              />
            )}
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 w-full px-2 space-y-1.5 overflow-y-auto no-scrollbar flex flex-col items-center">
          {navItems.map((item, idx) => {
            const Icon = item.icon;
            const isActive = activeModule === item.id;

            return (
              <button
                key={`${item.label}-${idx}`}
                onClick={() => handleNavClick(item)}
                className={`w-[66px] py-2.5 rounded-2xl flex flex-col items-center justify-center gap-1 transition-colors relative cursor-pointer ${
                  isActive
                    ? 'bg-[#f5f0e8] text-[#5c040e] font-bold shadow-sm'
                    : 'text-[#f5f0e8]/75 hover:text-[#f5f0e8] hover:bg-[#f5f0e8]/10'
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 ${isActive ? 'text-[#5c040e]' : 'text-[#f5f0e8]/80'}`} />
                  {item.hasDot && (
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-300" />
                  )}
                  {item.badge && (
                    <span className="absolute -top-1 -right-2 px-1 rounded-full bg-amber-300 text-[#5c040e] text-[9px] font-bold leading-tight">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[11px] leading-none tracking-normal">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Shift & Lock Controls */}
        <div className="pt-2.5 border-t border-[#f5f0e8]/15 w-full flex flex-col items-center gap-1">
          <button 
            type="button"
            onClick={() => {
              if (onOpenProfileModal) onOpenProfileModal();
              else onSelectModule('saas-admin');
            }}
            className="w-[66px] py-1.5 rounded-2xl flex flex-col items-center justify-center gap-1 text-[#f5f0e8]/80 hover:text-[#f5f0e8] hover:bg-[#f5f0e8]/10 transition-colors cursor-pointer"
          >
            <User className="w-4 h-4" />
            <span className="text-[10px] font-medium leading-none">Shift</span>
          </button>
          {onLockTerminal && (
            <button
              type="button"
              onClick={onLockTerminal}
              title="Lock POS / Switch Staff Login"
              className="w-[66px] py-1.5 rounded-2xl flex flex-col items-center justify-center gap-1 text-amber-200 hover:text-amber-100 hover:bg-[#f5f0e8]/10 transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span className="text-[10px] font-bold leading-none">Lock</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#5c040e] border-t border-[#42030a] px-2 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom))] flex items-center justify-around shadow-2xl select-none">
        {primaryMobileItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item)}
              className={`flex-1 max-w-[74px] py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                isActive ? 'bg-[#f5f0e8] text-[#5c040e] font-bold' : 'text-[#f5f0e8]/80'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] leading-none">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setIsMobileMoreOpen(true)}
          className={`flex-1 max-w-[74px] py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
            secondaryMobileItems.some((s) => s.id === activeModule)
              ? 'bg-[#f5f0e8] text-[#5c040e] font-bold'
              : 'text-[#f5f0e8]/80'
          }`}
        >
          <Menu className="w-4 h-4" />
          <span className="text-[10px] leading-none">More</span>
        </button>
      </nav>

      {/* Mobile More Modules Sheet */}
      {isMobileMoreOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="w-full bg-[#fdfbf7] border-t border-[#e6d9cc] rounded-t-[28px] p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="px-2.5 py-1 rounded-xl bg-[#5c040e]">
                  <img src="/doghut-logo-transparent.png" alt="दोghut" className="h-5 w-auto object-contain" />
                </div>
                <span className="text-sm font-extrabold text-[#5c040e]">All POS Modules</span>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileMoreOpen(false)}
                className="p-1.5 rounded-full bg-[#f5f0e8] text-[#5c040e]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {secondaryMobileItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item)}
                    className={`p-3 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-xs font-bold relative cursor-pointer ${
                      isActive
                        ? 'bg-[#5c040e] text-[#f5f0e8] border-[#5c040e]'
                        : 'bg-[#f5f0e8] text-[#5c040e] border-[#e6d9cc]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span>{item.label}</span>
                    {item.badge && (
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-amber-300 text-[#5c040e] text-[9px] font-bold">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setIsMobileMoreOpen(false);
                  if (onOpenProfileModal) onOpenProfileModal();
                  else onSelectModule('saas-admin');
                }}
                className="p-3 rounded-2xl border bg-[#f5f0e8] text-[#5c040e] border-[#e6d9cc] flex flex-col items-center justify-center gap-1.5 text-xs font-bold cursor-pointer"
              >
                <User className="w-5 h-5" />
                <span>Shift</span>
              </button>
              {onLockTerminal && (
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMoreOpen(false);
                    onLockTerminal();
                  }}
                  className="p-3 rounded-2xl border bg-[#5c040e] text-[#f5f0e8] border-[#5c040e] flex flex-col items-center justify-center gap-1.5 text-xs font-bold cursor-pointer"
                >
                  <Lock className="w-5 h-5" />
                  <span>Lock POS</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

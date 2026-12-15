'use client';

import React from 'react';
import { 
  Home, 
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
  Settings 
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';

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
  onOpenProfileModal
}) => {
  const { offlineQueue } = useRestroStore();

  const navItems: NavItem[] = [
    { id: 'billing', label: 'Menu', icon: UtensilsCrossed },
    { id: 'online-ordering', label: 'Order', icon: ShoppingBag },
    { id: 'reporting', label: 'Report', icon: PieChart },
    { id: 'inventory', label: 'Stock', icon: Boxes },
    { id: 'purchase', label: 'Supply', icon: Truck },
    { id: 'crm', label: 'CRM', icon: Users },
    { id: 'offline-pos', label: 'Offline', icon: Clock, badge: offlineQueue.length > 0 ? `${offlineQueue.length}` : undefined },
    { id: 'marketing', label: 'Promo', icon: Megaphone },
    { id: 'kds', label: 'Kitchen', icon: ChefHat },
    { id: 'saas-admin', label: 'Settings', icon: Settings },
  ];

  return (
    <aside className="w-[84px] bg-[#5c040e] border-r border-[#42030a] flex flex-col items-center py-4 shrink-0 select-none z-30 shadow-md">
      {/* दोghut Brand Logo */}
      <div className="mb-4 flex items-center justify-center px-2">
        <button
          type="button"
          onClick={() => onSelectModule('billing')}
          title="दोghut POS"
          className="w-full py-1.5 px-1.5 rounded-2xl bg-[#f5f0e8]/10 hover:bg-[#f5f0e8]/20 border border-[#f5f0e8]/15 flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
        >
          <img
            src="/doghut-logo-transparent.png"
            alt="दोghut"
            className="h-7 w-auto object-contain"
          />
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
              onClick={() => {
                if (item.id === 'tables-action') {
                  if (onOpenTableModal) onOpenTableModal();
                  else onSelectModule('billing');
                } else {
                  onSelectModule(item.id as ActiveModule);
                }
              }}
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

      {/* Bottom Profile Avatar & Label */}
      <div className="pt-3 border-t border-[#f5f0e8]/15 w-full flex flex-col items-center">
        <button 
          onClick={() => {
            if (onOpenProfileModal) onOpenProfileModal();
            else onSelectModule('saas-admin');
          }}
          className="flex flex-col items-center gap-1 text-[#f5f0e8]/80 hover:text-[#f5f0e8] transition-colors group cursor-pointer"
        >
          <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-[#f5f0e8]/70 shadow-sm bg-[#42030a]">
            <img 
              src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150" 
              alt="Profile" 
              className="w-full h-full object-cover"
            />
          </div>
          <span className="text-[10px] font-medium leading-none">Profile</span>
        </button>
      </div>
    </aside>
  );
};

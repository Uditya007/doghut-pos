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
    <aside className="w-[84px] bg-white border-r border-[#eef1f6] flex flex-col items-center py-4 shrink-0 select-none z-30">
      {/* Brand Dark Crescent Logo as in screenshot */}
      <div className="mb-4 flex items-center justify-center">
        <div 
          onClick={() => onSelectModule('billing')}
          className="w-11 h-11 rounded-full bg-[#191f2d] flex items-center justify-center text-white shadow-sm hover:scale-105 transition-transform cursor-pointer"
        >
          <svg className="w-6 h-6 text-[#ea580c]" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="12" cy="12" r="10" fill="#191f2d" />
            <path d="M12 5a7 7 0 1 0 7 7 1 1 0 0 1 1.9.5A9 9 0 1 1 12 3a1 1 0 0 1 0 2z" fill="#ea580c" />
          </svg>
        </div>
      </div>

      {/* Navigation Items (Exact Vertical Icon + Label Stack from reference) */}
      <nav className="flex-1 w-full px-2 space-y-1.5 overflow-y-auto scrollbar-none flex flex-col items-center">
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
                  ? 'bg-[#fff4ed] text-[#ea580c] font-bold shadow-sm'
                  : 'text-[#8e9bb0] hover:text-[#191f2d] hover:bg-[#f8fafc]'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${isActive ? 'text-[#ea580c]' : 'text-[#8e9bb0]'}`} />
                {item.hasDot && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#ea580c]" />
                )}
                {item.badge && (
                  <span className="absolute -top-1 -right-2 px-1 rounded-full bg-[#ea580c] text-white text-[9px] font-bold leading-tight">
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
      <div className="pt-3 border-t border-[#f1f4f8] w-full flex flex-col items-center">
        <button 
          onClick={() => {
            if (onOpenProfileModal) onOpenProfileModal();
            else onSelectModule('saas-admin');
          }}
          className="flex flex-col items-center gap-1 text-[#8e9bb0] hover:text-[#191f2d] transition-colors group cursor-pointer"
        >
          <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-white shadow-sm bg-[#e8ecf2]">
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

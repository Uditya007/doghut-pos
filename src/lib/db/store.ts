// RestroFlow Reactive Enterprise Store & Business Workflow Engine
'use client';

import { 
  Order, Product, Table, Floor, Category, InventoryItem, Recipe,
  Supplier, PurchaseOrder, Customer, Shift, MarketingCampaign,
  AuditLog, Outlet, Tenant, User, PaymentRecord, StockMovement,
  KOT, OrderItem
} from '@/types';
import { 
  INITIAL_TENANT, INITIAL_OUTLETS, INITIAL_USERS, INITIAL_FLOORS, 
  INITIAL_TABLES, INITIAL_CATEGORIES, INITIAL_PRODUCTS, 
  INITIAL_INVENTORY_ITEMS, INITIAL_RECIPES, INITIAL_SUPPLIERS, 
  INITIAL_CUSTOMERS, INITIAL_SHIFT, INITIAL_ORDERS, 
  INITIAL_CAMPAIGNS, INITIAL_AUDIT_LOGS 
} from './initial-data';
import { calculateOrderFinancials, roundToTwo } from '@/lib/financial-engine';
import { isOrderForTable } from '@/lib/table-utils';
import {
  enqueueOfflineOrder,
  loadSnapshotFromIndexedDB,
  reconcileSyncedQueue,
  saveSnapshotToIndexedDB,
  uploadOfflineQueue,
} from '@/lib/offline-sync';
import {
  applyBusinessProfile,
  BusinessProfileInput,
  migrateDefaultOwnerName,
  parsePosBackupJson,
  updateStaffUser,
} from '@/lib/business-profile';
import { canManageMenu } from '@/lib/menu-permissions';
import { mergeSeedMenuProducts, removeMenuProduct } from '@/lib/menu-products';

export interface AppState {
  tenant: Tenant;
  outlets: Outlet[];
  currentOutletId: string;
  currentUser: User;
  users: User[];
  floors: Floor[];
  tables: Table[];
  categories: Category[];
  products: Product[];
  removedProductIds: string[];
  inventory: InventoryItem[];
  recipes: Recipe[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  customers: Customer[];
  orders: Order[];
  currentShift: Shift | null;
  campaigns: MarketingCampaign[];
  auditLogs: AuditLog[];
  isOnline: boolean;
  offlineQueue: Order[];
  menuUpdatedAt?: string;
  notification: { title: string; message: string; type: 'info' | 'success' | 'warn' | 'error' } | null;
}

const STORAGE_KEY = 'RESTROFLOW_SYSTEM_STATE_V4';
const LEGACY_MOCK_INVENTORY_IDS = new Set([
  'inv-01',
  'inv-02',
  'inv-03',
  'inv-04',
  'inv-05',
  'inv-06',
  'inv-07',
  'inv-08',
]);

const LEGACY_MOCK_RECIPE_IDS = new Set(['rec-01', 'rec-02', 'rec-03']);

const LEGACY_MOCK_ORDER_IDS = new Set([
  'ord-qr-1794919536194',
  'ord-live-01',
  'ord-live-02',
  'ord-online-01',
  'ord-907653',
]);

class Store {
  private state: AppState;
  private listeners: Set<() => void> = new Set();
  private pendingOrderSyncs: Map<string, number> = new Map();
  private cancelledOrderIds: Set<string> = new Set();
  private isSyncingOffline = false;

  private syncChannel: BroadcastChannel | null = null;

  constructor() {
    this.state = this.loadInitialState();

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.setOnlineStatus(true));
      window.addEventListener('offline', () => this.setOnlineStatus(false));

      // Hydrate any unsynced offline orders/bills preserved in IndexedDB if localStorage was wiped
      void this.recoverFromIndexedDbIfNeeded();

      // Cross-tab real-time storage event synchronization
      window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY && e.newValue) {
          try {
            const parsed = JSON.parse(e.newValue);
            this.state = {
              ...parsed,
              removedProductIds: Array.isArray(parsed.removedProductIds) ? parsed.removedProductIds : [],
              isOnline: navigator.onLine,
            };
            this.notify();
          } catch (err) {
            console.error('Storage sync error:', err);
          }
        }
      });

      // BroadcastChannel for instant inter-tab message passing
      if ('BroadcastChannel' in window) {
        try {
          this.syncChannel = new BroadcastChannel('restroflow_pos_channel');
          this.syncChannel.onmessage = (event) => {
            if (event.data?.type === 'SYNC_STATE') {
              this.state = this.loadInitialState();
              this.notify();
            }
          };
        } catch (err) {}
      }
    }
  }

  private loadInitialState(): AppState {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          // Purge any corrupted consolidated orders or legacy mock orders
          if (parsed.orders && Array.isArray(parsed.orders)) {
            parsed.orders = parsed.orders.filter(
              (o: any) =>
                !LEGACY_MOCK_ORDER_IDS.has(o.id) &&
                !o.id?.startsWith('consolidated') &&
                !o.orderNumber?.includes('ALL') &&
                !o.orderNumber?.includes('Orders')
            );
          }
          if (parsed.tables && Array.isArray(parsed.tables)) {
            parsed.tables = parsed.tables.map((t: any) => {
              if (t.currentOrderId && LEGACY_MOCK_ORDER_IDS.has(t.currentOrderId)) {
                return { ...t, status: 'AVAILABLE', currentOrderId: undefined, occupiedSince: undefined };
              }
              return t;
            });
          }
          if (parsed.inventory && Array.isArray(parsed.inventory)) {
            parsed.inventory = parsed.inventory.filter((it: any) => !LEGACY_MOCK_INVENTORY_IDS.has(it.id));
          }
          if (parsed.recipes && Array.isArray(parsed.recipes)) {
            parsed.recipes = parsed.recipes.filter((r: any) => !LEGACY_MOCK_RECIPE_IDS.has(r.id));
          }
          if (parsed.purchaseOrders && Array.isArray(parsed.purchaseOrders)) {
            parsed.purchaseOrders = parsed.purchaseOrders.filter((po: any) => po.id !== 'po-1001');
          }
          const legacyDefaultPins = new Set(['1111', '2222', '3333', '4444', '5555', '6666']);
          if (parsed.users && Array.isArray(parsed.users)) {
            parsed.users = parsed.users.map((u: any) =>
              legacyDefaultPins.has(u.pin) ? { ...u, pin: '1234' } : u
            );
            const migratedOwner = migrateDefaultOwnerName(parsed.users, parsed.currentUser);
            parsed.users = migratedOwner.users;
            if (migratedOwner.currentUser) {
              parsed.currentUser = migratedOwner.currentUser;
            }
          }
          if (parsed.currentUser && legacyDefaultPins.has(parsed.currentUser.pin)) {
            parsed.currentUser = { ...parsed.currentUser, pin: '1234' };
          }
          if (
            parsed.tenant &&
            (parsed.tenant.name?.includes('Saffron') ||
              parsed.tenant.gstin === '29AABCS1429B1Z8')
          ) {
            parsed.tenant = {
              ...parsed.tenant,
              name: INITIAL_TENANT.name,
              legalEntity: INITIAL_TENANT.legalEntity,
              gstin: INITIAL_TENANT.gstin,
              currency: INITIAL_TENANT.currency,
              currencySymbol: INITIAL_TENANT.currencySymbol,
            };
          }
          if (parsed.outlets && Array.isArray(parsed.outlets)) {
            const legacyFssai = new Set(['11223334000123', '11223334000456']);
            parsed.outlets = parsed.outlets.map((o: any) => {
              const isLegacy =
                o.name?.includes('Saffron') ||
                o.gstin === '29AABCS1429B1Z8' ||
                legacyFssai.has(o.fssaiLicense) ||
                o.address?.includes('100 Feet Road') ||
                o.address?.includes('80 Feet Road');
              if (!isLegacy) return o;
              const target = INITIAL_OUTLETS[0];
              return {
                ...o,
                name: target.name,
                address: target.address,
                city: target.city,
                state: target.state,
                pincode: target.pincode,
                gstin: target.gstin,
                fssaiLicense: target.fssaiLicense,
              };
            });
          }
          // Sync latest DoGhut menu categories & items (respects removedProductIds & menuUpdatedAt)
          if (!parsed.menuUpdatedAt) {
            if (Array.isArray(parsed.categories)) {
              const catIds = new Set(parsed.categories.map((c: any) => c.id));
              INITIAL_CATEGORIES.forEach((cat) => {
                if (!catIds.has(cat.id)) {
                  parsed.categories.push(cat);
                }
              });
            }
            if (Array.isArray(parsed.products)) {
              const updatedDumTea = INITIAL_PRODUCTS.find((p) => p.id === 'prod-dg-01');
              parsed.products = parsed.products.map((p: any) => {
                if (
                  p.id === 'prod-dg-01' &&
                  updatedDumTea &&
                  (p.basePrice === 40 || p.imageUrl?.includes('unsplash.com'))
                ) {
                  return {
                    ...p,
                    basePrice: updatedDumTea.basePrice,
                    taxInclusive: false,
                    imageUrl: updatedDumTea.imageUrl,
                    description: updatedDumTea.description,
                  };
                }
                return p;
              });
              const newMenuIds = new Set([
                'prod-dg-08',
                'prod-dg-09',
                'prod-dg-10',
                'prod-dg-11',
                'prod-dg-12',
                'prod-dg-13',
              ]);
              const removedProductIds = new Set<string>(
                Array.isArray(parsed.removedProductIds) ? parsed.removedProductIds : []
              );
              parsed.products = mergeSeedMenuProducts(
                parsed.products,
                INITIAL_PRODUCTS.filter((item) => newMenuIds.has(item.id)),
                removedProductIds
              );
            }
          }
          return {
            ...parsed,
            removedProductIds: Array.isArray(parsed.removedProductIds) ? parsed.removedProductIds : [],
            isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
          };
        }
      } catch (e) {
        console.error('Failed to parse saved state:', e);
      }
    }

    return {
      tenant: INITIAL_TENANT,
      outlets: INITIAL_OUTLETS,
      currentOutletId: INITIAL_OUTLETS[0].id,
      currentUser: INITIAL_USERS[0],
      users: INITIAL_USERS,
      floors: INITIAL_FLOORS,
      tables: INITIAL_TABLES,
      categories: INITIAL_CATEGORIES,
      products: INITIAL_PRODUCTS,
      removedProductIds: [],
      inventory: INITIAL_INVENTORY_ITEMS,
      recipes: INITIAL_RECIPES,
      suppliers: INITIAL_SUPPLIERS,
      purchaseOrders: [],
      customers: INITIAL_CUSTOMERS,
      orders: INITIAL_ORDERS,
      currentShift: INITIAL_SHIFT,
      campaigns: INITIAL_CAMPAIGNS,
      auditLogs: INITIAL_AUDIT_LOGS,
      isOnline: true,
      offlineQueue: [],
      notification: null,
    };
  }

  private async recoverFromIndexedDbIfNeeded() {
    try {
      const idbRaw = await loadSnapshotFromIndexedDB();
      if (!idbRaw) return;
      const idbParsed = JSON.parse(idbRaw) as Partial<AppState>;
      const idbQueue = Array.isArray(idbParsed.offlineQueue) ? idbParsed.offlineQueue : [];
      const idbOrders = Array.isArray(idbParsed.orders) ? idbParsed.orders : [];
      if (idbQueue.length === 0 && idbOrders.length <= this.state.orders.length) return;

      let changed = false;
      let mergedQueue = [...this.state.offlineQueue];
      for (const qOrd of idbQueue) {
        if (qOrd?.id && !mergedQueue.some((x) => x.id === qOrd.id)) {
          mergedQueue = enqueueOfflineOrder(mergedQueue, qOrd);
          changed = true;
        }
      }

      const existingIds = new Set(this.state.orders.map((o) => o.id));
      const mergedOrders = [...this.state.orders];
      for (const ord of idbOrders) {
        if (ord?.id && !LEGACY_MOCK_ORDER_IDS.has(ord.id) && !existingIds.has(ord.id)) {
          mergedOrders.push(ord);
          changed = true;
        }
      }

      if (changed) {
        this.state = {
          ...this.state,
          orders: mergedOrders,
          offlineQueue: mergedQueue,
        };
        this.persist();
      }
    } catch {}
  }

  private persist() {
    if (typeof window !== 'undefined') {
      try {
        const serialized = JSON.stringify(this.state);
        localStorage.setItem(STORAGE_KEY, serialized);
        void saveSnapshotToIndexedDB(serialized);
        if (this.syncChannel) {
          this.syncChannel.postMessage({ type: 'SYNC_STATE' });
        }
      } catch (e) {
        console.error('Failed to persist state:', e);
      }
    }
    this.notify();
  }

  public subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach((listener) => listener());
  }

  public getState(): AppState {
    return this.state;
  }

  public resetToFactoryDefaults() {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
    this.state = this.loadInitialState();
    this.notify();
  }

  // --- Actions ---

  public setOnlineStatus(isOnline: boolean, options?: { skipSync?: boolean }) {
    const changed = this.state.isOnline !== isOnline;
    this.state = { ...this.state, isOnline };
    if (isOnline && this.state.offlineQueue.length > 0 && !options?.skipSync) {
      void this.syncOfflineTransactions();
    } else if (changed) {
      this.notify();
    }
  }

  public switchOutlet(outletId: string) {
    this.state = {
      ...this.state,
      currentOutletId: outletId,
    };
    this.logAudit('OUTLET_SWITCH', 'Outlet', outletId, `Switched context to outlet ${outletId}`);
    this.persist();
  }

  public switchUser(userId: string) {
    const user = this.state.users.find((u) => u.id === userId);
    if (user) {
      this.state = {
        ...this.state,
        currentUser: user,
      };
      this.logAudit('USER_LOGIN', 'User', userId, `User ${user.name} logged in (${user.role})`);
      this.persist();
    }
  }

  public showNotification(title: string, message: string, type: 'info' | 'success' | 'warn' | 'error' = 'info') {
    this.state = {
      ...this.state,
      notification: { title, message, type },
    };
    this.notify();
  }

  public clearNotification() {
    this.state = { ...this.state, notification: null };
    this.notify();
  }

  // --- Order & POS Workflows ---

  public isOrderSyncPending(orderId: string): boolean {
    if (this.state.offlineQueue.some((q) => q.id === orderId)) {
      return true;
    }
    const startedAt = this.pendingOrderSyncs.get(orderId);
    if (!startedAt) return false;
    if (Date.now() - startedAt > 10000) {
      this.pendingOrderSyncs.delete(orderId);
      return false;
    }
    return true;
  }

  public hasOfflinePendingOrder(orderId: string): boolean {
    return this.state.offlineQueue.some((q) => q.id === orderId);
  }

  public isOrderCancelled(orderId: string): boolean {
    return this.cancelledOrderIds.has(orderId) || LEGACY_MOCK_ORDER_IDS.has(orderId);
  }

  private queueOrderOffline(order: Order, markOffline = false) {
    const offlineOrder: Order = {
      ...order,
      syncedWithServer: false,
      isOfflineCreated: order.isOfflineCreated ?? true,
    };
    const nextQueue = enqueueOfflineOrder(this.state.offlineQueue, offlineOrder);
    const nextOrders = this.state.orders.some((o) => o.id === offlineOrder.id)
      ? this.state.orders.map((o) => (o.id === offlineOrder.id ? offlineOrder : o))
      : [offlineOrder, ...this.state.orders];

    this.state = {
      ...this.state,
      isOnline: markOffline ? false : this.state.isOnline,
      orders: nextOrders,
      offlineQueue: nextQueue,
    };
    this.persist();
  }

  private syncOrderToServer(order: Order) {
    if (typeof window === 'undefined') return;
    if (order.status === 'CANCELLED') {
      this.cancelledOrderIds.add(order.id);
    }

    if (!this.state.isOnline) {
      this.queueOrderOffline(order, false);
      return;
    }

    this.pendingOrderSyncs.set(order.id, Date.now());

    fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'UPDATE_ORDER', order }),
    })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
      })
      .catch((err) => {
        console.warn('Order queued offline due to unreachable server:', err);
        this.queueOrderOffline(order, true);
      })
      .finally(() => {
        setTimeout(() => {
          this.pendingOrderSyncs.delete(order.id);
        }, 1500);
      });
  }

  public saveOrder(order: Order, options?: { isOffline?: boolean; autoTableAssign?: boolean; fromServer?: boolean }) {
    const isNew = !this.state.orders.some((o) => o.id === order.id);
    let updatedOrders = [...this.state.orders];
    let updatedQueue = [...this.state.offlineQueue];
    const shouldQueueOffline = !options?.fromServer && (!this.state.isOnline || Boolean(options?.isOffline));

    if (shouldQueueOffline) {
      order.syncedWithServer = false;
      order.isOfflineCreated = order.isOfflineCreated ?? true;
      updatedQueue = enqueueOfflineOrder(updatedQueue, order);
    }

    if (isNew) {
      updatedOrders = [order, ...updatedOrders];
    } else {
      updatedOrders = updatedOrders.map((o) => (o.id === order.id ? order : o));
    }

    const isClosed =
      order.status === 'PAID' || order.status === 'COMPLETED' || order.status === 'CANCELLED';

    // Update table status strictly for the matching table (dine-in or table QR order)
    let updatedTables = [...this.state.tables];
    if (order.tableId || order.tableNumber) {
      updatedTables = updatedTables.map((tbl) => {
        if (!isOrderForTable(order, tbl)) return tbl;

        if (isClosed) {
          const anotherActive = updatedOrders.find(
            (o) =>
              o.id !== order.id &&
              o.status !== 'PAID' &&
              o.status !== 'COMPLETED' &&
              o.status !== 'CANCELLED' &&
              isOrderForTable(o, tbl)
          );
          if (anotherActive) {
            return {
              ...tbl,
              status: 'OCCUPIED' as const,
              currentOrderId: anotherActive.id,
            };
          }
          return {
            ...tbl,
            status: 'AVAILABLE' as const,
            currentOrderId: undefined,
            occupiedSince: undefined,
          };
        }

        return {
          ...tbl,
          status: order.status === 'BILLED' ? ('BILL_PRINTED' as const) : ('OCCUPIED' as const),
          currentOrderId: order.id,
          occupiedSince: tbl.occupiedSince || new Date().toISOString(),
        };
      });
    }

    this.state = {
      ...this.state,
      orders: updatedOrders,
      tables: updatedTables,
      offlineQueue: updatedQueue,
    };

    this.logAudit(
      isNew ? 'ORDER_CREATED' : 'ORDER_UPDATED',
      'Order',
      order.id,
      `Order ${order.orderNumber} ${isNew ? 'created' : 'updated'} for amount ₹${order.finalTotal}`
    );

    this.persist();
    if (!options?.fromServer && !shouldQueueOffline) {
      this.syncOrderToServer(order);
    }
    return order;
  }

  public fireKOT(orderId: string, station?: string, options?: { keepPlaced?: boolean }): KOT {
    const order = this.state.orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Order not found');

    const nextKotNumber = Math.max(10, ...this.state.orders.flatMap((o) => o.kots || []).map((k) => k.kotNumber || 0)) + 1;

    // Filter items not yet fired or all items
    const itemsToFire = order.items.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      variantName: item.variantName,
      quantity: item.quantity,
      modifiers: (item.selectedModifiers || []).map((m) => m.name),
      notes: item.notes,
    }));

    const kot: KOT = {
      id: `kot-${Date.now()}`,
      kotNumber: nextKotNumber,
      orderId: order.id,
      outletId: order.outletId,
      tableNumber: order.tableNumber,
      orderType: order.orderType,
      waiterName: order.waiterName || this.state.currentUser.name,
      kitchenStation: station || 'MAIN_KITCHEN',
      createdAt: new Date().toISOString(),
      items: itemsToFire,
      status: options?.keepPlaced ? 'PENDING' : 'PREPARING',
    };

    const nextStatus =
      options?.keepPlaced && (order.status === 'PLACED' || order.status === 'CONFIRMED')
        ? order.status
        : 'KITCHEN_PREPARING';

    const updatedOrder: Order = {
      ...order,
      status: nextStatus,
      kots: [...(order.kots || []), kot],
      items: order.items.map((it) => ({
        ...it,
        status: !options?.keepPlaced && it.status === 'PENDING' ? 'PREPARING' : it.status,
      })),
      updatedAt: new Date().toISOString(),
    };

    this.saveOrder(updatedOrder);
    this.showNotification('KOT Fired to Kitchen', `KOT #${kot.kotNumber} sent for Table ${order.tableNumber || order.orderType}`, 'success');
    return kot;
  }

  public updateOrderItemStatus(orderId: string, itemId: string, status: 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED') {
    const order = this.state.orders.find((o) => o.id === orderId);
    if (!order) return;

    const updatedItems = order.items.map((it) => (it.id === itemId ? { ...it, status } : it));
    
    // Check if all items ready
    const allReady = updatedItems.every((it) => it.status === 'READY' || it.status === 'SERVED' || it.status === 'CANCELLED');
    const orderStatus = allReady ? 'READY' : order.status;

    const updatedOrder: Order = {
      ...order,
      status: orderStatus,
      items: updatedItems,
      updatedAt: new Date().toISOString(),
    };

    this.saveOrder(updatedOrder);
  }

  // Complete Payment & Settle Order (Workflow A, B, C)
  public settleOrder(orderId: string, payments: PaymentRecord[], invoiceNumber?: string): Order {
    const order = this.state.orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Order not found');

    const invNo = invoiceNumber || `INV-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const totalPaid = payments.reduce((acc, p) => acc + p.amount, 0);

    // If a Counter / Takeaway order is paid upfront before kitchen completes it, keep it in Kitchen queue
    const needsKitchenPrep =
      (order.orderType === 'COUNTER' || order.orderType === 'TAKEAWAY' || order.orderType === 'PICKUP') &&
      order.status !== 'READY' &&
      order.status !== 'SERVED' &&
      order.status !== 'COMPLETED';

    const updatedOrder: Order = {
      ...order,
      invoiceNumber: invNo,
      status: needsKitchenPrep
        ? order.status === 'KITCHEN_PREPARING'
          ? 'KITCHEN_PREPARING'
          : 'PLACED'
        : 'COMPLETED',
      isPaid: true,
      payments: [...order.payments, ...payments],
      updatedAt: new Date().toISOString(),
    };

    // 1. Free Table if Dine-In / Table QR (keep OCCUPIED only if another active order remains on that exact table)
    let updatedTables = [...this.state.tables];
    if (order.tableId || order.tableNumber) {
      updatedTables = updatedTables.map((tbl) => {
        if (!isOrderForTable(order, tbl)) return tbl;

        const anotherActive = this.state.orders.find(
          (o) =>
            o.id !== order.id &&
            o.status !== 'PAID' &&
            o.status !== 'COMPLETED' &&
            o.status !== 'CANCELLED' &&
            isOrderForTable(o, tbl)
        );
        if (anotherActive) {
          return {
            ...tbl,
            status: 'OCCUPIED' as const,
            currentOrderId: anotherActive.id,
          };
        }
        return {
          ...tbl,
          status: 'AVAILABLE' as const,
          currentOrderId: undefined,
          occupiedSince: undefined,
        };
      });
    }

    // 2. Automated Inventory Deduction based on Recipes!
    let updatedInventory = [...this.state.inventory];
    const newStockMovements: StockMovement[] = [];

    order.items.forEach((item) => {
      // Find recipe for product
      const recipe = this.state.recipes.find((r) => r.productId === item.productId);
      if (recipe) {
        recipe.ingredients.forEach((ing) => {
          const totalQtyToDeduct = ing.quantityRequired * item.quantity;
          
          updatedInventory = updatedInventory.map((invItem) => {
            if (invItem.id === ing.inventoryItemId) {
              const newStock = Math.max(0, roundToTwo(invItem.currentStock - totalQtyToDeduct));
              
              newStockMovements.push({
                id: `mov-${Date.now()}-${Math.random().toString(36).substring(7)}`,
                outletId: order.outletId,
                inventoryItemId: invItem.id,
                inventoryItemName: invItem.name,
                movementType: 'SALE_DEDUCTION',
                quantity: totalQtyToDeduct,
                unit: ing.unit,
                costPerUnit: ing.costPerUnit,
                referenceNo: invNo,
                notes: `Deducted for Order ${order.orderNumber} (${item.quantity}x ${item.productName})`,
                performedBy: this.state.currentUser.name,
                createdAt: new Date().toISOString(),
              });

              return {
                ...invItem,
                currentStock: newStock,
                lastUpdated: new Date().toISOString(),
              };
            }
            return invItem;
          });
        });
      }
    });

    // 3. Update Customer Spend & Loyalty Points (CRM)
    let updatedCustomers = [...this.state.customers];
    if (order.customerPhone) {
      const existingCustomer = updatedCustomers.find((c) => c.phone === order.customerPhone);
      const pointsEarned = Math.floor(order.finalTotal * 0.05); // 5% points

      if (existingCustomer) {
        const newTotalSpend = existingCustomer.totalSpend + order.finalTotal;
        const newPoints = existingCustomer.loyaltyPoints + pointsEarned;
        let newTier: 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM' = existingCustomer.tier;
        if (newTotalSpend > 20000) newTier = 'PLATINUM';
        else if (newTotalSpend > 10000) newTier = 'GOLD';
        else if (newTotalSpend > 3000) newTier = 'SILVER';

        updatedCustomers = updatedCustomers.map((c) =>
          c.id === existingCustomer.id
            ? {
                ...c,
                totalOrders: c.totalOrders + 1,
                totalSpend: newTotalSpend,
                loyaltyPoints: newPoints,
                tier: newTier,
                lastOrderDate: new Date().toISOString(),
              }
            : c
        );
      } else {
        // Create new customer profile
        const newCustomer: Customer = {
          id: `cust-${Date.now()}`,
          name: order.customerName || `Guest ${order.customerPhone.slice(-4)}`,
          phone: order.customerPhone,
          totalOrders: 1,
          totalSpend: order.finalTotal,
          loyaltyPoints: pointsEarned,
          tier: 'BRONZE',
          lastOrderDate: new Date().toISOString(),
          tags: ['New Customer'],
        };
        updatedCustomers.push(newCustomer);
      }
    }

    // 4. Update Shift Cash / UPI / Card Totals
    let updatedShift = this.state.currentShift;
    if (updatedShift && updatedShift.status === 'OPEN') {
      let cashDelta = 0;
      let upiDelta = 0;
      let cardDelta = 0;

      payments.forEach((p) => {
        if (p.method === 'CASH') cashDelta += p.amount;
        else if (p.method === 'UPI') upiDelta += p.amount;
        else if (p.method === 'CREDIT_CARD' || p.method === 'DEBIT_CARD') cardDelta += p.amount;
      });

      updatedShift = {
        ...updatedShift,
        cashSales: updatedShift.cashSales + cashDelta,
        upiSales: updatedShift.upiSales + upiDelta,
        cardSales: updatedShift.cardSales + cardDelta,
        expectedCashInDrawer: updatedShift.expectedCashInDrawer + cashDelta,
      };
    }

    this.state = {
      ...this.state,
      orders: this.state.orders.map((o) => (o.id === order.id ? updatedOrder : o)),
      tables: updatedTables,
      inventory: updatedInventory,
      customers: updatedCustomers,
      currentShift: updatedShift,
    };

    this.logAudit(
      'ORDER_SETTLED',
      'Order',
      order.id,
      `Order ${order.orderNumber} settled with invoice ${invNo} for ₹${totalPaid}`
    );

    this.showNotification('Payment Complete', `Order ${order.orderNumber} settled. Inventory deducted.`, 'success');
    this.persist();
    this.syncOrderToServer(updatedOrder);
    return updatedOrder;
  }

  // --- Offline Synchronization (Module 8) ---
  public async syncOfflineTransactions(): Promise<{ syncedCount: number; remainingCount: number }> {
    const queue = [...this.state.offlineQueue];
    if (queue.length === 0) {
      return { syncedCount: 0, remainingCount: 0 };
    }
    if (this.isSyncingOffline) {
      return { syncedCount: 0, remainingCount: queue.length };
    }

    this.isSyncingOffline = true;
    try {
      const result = await uploadOfflineQueue(queue, async (ordersBatch) => {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'SYNC_OFFLINE_ORDERS', orders: ordersBatch }),
        });
        if (!res.ok) return { ok: false };
        const json = await res.json().catch(() => ({}));
        return {
          ok: Boolean(json?.success),
          syncedIds: Array.isArray(json?.syncedIds) ? json.syncedIds : undefined,
        };
      });

      if (!result.networkReachable || result.syncedIds.length === 0) {
        this.state = {
          ...this.state,
          isOnline: result.networkReachable ? this.state.isOnline : false,
        };
        this.persist();
        return { syncedCount: 0, remainingCount: this.state.offlineQueue.length };
      }

      const syncedSet = new Set(result.syncedIds);
      const updatedOrders = this.state.orders.map((o) =>
        syncedSet.has(o.id) ? { ...o, syncedWithServer: true } : o
      );
      const remainingQueue = reconcileSyncedQueue(this.state.offlineQueue, syncedSet);

      this.state = {
        ...this.state,
        isOnline: true,
        orders: updatedOrders,
        offlineQueue: remainingQueue,
      };

      this.logAudit(
        'OFFLINE_SYNC',
        'SyncQueue',
        'batch',
        `Synchronized ${result.syncedIds.length} offline orders with cloud server.`
      );
      this.showNotification(
        'Back Online • Sync Complete',
        `Synced ${result.syncedIds.length} offline ${result.syncedIds.length === 1 ? 'order' : 'orders'} stored on this PC`,
        'success'
      );
      this.persist();
      return { syncedCount: result.syncedIds.length, remainingCount: remainingQueue.length };
    } finally {
      this.isSyncingOffline = false;
    }
  }

  // --- Purchase Manager Workflow (Module 7) ---
  public receiveGoodsReceivedNote(poId: string, grnNumber: string, invoiceNumber: string) {
    const po = this.state.purchaseOrders.find((p) => p.id === poId);
    if (!po) return;

    let updatedInventory = [...this.state.inventory];
    po.items.forEach((item) => {
      updatedInventory = updatedInventory.map((inv) => {
        if (inv.id === item.inventoryItemId) {
          return {
            ...inv,
            currentStock: roundToTwo(inv.currentStock + item.quantityOrdered),
            costPricePerUnit: item.unitRate,
            lastUpdated: new Date().toISOString(),
          };
        }
        return inv;
      });
    });

    const updatedPo: PurchaseOrder = {
      ...po,
      status: 'GRN_RECEIVED',
      grnNumber,
      supplierInvoiceNo: invoiceNumber,
      paymentStatus: 'PAID',
    };

    this.state = {
      ...this.state,
      inventory: updatedInventory,
      purchaseOrders: this.state.purchaseOrders.map((p) => (p.id === poId ? updatedPo : p)),
    };

    this.logAudit('GRN_RECEIVED', 'PurchaseOrder', poId, `GRN ${grnNumber} processed. Added items to inventory.`);
    this.showNotification('GRN Received', `Stock successfully replenished from PO ${po.poNumber}`, 'success');
    this.persist();
  }

  // --- Inventory Adjustments & Wastage ---
  public adjustStock(itemId: string, changeQty: number, type: 'INWARD' | 'WASTAGE' | 'ADJUSTMENT', reason: string) {
    let itemFoundName = '';
    const updatedInventory = this.state.inventory.map((item) => {
      if (item.id === itemId) {
        itemFoundName = item.name;
        const newStock = Math.max(0, roundToTwo(item.currentStock + changeQty));
        return {
          ...item,
          currentStock: newStock,
          lastUpdated: new Date().toISOString(),
        };
      }
      return item;
    });

    this.state = {
      ...this.state,
      inventory: updatedInventory,
    };

    this.logAudit('STOCK_ADJUSTED', 'Inventory', itemId, `Adjusted ${itemFoundName} by ${changeQty} (${type}: ${reason})`);
    this.showNotification('Stock Updated', `${itemFoundName} updated. Reason: ${reason}`, 'info');
    this.persist();
  }

  public addInventoryItem(
    input: Omit<InventoryItem, 'id' | 'outletId' | 'lastUpdated'>
  ): InventoryItem {
    const newItem: InventoryItem = {
      ...input,
      id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      outletId: this.state.currentOutletId,
      lastUpdated: new Date().toISOString(),
    };

    this.state = {
      ...this.state,
      inventory: [newItem, ...this.state.inventory],
    };

    this.logAudit(
      'STOCK_ITEM_ADDED',
      'Inventory',
      newItem.id,
      `Added stock item ${newItem.name} (${newItem.currentStock} ${newItem.unit})`
    );
    this.showNotification(
      'Stock Item Added',
      `${newItem.name} (${newItem.currentStock} ${newItem.unit}) added to inventory.`,
      'success'
    );
    this.persist();
    return newItem;
  }

  public removeInventoryItem(itemId: string) {
    const target = this.state.inventory.find((i) => i.id === itemId);
    if (!target) return;

    this.state = {
      ...this.state,
      inventory: this.state.inventory.filter((i) => i.id !== itemId),
      recipes: this.state.recipes.map((rec) => ({
        ...rec,
        ingredients: rec.ingredients.filter((ing) => ing.inventoryItemId !== itemId),
      })),
    };

    this.logAudit('STOCK_ITEM_REMOVED', 'Inventory', itemId, `Removed stock item ${target.name}`);
    this.showNotification('Stock Item Removed', `${target.name} removed from stock.`, 'warn');
    this.persist();
  }

  public clearAllInventory() {
    if (this.state.inventory.length === 0) return;
    const count = this.state.inventory.length;
    this.state = {
      ...this.state,
      inventory: [],
    };
    this.logAudit('STOCK_CLEARED', 'Inventory', 'all', `Removed all ${count} stock items`);
    this.showNotification('All Stock Cleared', `Removed ${count} items from stock.`, 'warn');
    this.persist();
  }

  // --- Table Transfers & Merges ---
  public transferTable(fromTableId: string, toTableId: string) {
    const fromTable = this.state.tables.find((t) => t.id === fromTableId);
    const toTable = this.state.tables.find((t) => t.id === toTableId);
    if (!fromTable || !toTable || !fromTable.currentOrderId) return;

    const orderId = fromTable.currentOrderId;
    const order = this.state.orders.find((o) => o.id === orderId);

    const updatedTables = this.state.tables.map((t) => {
      if (t.id === fromTableId) {
        return { ...t, status: 'AVAILABLE' as const, currentOrderId: undefined, occupiedSince: undefined };
      }
      if (t.id === toTableId) {
        return { ...t, status: 'OCCUPIED' as const, currentOrderId: orderId, occupiedSince: fromTable.occupiedSince };
      }
      return t;
    });

    let updatedOrders = this.state.orders;
    if (order) {
      updatedOrders = updatedOrders.map((o) =>
        o.id === orderId ? { ...o, tableId: toTableId, tableNumber: toTable.number } : o
      );
    }

    this.state = {
      ...this.state,
      tables: updatedTables,
      orders: updatedOrders,
    };

    this.logAudit('TABLE_TRANSFER', 'Table', fromTableId, `Transferred order from ${fromTable.number} to ${toTable.number}`);
    this.showNotification('Table Transferred', `Order moved from ${fromTable.number} to ${toTable.number}`, 'success');
    this.persist();
  }

  public updateTable(tableId: string, updates: Partial<Table>) {
    const updatedTables = this.state.tables.map((tbl) =>
      tbl.id === tableId || tbl.number === tableId ? { ...tbl, ...updates } : tbl
    );
    this.state = {
      ...this.state,
      tables: updatedTables,
    };
    this.persist();
  }

  public cancelOrder(orderId: string, reason = 'Order cleared by Cashier') {
    const order = this.state.orders.find((o) => o.id === orderId);
    if (!order) return;

    this.cancelledOrderIds.add(orderId);
    this.pendingOrderSyncs.set(orderId, Date.now());

    const updatedOrders = this.state.orders.filter((o) => o.id !== orderId);

    // Free table strictly for the matching table (keep OCCUPIED if another active order exists on that table)
    let updatedTables = [...this.state.tables];
    if (order.tableId || order.tableNumber) {
      updatedTables = updatedTables.map((tbl) => {
        if (!isOrderForTable(order, tbl)) return tbl;

        const anotherActive = updatedOrders.find(
          (o) =>
            o.status !== 'PAID' &&
            o.status !== 'COMPLETED' &&
            o.status !== 'CANCELLED' &&
            isOrderForTable(o, tbl)
        );
        if (anotherActive) {
          return {
            ...tbl,
            status: 'OCCUPIED' as const,
            currentOrderId: anotherActive.id,
          };
        }
        return {
          ...tbl,
          status: 'AVAILABLE' as const,
          currentOrderId: undefined,
          occupiedSince: undefined,
        };
      });
    }

    this.state = {
      ...this.state,
      orders: updatedOrders,
      tables: updatedTables,
    };

    this.logAudit('ORDER_CANCELLED', 'Order', orderId, `Order ${order.orderNumber} removed: ${reason}`);
    this.showNotification('Order Cleared', `Order ${order.orderNumber} removed. Table freed.`, 'warn');
    this.persist();
    this.syncOrderToServer({ ...order, status: 'CANCELLED', updatedAt: new Date().toISOString() });
  }

  // --- Cashier Shifts ---
  public openShift(cashierId: string, openingCash: number) {
    const user = this.state.users.find((u) => u.id === cashierId) || this.state.currentUser;
    const shift: Shift = {
      id: `shf-${Date.now()}`,
      outletId: this.state.currentOutletId,
      cashierId: user.id,
      cashierName: user.name,
      openedAt: new Date().toISOString(),
      openingCash,
      cashSales: 0,
      upiSales: 0,
      cardSales: 0,
      cashWithdrawals: 0,
      cashAdditions: 0,
      expectedCashInDrawer: openingCash,
      status: 'OPEN',
    };

    this.state = {
      ...this.state,
      currentShift: shift,
    };

    this.logAudit('SHIFT_OPENED', 'Shift', shift.id, `Shift opened by ${user.name} with float ₹${openingCash}`);
    this.showNotification('Shift Opened', `Cashier shift active with float ₹${openingCash}`, 'success');
    this.persist();
  }

  public closeShift(actualCash: number, notes?: string) {
    if (!this.state.currentShift) return;
    const diff = roundToTwo(actualCash - this.state.currentShift.expectedCashInDrawer);

    const closedShift: Shift = {
      ...this.state.currentShift,
      closedAt: new Date().toISOString(),
      actualCashInDrawer: actualCash,
      cashDifference: diff,
      status: 'CLOSED',
      notes,
    };

    this.state = {
      ...this.state,
      currentShift: closedShift,
    };

    this.logAudit(
      'SHIFT_CLOSED',
      'Shift',
      closedShift.id,
      `Shift closed. Expected ₹${closedShift.expectedCashInDrawer}, Actual ₹${actualCash}, Diff: ₹${diff}`
    );
    this.showNotification('Shift Closed', `Reconciliation complete. Difference: ₹${diff}`, diff === 0 ? 'success' : 'warn');
    this.persist();
  }

  // --- Marketing Campaign Execution (Module 9) ---
  public launchCampaign(campaign: MarketingCampaign) {
    const isNew = !this.state.campaigns.some((c) => c.id === campaign.id);
    const updated = isNew ? [campaign, ...this.state.campaigns] : this.state.campaigns.map((c) => (c.id === campaign.id ? campaign : c));

    this.state = {
      ...this.state,
      campaigns: updated,
    };

    this.logAudit('CAMPAIGN_LAUNCHED', 'MarketingCampaign', campaign.id, `Broadcast ${campaign.name} via ${campaign.channel}`);
    this.showNotification('Campaign Dispatched', `Sent to ${campaign.sentCount} recipients on ${campaign.channel}`, 'success');
    this.persist();
  }

  // --- Menu / Product Management (Module 5) ---
  public syncMenuToServer() {
    if (typeof window === 'undefined') return;
    const updatedAt = this.state.menuUpdatedAt || new Date().toISOString();
    fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'SYNC_MENU',
        products: this.state.products,
        categories: this.state.categories,
        updatedAt,
      }),
    })
      .then(() => {
        if (typeof BroadcastChannel !== 'undefined') {
          try {
            const bc = new BroadcastChannel('restroflow_realtime_sync');
            bc.postMessage({ type: 'MENU_UPDATED', menuUpdatedAt: updatedAt });
            bc.close();
          } catch {}
        }
      })
      .catch((err) => {
        console.warn('Menu server sync failed (saved locally):', err);
      });
  }

  public applyServerMenu(
    products: Product[],
    categories?: Category[],
    menuUpdatedAt?: string
  ) {
    if (!Array.isArray(products)) return;
    const currentTs = this.state.menuUpdatedAt ? new Date(this.state.menuUpdatedAt).getTime() : 0;
    const incomingTs = menuUpdatedAt ? new Date(menuUpdatedAt).getTime() : 0;
    if (menuUpdatedAt && currentTs >= incomingTs) {
      return;
    }

    this.state = {
      ...this.state,
      products,
      categories: Array.isArray(categories) && categories.length > 0 ? categories : this.state.categories,
      menuUpdatedAt: menuUpdatedAt || new Date().toISOString(),
    };
    this.persist();
  }

  public saveProduct(product: Product) {
    if (!canManageMenu(this.state.currentUser.role)) {
      this.showNotification('Owner access required', 'Only a business owner can edit menu items.', 'error');
      return;
    }

    const isNew = !this.state.products.some((p) => p.id === product.id);
    const updated = isNew
      ? [product, ...this.state.products]
      : this.state.products.map((p) => (p.id === product.id ? product : p));
    const menuUpdatedAt = new Date().toISOString();

    this.state = {
      ...this.state,
      products: updated,
      removedProductIds: this.state.removedProductIds.filter((id) => id !== product.id),
      menuUpdatedAt,
    };
    this.logAudit(isNew ? 'PRODUCT_CREATED' : 'PRODUCT_UPDATED', 'Product', product.id, `Menu item: ${product.name}`);
    this.showNotification('Menu Saved', `${product.name} updated across POS & Customer Portal`, 'success');
    this.persist();
    this.syncMenuToServer();
  }

  public toggleProductAvailability(productId: string) {
    if (!canManageMenu(this.state.currentUser.role)) {
      this.showNotification('Owner access required', 'Only a business owner can change menu availability.', 'error');
      return;
    }

    const menuUpdatedAt = new Date().toISOString();
    const updated = this.state.products.map((p) =>
      p.id === productId ? { ...p, isAvailable: !p.isAvailable } : p
    );
    this.state = { ...this.state, products: updated, menuUpdatedAt };
    this.persist();
    this.syncMenuToServer();
  }

  public removeProduct(productId: string) {
    if (!canManageMenu(this.state.currentUser.role)) {
      this.showNotification('Owner access required', 'Only a business owner can remove menu items.', 'error');
      return;
    }

    const product = this.state.products.find((item) => item.id === productId);
    if (!product) {
      this.showNotification('Menu item not found', 'Refresh the menu and try again.', 'error');
      return;
    }

    const menuUpdatedAt = new Date().toISOString();
    this.state = {
      ...this.state,
      products: removeMenuProduct(this.state.products, productId),
      removedProductIds: this.state.removedProductIds.includes(productId)
        ? this.state.removedProductIds
        : [...this.state.removedProductIds, productId],
      menuUpdatedAt,
    };
    this.logAudit('PRODUCT_REMOVED', 'Product', product.id, `Removed menu item: ${product.name}`);
    this.showNotification('Menu Item Removed', `${product.name} removed from POS & Customer Portal. Past orders are unchanged.`, 'success');
    this.persist();
    this.syncMenuToServer();
  }

  // --- Commercial White-Label Setup, Staff PINs & PC Backup ---
  public updateBusinessProfile(input: BusinessProfileInput) {
    const { tenant, outlets } = applyBusinessProfile(
      this.state.tenant,
      this.state.outlets,
      this.state.currentOutletId,
      input
    );

    this.state = {
      ...this.state,
      tenant,
      outlets,
    };

    this.logAudit(
      'BUSINESS_PROFILE_UPDATED',
      'Outlet',
      this.state.currentOutletId,
      `Updated brand "${tenant.name}", GSTIN: ${tenant.gstin}`
    );
    this.showNotification(
      'Company & Bill Settings Saved',
      `${tenant.name} branding, GSTIN & FSSAI updated across bills & POS.`,
      'success'
    );
    this.persist();
  }

  public updateStaffCredentials(userId: string, updates: { name?: string; pin?: string; phone?: string }) {
    const updatedUsers = updateStaffUser(this.state.users, userId, updates);
    const updatedCurrent =
      updatedUsers.find((u) => u.id === this.state.currentUser.id) || this.state.currentUser;

    this.state = {
      ...this.state,
      users: updatedUsers,
      currentUser: updatedCurrent,
    };

    this.logAudit('STAFF_UPDATED', 'User', userId, `Updated credentials for ${updates.name || userId}`);
    this.showNotification('Staff Credentials Updated', 'Staff name & 4-digit passcode saved.', 'success');
    this.persist();
  }

  public prepareCleanClientDatabase(
    input: BusinessProfileInput,
    options?: { clearMenu?: boolean; clearCustomers?: boolean; adminName?: string; adminPin?: string }
  ) {
    const { tenant, outlets } = applyBusinessProfile(
      this.state.tenant,
      this.state.outlets,
      this.state.currentOutletId,
      input
    );

    let updatedUsers = this.state.users;
    if (options?.adminName || options?.adminPin) {
      const ownerId = updatedUsers.find((u) => u.role === 'BUSINESS_OWNER')?.id || updatedUsers[0]?.id;
      if (ownerId) {
        updatedUsers = updateStaffUser(updatedUsers, ownerId, {
          name: options.adminName,
          pin: options.adminPin,
        });
      }
    }

    const cleanTables = this.state.tables.map((t) => ({
      ...t,
      status: 'AVAILABLE' as const,
      currentOrderId: undefined,
      occupiedSince: undefined,
    }));

    this.state = {
      ...this.state,
      tenant,
      outlets,
      users: updatedUsers,
      currentUser: updatedUsers[0] || this.state.currentUser,
      tables: cleanTables,
      orders: [],
      offlineQueue: [],
      inventory: [],
      purchaseOrders: [],
      currentShift: null,
      customers: options?.clearCustomers ? [] : this.state.customers,
      products: options?.clearMenu ? [] : this.state.products,
      removedProductIds: options?.clearMenu ? [] : this.state.removedProductIds,
      auditLogs: [],
    };

    this.logAudit(
      'CLIENT_ONBOARDING_RESET',
      'Tenant',
      tenant.id,
      `Initialized clean commercial POS database for ${tenant.name}`
    );
    this.showNotification(
      'Ready for New Client',
      `Clean POS initialized for ${tenant.name}. Old orders & test bills cleared.`,
      'success'
    );
    this.persist();
  }

  public exportBackupSnapshot(): string {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        schemaVersion: 'RESTROFLOW_COMMERCIAL_V1',
        ...this.state,
        notification: null,
      },
      null,
      2
    );
  }

  public importBackupSnapshot(rawJson: string): { ok: boolean; error?: string } {
    const check = parsePosBackupJson(rawJson);
    if (!check.ok || !check.parsed) {
      return { ok: false, error: check.error };
    }

    const parsed = check.parsed;
    this.state = {
      ...this.state,
      tenant: parsed.tenant,
      outlets: parsed.outlets,
      currentOutletId: parsed.currentOutletId || parsed.outlets[0].id,
      users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : this.state.users,
      currentUser:
        (Array.isArray(parsed.users) && parsed.users[0]) || this.state.currentUser,
      floors: Array.isArray(parsed.floors) ? parsed.floors : this.state.floors,
      tables: parsed.tables,
      categories: Array.isArray(parsed.categories) ? parsed.categories : this.state.categories,
      products: parsed.products,
      removedProductIds: Array.isArray(parsed.removedProductIds) ? parsed.removedProductIds : [],
      inventory: Array.isArray(parsed.inventory) ? parsed.inventory : this.state.inventory,
      recipes: Array.isArray(parsed.recipes) ? parsed.recipes : this.state.recipes,
      suppliers: Array.isArray(parsed.suppliers) ? parsed.suppliers : this.state.suppliers,
      purchaseOrders: Array.isArray(parsed.purchaseOrders) ? parsed.purchaseOrders : this.state.purchaseOrders,
      customers: Array.isArray(parsed.customers) ? parsed.customers : this.state.customers,
      orders: parsed.orders,
      currentShift: parsed.currentShift ?? this.state.currentShift,
      campaigns: Array.isArray(parsed.campaigns) ? parsed.campaigns : this.state.campaigns,
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : this.state.auditLogs,
      offlineQueue: Array.isArray(parsed.offlineQueue) ? parsed.offlineQueue : [],
      notification: null,
    };

    this.logAudit('BACKUP_RESTORED', 'Tenant', this.state.tenant.id, 'Restored POS database from PC backup file');
    this.showNotification(
      'Backup Restored',
      `Restored data for ${this.state.tenant.name} (${this.state.orders.length} orders)`,
      'success'
    );
    this.persist();
    return { ok: true };
  }

  // --- Audit Logging ---
  public logAudit(action: string, entity: string, entityId: string, details: string, severity: 'INFO' | 'WARN' | 'CRITICAL' = 'INFO') {
    const log: AuditLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      outletId: this.state.currentOutletId,
      userId: this.state.currentUser.id,
      userName: this.state.currentUser.name,
      action,
      entity,
      entityId,
      details,
      timestamp: new Date().toISOString(),
      severity,
    };

    this.state = {
      ...this.state,
      auditLogs: [log, ...this.state.auditLogs.slice(0, 99)],
    };
  }
}

// Singleton Store instance
export const restroStore = new Store();

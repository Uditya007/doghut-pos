// RestroFlow Operating System - Core Domain Types

export type Role = 
  | 'SUPER_ADMIN'
  | 'BUSINESS_OWNER'
  | 'OUTLET_MANAGER'
  | 'CASHIER'
  | 'WAITER'
  | 'KITCHEN_STAFF'
  | 'INVENTORY_MANAGER'
  | 'PURCHASE_MANAGER'
  | 'ACCOUNTANT'
  | 'MARKETING_MANAGER';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  phone: string;
  outletId: string;
  avatar?: string;
  pin: string; // 4-digit PIN for quick cashier/captain switch
}

export interface Tenant {
  id: string;
  name: string;
  legalEntity: string;
  gstin: string;
  currency: string;
  currencySymbol: string;
  plan: 'STARTER' | 'GROWTH' | 'ENTERPRISE';
  planStatus: 'ACTIVE' | 'TRIAL' | 'PAST_DUE';
  maxOutlets: number;
  maxStaff: number;
  createdAt: string;
}

export interface Outlet {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  gstin: string;
  fssaiLicense: string;
  isActive: boolean;
  taxConfig: TaxConfig;
  serviceChargePercentage: number;
  isServiceChargeEnabled: boolean;
  packagingChargeDineIn: number;
  packagingChargeTakeaway: number;
  deliveryCharge: number;
  roundOffMode: 'NEAREST' | 'FLOOR' | 'CEIL' | 'NONE';
}

export interface TaxConfig {
  gstType: 'COMPOSITION' | 'REGULAR'; // 5% flat or 2.5% CGST + 2.5% SGST or 18%
  cgstRate: number; // e.g., 2.5 for 5% total
  sgstRate: number; // e.g., 2.5
  igstRate: number; // 5.0
  inclusivePricing: boolean;
}

export type OrderType = 
  | 'DINE_IN'
  | 'TAKEAWAY'
  | 'DELIVERY'
  | 'PICKUP'
  | 'QR_ORDER'
  | 'ONLINE_AGGREGATOR'
  | 'COUNTER';

export type OrderStatus = 
  | 'DRAFT'
  | 'PLACED'
  | 'CONFIRMED'
  | 'KITCHEN_PREPARING'
  | 'READY'
  | 'SERVED'
  | 'BILLED'
  | 'PAID'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REFUNDED';

export type PaymentMethod = 
  | 'CASH'
  | 'UPI'
  | 'CREDIT_CARD'
  | 'DEBIT_CARD'
  | 'WALLET'
  | 'CUSTOMER_CREDIT'
  | 'ONLINE_GATEWAY'
  | 'SPLIT';

export interface PaymentRecord {
  id: string;
  orderId: string;
  method: PaymentMethod;
  amount: number;
  referenceNo?: string;
  paidAt: string;
  collectedBy: string;
}

export type DietaryType = 'VEG' | 'NON_VEG' | 'EGG' | 'VEGAN';

export interface ModifierOption {
  id: string;
  name: string;
  price: number;
  default?: boolean;
}

export interface ModifierGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  options: ModifierOption[];
}

export interface ProductVariant {
  id: string;
  name: string; // e.g., "Half", "Full", "Regular", "Large"
  price: number;
  sku: string;
  recipeId?: string;
}

export interface Product {
  id: string;
  outletId?: string; // empty means global to tenant
  categoryId: string;
  subcategoryId?: string;
  name: string;
  shortCode: string;
  description: string;
  dietary: DietaryType;
  basePrice: number;
  gstRate: number; // e.g., 5 or 18
  isAvailable: boolean;
  variants: ProductVariant[];
  modifierGroups: ModifierGroup[];
  kitchenStation: 'MAIN_KITCHEN' | 'BEVERAGE' | 'BAKERY' | 'DESSERT' | 'PACKING';
  imageUrl?: string;
  recipeId?: string;
  happyHourPrice?: number;
  onlinePrice?: number;
  taxInclusive: boolean;
}

export interface Category {
  id: string;
  name: string;
  icon?: string;
  displayOrder: number;
  isActive: boolean;
  subcategories: string[];
}

export interface Table {
  id: string;
  outletId: string;
  floorId: string;
  number: string;
  capacity: number;
  status: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'BILL_PRINTED' | 'CLEANING';
  currentOrderId?: string;
  assignedWaiterId?: string;
  assignedWaiterName?: string;
  occupiedSince?: string;
  shape: 'ROUND' | 'RECTANGLE' | 'SQUARE';
  positionX: number;
  positionY: number;
}

export interface Floor {
  id: string;
  outletId: string;
  name: string; // e.g., "Ground Floor - AC Dining", "Rooftop Lounge", "Garden"
  displayOrder: number;
}

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  variantId?: string;
  variantName?: string;
  quantity: number;
  unitPrice: number;
  selectedModifiers: {
    groupId: string;
    optionId: string;
    name: string;
    price: number;
  }[];
  notes?: string;
  gstRate: number;
  discountAmount: number;
  subtotal: number;
  taxAmount: number;
  total: number;
  kitchenStation: 'MAIN_KITCHEN' | 'BEVERAGE' | 'BAKERY' | 'DESSERT' | 'PACKING';
  kotId?: string;
  status: 'PENDING' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';
  prepTimeMinutes?: number;
}

export interface KOT {
  id: string;
  kotNumber: number;
  orderId: string;
  outletId: string;
  tableNumber?: string;
  orderType: OrderType;
  waiterName?: string;
  kitchenStation: string;
  createdAt: string;
  items: {
    productId: string;
    productName: string;
    variantName?: string;
    quantity: number;
    modifiers: string[];
    notes?: string;
  }[];
  status: 'PENDING' | 'ACCEPTED' | 'PREPARING' | 'READY' | 'SERVED';
}

export interface Order {
  id: string;
  outletId: string;
  orderNumber: string;
  invoiceNumber?: string;
  orderType: OrderType;
  status: OrderStatus;
  tableId?: string;
  tableNumber?: string;
  waiterId?: string;
  waiterName?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  items: OrderItem[];
  subtotal: number;
  itemDiscountTotal: number;
  billDiscountType?: 'PERCENT' | 'FIXED';
  billDiscountValue?: number;
  billDiscountAmount: number;
  discountReason?: string;
  netAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  serviceCharge: number;
  packagingCharge: number;
  deliveryCharge: number;
  roundOff: number;
  finalTotal: number;
  payments: PaymentRecord[];
  isPaid: boolean;
  kots: KOT[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
  syncedWithServer: boolean;
  isOfflineCreated?: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  totalOrders: number;
  totalSpend: number;
  loyaltyPoints: number;
  tier: 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM';
  favoriteItems?: string[];
  lastOrderDate?: string;
  notes?: string;
  tags: string[];
}

export type UnitOfMeasure = 'KG' | 'G' | 'L' | 'ML' | 'PCS' | 'BOX' | 'PKT';

export interface InventoryItem {
  id: string;
  outletId: string;
  name: string;
  code: string;
  category: 'RAW_MATERIAL' | 'SEMI_FINISHED' | 'BEVERAGE' | 'PACKAGING' | 'CONSUMABLE';
  currentStock: number;
  unit: UnitOfMeasure;
  minAlertLevel: number;
  reorderQuantity: number;
  costPricePerUnit: number;
  supplierId?: string;
  batchNumber?: string;
  expiryDate?: string;
  lastUpdated: string;
}

export interface RecipeIngredient {
  inventoryItemId: string;
  inventoryItemName: string;
  quantityRequired: number;
  unit: UnitOfMeasure;
  costPerUnit: number;
  totalIngredientCost: number;
  wastagePercent: number; // e.g. 5% peeling/trimming loss
}

export interface Recipe {
  id: string;
  productId: string;
  productName: string;
  variantId?: string;
  ingredients: RecipeIngredient[];
  preparationTimeMinutes: number;
  totalFoodCost: number;
  suggestedSellingPrice: number;
  grossProfitMarginPercent: number;
}

export interface StockMovement {
  id: string;
  outletId: string;
  inventoryItemId: string;
  inventoryItemName: string;
  movementType: 'INWARD' | 'OUTWARD' | 'SALE_DEDUCTION' | 'WASTAGE' | 'ADJUSTMENT' | 'TRANSFER';
  quantity: number;
  unit: UnitOfMeasure;
  costPerUnit: number;
  referenceNo?: string;
  notes?: string;
  performedBy: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  gstin?: string;
  paymentTerms: string; // e.g., "Net 15 Days", "Immediate Cash"
  outstandingBalance: number;
  suppliedItems: string[];
}

export interface PurchaseOrderItem {
  inventoryItemId: string;
  itemName: string;
  quantityOrdered: number;
  quantityReceived: number;
  unit: UnitOfMeasure;
  unitRate: number;
  gstRate: number;
  totalAmount: number;
}

export interface PurchaseOrder {
  id: string;
  outletId: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  items: PurchaseOrderItem[];
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  status: 'DRAFT' | 'ORDERED' | 'PARTIALLY_RECEIVED' | 'GRN_RECEIVED' | 'CANCELLED';
  expectedDeliveryDate: string;
  createdDate: string;
  grnNumber?: string;
  supplierInvoiceNo?: string;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
}

export interface Shift {
  id: string;
  outletId: string;
  cashierId: string;
  cashierName: string;
  openedAt: string;
  closedAt?: string;
  openingCash: number;
  cashSales: number;
  upiSales: number;
  cardSales: number;
  cashWithdrawals: number;
  cashAdditions: number;
  expectedCashInDrawer: number;
  actualCashInDrawer?: number;
  cashDifference?: number;
  status: 'OPEN' | 'CLOSED';
  notes?: string;
}

export interface MarketingCampaign {
  id: string;
  outletId: string;
  name: string;
  channel: 'WHATSAPP' | 'SMS' | 'EMAIL';
  targetSegment: 'ALL' | 'VIP_CUSTOMERS' | 'INACTIVE_30_DAYS' | 'HIGH_SPENDERS' | 'BIRTHDAY_MONTH';
  couponCode?: string;
  discountPercent?: number;
  messageTemplate: string;
  scheduledAt: string;
  sentCount: number;
  deliveredCount: number;
  redemptionCount: number;
  revenueGenerated: number;
  status: 'DRAFT' | 'SCHEDULED' | 'SENT' | 'COMPLETED';
}

export interface AuditLog {
  id: string;
  outletId: string;
  userId: string;
  userName: string;
  action: string;
  entity: string;
  entityId: string;
  details: string;
  timestamp: string;
  severity: 'INFO' | 'WARN' | 'CRITICAL';
}

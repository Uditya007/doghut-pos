// Centralized Financial Calculation Engine for RestroFlow
// Handles deterministic calculations for item totals, modifiers, discounts, taxes (CGST/SGST/IGST),
// service charges, packaging, delivery fees, and round-offs.

import { OrderItem, Outlet, TaxConfig } from '@/types';

export interface CalculationInput {
  items: Array<{
    unitPrice: number;
    quantity: number;
    selectedModifiers?: Array<{ price: number }>;
    discountAmount?: number;
    gstRate: number; // e.g. 5 for 5%
    taxInclusive?: boolean;
  }>;
  billDiscountType?: 'PERCENT' | 'FIXED';
  billDiscountValue?: number;
  outlet: {
    taxConfig: TaxConfig;
    isServiceChargeEnabled: boolean;
    serviceChargePercentage: number;
    packagingChargeTakeaway: number;
    deliveryCharge: number;
    roundOffMode: 'NEAREST' | 'FLOOR' | 'CEIL' | 'NONE';
  };
  orderType: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'PICKUP' | 'QR_ORDER' | 'ONLINE_AGGREGATOR' | 'COUNTER';
}

export interface FinancialCalculationResult {
  subtotal: number;
  itemDiscountTotal: number;
  billDiscountAmount: number;
  totalDiscount: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  serviceCharge: number;
  packagingCharge: number;
  deliveryCharge: number;
  preRoundTotal: number;
  roundOff: number;
  finalTotal: number;
  itemBreakdown: Array<{
    itemSubtotal: number;
    itemTax: number;
    itemTotal: number;
  }>;
}

export function roundToTwo(num: number): number {
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function calculateOrderFinancials(input: CalculationInput): FinancialCalculationResult {
  const { items, billDiscountType, billDiscountValue = 0, outlet, orderType } = input;

  let subtotal = 0;
  let itemDiscountTotal = 0;
  const itemBreakdown: Array<{ itemSubtotal: number; itemTax: number; itemTotal: number }> = [];

  // 1. Calculate each item's base subtotal (inclusive of modifiers) and item discounts
  const processedItems = items.map((item) => {
    const modifierTotal = (item.selectedModifiers || []).reduce((acc, m) => acc + (m.price || 0), 0);
    const effectiveUnitPrice = item.unitPrice + modifierTotal;
    const rawItemSubtotal = effectiveUnitPrice * item.quantity;
    const itemDiscount = item.discountAmount || 0;
    const netItemSubtotal = Math.max(0, rawItemSubtotal - itemDiscount);

    subtotal += rawItemSubtotal;
    itemDiscountTotal += itemDiscount;

    return {
      ...item,
      rawItemSubtotal,
      netItemSubtotal,
    };
  });

  subtotal = roundToTwo(subtotal);
  itemDiscountTotal = roundToTwo(itemDiscountTotal);

  // 2. Calculate Bill-Level Discount
  let billDiscountAmount = 0;
  const subtotalAfterItemDiscounts = Math.max(0, subtotal - itemDiscountTotal);

  if (billDiscountType === 'PERCENT' && billDiscountValue > 0) {
    billDiscountAmount = roundToTwo((subtotalAfterItemDiscounts * billDiscountValue) / 100);
  } else if (billDiscountType === 'FIXED' && billDiscountValue > 0) {
    billDiscountAmount = Math.min(subtotalAfterItemDiscounts, roundToTwo(billDiscountValue));
  }

  const totalDiscount = roundToTwo(itemDiscountTotal + billDiscountAmount);

  // 3. Pro-rate bill discount across items to accurately apply GST per item tax slab
  let totalCGST = 0;
  let totalSGST = 0;
  let totalIGST = 0;
  let taxableAmount = 0;

  processedItems.forEach((item) => {
    // Pro-rate discount portion
    const itemDiscountRatio = subtotalAfterItemDiscounts > 0 
      ? item.netItemSubtotal / subtotalAfterItemDiscounts 
      : 0;
    const allocatedBillDiscount = roundToTwo(billDiscountAmount * itemDiscountRatio);
    const itemTaxable = Math.max(0, item.netItemSubtotal - allocatedBillDiscount);

    taxableAmount += itemTaxable;

    let itemCGST = 0;
    let itemSGST = 0;
    let itemIGST = 0;

    if (outlet.taxConfig.inclusivePricing || item.taxInclusive) {
      // Reverse calculate tax: Price = Base * (1 + rate / 100)
      const baseAmount = itemTaxable / (1 + item.gstRate / 100);
      const totalItemTax = itemTaxable - baseAmount;
      itemCGST = roundToTwo(totalItemTax / 2);
      itemSGST = roundToTwo(totalItemTax / 2);
    } else {
      // Forward tax calculation
      const cgstRate = item.gstRate / 2;
      const sgstRate = item.gstRate / 2;
      itemCGST = roundToTwo((itemTaxable * cgstRate) / 100);
      itemSGST = roundToTwo((itemTaxable * sgstRate) / 100);
    }

    totalCGST += itemCGST;
    totalSGST += itemSGST;

    const itemTax = itemCGST + itemSGST;
    itemBreakdown.push({
      itemSubtotal: roundToTwo(item.netItemSubtotal),
      itemTax: roundToTwo(itemTax),
      itemTotal: roundToTwo(itemTaxable + (outlet.taxConfig.inclusivePricing ? 0 : itemTax)),
    });
  });

  taxableAmount = roundToTwo(taxableAmount);
  const cgst = roundToTwo(totalCGST);
  const sgst = roundToTwo(totalSGST);
  const igst = roundToTwo(totalIGST);
  const totalTax = roundToTwo(cgst + sgst + igst);

  // 4. Calculate Service Charge (Typically only on Dine-In)
  let serviceCharge = 0;
  if (orderType === 'DINE_IN' && outlet.isServiceChargeEnabled && outlet.serviceChargePercentage > 0) {
    serviceCharge = roundToTwo((taxableAmount * outlet.serviceChargePercentage) / 100);
  }

  // 5. Calculate Packaging Charge (Takeaway & Delivery)
  let packagingCharge = 0;
  if (orderType === 'TAKEAWAY') {
    packagingCharge = outlet.packagingChargeTakeaway || 0;
  } else if (orderType === 'DELIVERY') {
    packagingCharge = outlet.packagingChargeTakeaway || 0;
  }

  // 6. Calculate Delivery Charge
  let deliveryCharge = 0;
  if (orderType === 'DELIVERY') {
    deliveryCharge = outlet.deliveryCharge || 0;
  }

  // 7. Calculate Pre-round Total & Round Off
  const preRoundTotal = roundToTwo(
    taxableAmount + 
    (outlet.taxConfig.inclusivePricing ? 0 : totalTax) + 
    serviceCharge + 
    packagingCharge + 
    deliveryCharge
  );

  let finalTotal = preRoundTotal;
  let roundOff = 0;

  switch (outlet.roundOffMode) {
    case 'NEAREST': {
      const rounded = Math.round(preRoundTotal);
      roundOff = roundToTwo(rounded - preRoundTotal);
      finalTotal = rounded;
      break;
    }
    case 'FLOOR': {
      const rounded = Math.floor(preRoundTotal);
      roundOff = roundToTwo(rounded - preRoundTotal);
      finalTotal = rounded;
      break;
    }
    case 'CEIL': {
      const rounded = Math.ceil(preRoundTotal);
      roundOff = roundToTwo(rounded - preRoundTotal);
      finalTotal = rounded;
      break;
    }
    case 'NONE':
    default:
      roundOff = 0;
      finalTotal = preRoundTotal;
      break;
  }

  return {
    subtotal,
    itemDiscountTotal,
    billDiscountAmount,
    totalDiscount,
    taxableAmount,
    cgst,
    sgst,
    igst,
    totalTax,
    serviceCharge,
    packagingCharge,
    deliveryCharge,
    preRoundTotal,
    roundOff,
    finalTotal: Math.max(0, finalTotal),
    itemBreakdown,
  };
}

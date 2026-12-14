// Standalone Unit Test Suite for RestroFlow Centralized Financial Engine
import test from 'node:test';
import assert from 'node:assert/strict';

// Import compiled or pure calculation logic
function roundToTwo(num) {
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function calculateOrderFinancials(input) {
  const { items, billDiscountType, billDiscountValue = 0, outlet, orderType } = input;

  let subtotal = 0;
  let itemDiscountTotal = 0;
  const itemBreakdown = [];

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

  let billDiscountAmount = 0;
  const subtotalAfterItemDiscounts = Math.max(0, subtotal - itemDiscountTotal);

  if (billDiscountType === 'PERCENT' && billDiscountValue > 0) {
    billDiscountAmount = roundToTwo((subtotalAfterItemDiscounts * billDiscountValue) / 100);
  } else if (billDiscountType === 'FIXED' && billDiscountValue > 0) {
    billDiscountAmount = Math.min(subtotalAfterItemDiscounts, roundToTwo(billDiscountValue));
  }

  let totalCGST = 0;
  let totalSGST = 0;
  let totalIGST = 0;
  let taxableAmount = 0;

  processedItems.forEach((item) => {
    const itemDiscountRatio = subtotalAfterItemDiscounts > 0 
      ? item.netItemSubtotal / subtotalAfterItemDiscounts 
      : 0;
    const allocatedBillDiscount = roundToTwo(billDiscountAmount * itemDiscountRatio);
    const itemTaxable = Math.max(0, item.netItemSubtotal - allocatedBillDiscount);

    taxableAmount += itemTaxable;

    let itemCGST = 0;
    let itemSGST = 0;

    if (outlet.taxConfig.inclusivePricing || item.taxInclusive) {
      const baseAmount = itemTaxable / (1 + item.gstRate / 100);
      const totalItemTax = itemTaxable - baseAmount;
      itemCGST = roundToTwo(totalItemTax / 2);
      itemSGST = roundToTwo(totalItemTax / 2);
    } else {
      const cgstRate = item.gstRate / 2;
      const sgstRate = item.gstRate / 2;
      itemCGST = roundToTwo((itemTaxable * cgstRate) / 100);
      itemSGST = roundToTwo((itemTaxable * sgstRate) / 100);
    }

    totalCGST += itemCGST;
    totalSGST += itemSGST;
  });

  taxableAmount = roundToTwo(taxableAmount);
  const cgst = roundToTwo(totalCGST);
  const sgst = roundToTwo(totalSGST);
  const totalTax = roundToTwo(cgst + sgst);

  let serviceCharge = 0;
  if (orderType === 'DINE_IN' && outlet.isServiceChargeEnabled && outlet.serviceChargePercentage > 0) {
    serviceCharge = roundToTwo((taxableAmount * outlet.serviceChargePercentage) / 100);
  }

  let packagingCharge = 0;
  if (orderType === 'TAKEAWAY' || orderType === 'DELIVERY') {
    packagingCharge = outlet.packagingChargeTakeaway || 0;
  }

  let deliveryCharge = 0;
  if (orderType === 'DELIVERY') {
    deliveryCharge = outlet.deliveryCharge || 0;
  }

  const preRoundTotal = roundToTwo(
    taxableAmount + 
    (outlet.taxConfig.inclusivePricing ? 0 : totalTax) + 
    serviceCharge + 
    packagingCharge + 
    deliveryCharge
  );

  let finalTotal = preRoundTotal;
  let roundOff = 0;

  if (outlet.roundOffMode === 'NEAREST') {
    const rounded = Math.round(preRoundTotal);
    roundOff = roundToTwo(rounded - preRoundTotal);
    finalTotal = rounded;
  }

  return {
    subtotal,
    itemDiscountTotal,
    billDiscountAmount,
    taxableAmount,
    cgst,
    sgst,
    totalTax,
    serviceCharge,
    packagingCharge,
    deliveryCharge,
    preRoundTotal,
    roundOff,
    finalTotal,
  };
}

const mockOutlet = {
  taxConfig: {
    gstType: 'REGULAR',
    cgstRate: 2.5,
    sgstRate: 2.5,
    igstRate: 5.0,
    inclusivePricing: false,
  },
  isServiceChargeEnabled: true,
  serviceChargePercentage: 5,
  packagingChargeTakeaway: 25,
  deliveryCharge: 40,
  roundOffMode: 'NEAREST',
};

test('Scenario 1: Simple Dine-in order with 5% GST and 5% Service Charge', () => {
  const result = calculateOrderFinancials({
    items: [
      { unitPrice: 380, quantity: 2, gstRate: 5 }, // 760
    ],
    outlet: mockOutlet,
    orderType: 'DINE_IN',
  });

  assert.equal(result.subtotal, 760);
  assert.equal(result.cgst, 19); // 2.5% of 760
  assert.equal(result.sgst, 19); // 2.5% of 760
  assert.equal(result.totalTax, 38);
  assert.equal(result.serviceCharge, 38); // 5% of 760
  assert.equal(result.packagingCharge, 0);
  // Pre-round: 760 + 38 (tax) + 38 (service) = 836
  assert.equal(result.finalTotal, 836);
  assert.equal(result.roundOff, 0);
});

test('Scenario 2: Takeaway order with packaging fee and 10% bill discount', () => {
  const result = calculateOrderFinancials({
    items: [
      { unitPrice: 420, quantity: 1, gstRate: 5 },
      { unitPrice: 85, quantity: 2, gstRate: 5 }, // 170 => Subtotal 590
    ],
    billDiscountType: 'PERCENT',
    billDiscountValue: 10, // 59 discount => Taxable: 531
    outlet: mockOutlet,
    orderType: 'TAKEAWAY',
  });

  assert.equal(result.subtotal, 590);
  assert.equal(result.billDiscountAmount, 59);
  assert.equal(result.taxableAmount, 531);
  assert.equal(result.cgst, 13.28); // 2.5% of 531 = 13.275 -> 13.28
  assert.equal(result.sgst, 13.28);
  assert.equal(result.packagingCharge, 25);
  assert.equal(result.serviceCharge, 0); // No service charge on takeaway
  // Pre-round: 531 + 26.56 + 25 = 582.56 => Nearest = 583
  assert.equal(result.finalTotal, 583);
  assert.equal(result.roundOff, 0.44);
});

test('Scenario 3: Product Modifiers & Portion Add-ons', () => {
  const result = calculateOrderFinancials({
    items: [
      {
        unitPrice: 380,
        quantity: 1,
        selectedModifiers: [{ price: 40 }, { price: 20 }], // +60 => 440
        gstRate: 5,
      },
    ],
    outlet: mockOutlet,
    orderType: 'DINE_IN',
  });

  assert.equal(result.subtotal, 440);
  assert.equal(result.cgst, 11);
  assert.equal(result.sgst, 11);
  assert.equal(result.totalTax, 22);
  assert.equal(result.serviceCharge, 22);
  assert.equal(result.finalTotal, 484);
});

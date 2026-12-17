// Hardware & Thermal Print Abstraction Layer (80mm & 58mm POS Printers)
import { Order, KOT, Outlet } from '@/types';

export interface PrintReceiptOptions {
  width: '80mm' | '58mm';
  showGST: boolean;
  duplicateCopy?: boolean;
}

export function generateThermalInvoiceHTML(order: Order, outlet: Outlet, options: PrintReceiptOptions = { width: '80mm', showGST: true }): string {
  const is80mm = options.width === '80mm';
  const widthPx = is80mm ? '300px' : '220px';

  const itemsHtml = order.items.map(item => `
    <tr style="border-bottom: 1px dashed #ddd;">
      <td style="padding: 4px 0; text-align: left; vertical-align: top;">
        <div style="font-weight: 600;">${item.productName}</div>
        ${item.variantName ? `<div style="font-size: 11px; color: #555;">[${item.variantName}]</div>` : ''}
        ${(item.selectedModifiers || []).length > 0 ? `<div style="font-size: 10px; color: #666;">+ ${item.selectedModifiers.map(m => m.name).join(', ')}</div>` : ''}
        ${item.notes ? `<div style="font-size: 10px; font-style: italic;">Note: ${item.notes}</div>` : ''}
      </td>
      <td style="padding: 4px 0; text-align: center; vertical-align: top;">${item.quantity}</td>
      <td style="padding: 4px 0; text-align: right; vertical-align: top;">₹${item.unitPrice}</td>
      <td style="padding: 4px 0; text-align: right; vertical-align: top; font-weight: 600;">₹${item.subtotal}</td>
    </tr>
  `).join('');

  const fullAddress =
    outlet.city &&
    !outlet.address.toLowerCase().includes(outlet.city.toLowerCase())
      ? `${outlet.address}, ${outlet.city}`
      : outlet.address;

  return `
    <div style="width: ${widthPx}; font-family: 'Courier New', Courier, monospace; font-size: 12px; color: #000; margin: 0 auto; padding: 10px; line-height: 1.3;">
      <div style="text-align: center; border-bottom: 1px dashed #000; padding-bottom: 8px; margin-bottom: 8px;">
        <h2 style="margin: 0; font-size: 17px; font-weight: bold;">${outlet.name}</h2>
        <div style="font-size: 10px; margin-top: 2px;">${fullAddress}</div>
        <div style="font-size: 10px;">Phone: ${outlet.phone}</div>
        <div style="font-weight: bold; font-size: 11px; margin-top: 4px;">GSTIN: ${outlet.gstin}</div>
        <div style="font-size: 10px;">FSSAI Reg. No.: ${outlet.fssaiLicense}</div>
      </div>

      <div style="border-bottom: 1px dashed #000; padding-bottom: 6px; margin-bottom: 6px; font-size: 11px;">
        <div style="display: flex; justify-content: space-between;">
          <span><strong>Bill No:</strong> ${order.invoiceNumber || order.orderNumber}</span>
          <span><strong>Type:</strong> ${order.orderType}</span>
        </div>
        <div style="display: flex; justify-content: space-between;">
          <span><strong>Date:</strong> ${new Date(order.createdAt).toLocaleDateString('en-IN')}</span>
          <span><strong>Time:</strong> ${new Date(order.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        ${order.tableNumber ? `<div><strong>Table:</strong> ${order.tableNumber} ${order.waiterName ? `| Waiter: ${order.waiterName}` : ''}</div>` : ''}
        ${order.customerName ? `<div><strong>Customer:</strong> ${order.customerName} (${order.customerPhone || ''})</div>` : ''}
      </div>

      <table style="width: 100%; border-collapse: collapse; margin-bottom: 8px; font-size: 11px;">
        <thead>
          <tr style="border-bottom: 1px solid #000; border-top: 1px solid #000;">
            <th style="text-align: left; padding: 3px 0;">Item</th>
            <th style="text-align: center; padding: 3px 0;">Qty</th>
            <th style="text-align: right; padding: 3px 0;">Rate</th>
            <th style="text-align: right; padding: 3px 0;">Amt</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>

      <div style="border-top: 1px dashed #000; padding-top: 6px; font-size: 11px;">
        <div style="display: flex; justify-content: space-between;">
          <span>Sub Total:</span>
          <span>₹${order.subtotal.toFixed(2)}</span>
        </div>
        ${order.billDiscountAmount > 0 ? `
        <div style="display: flex; justify-content: space-between; color: #b91c1c;">
          <span>Discount ${order.discountReason ? `(${order.discountReason})` : ''}:</span>
          <span>-₹${order.billDiscountAmount.toFixed(2)}</span>
        </div>` : ''}
        <div style="display: flex; justify-content: space-between;">
          <span>CGST (2.5%):</span>
          <span>₹${order.cgst.toFixed(2)}</span>
        </div>
        <div style="display: flex; justify-content: space-between;">
          <span>SGST (2.5%):</span>
          <span>₹${order.sgst.toFixed(2)}</span>
        </div>
        ${order.serviceCharge > 0 ? `
        <div style="display: flex; justify-content: space-between;">
          <span>Service Charge (5%):</span>
          <span>₹${order.serviceCharge.toFixed(2)}</span>
        </div>` : ''}
        ${order.packagingCharge > 0 ? `
        <div style="display: flex; justify-content: space-between;">
          <span>Packaging Charge:</span>
          <span>₹${order.packagingCharge.toFixed(2)}</span>
        </div>` : ''}
        ${order.deliveryCharge > 0 ? `
        <div style="display: flex; justify-content: space-between;">
          <span>Delivery Charge:</span>
          <span>₹${order.deliveryCharge.toFixed(2)}</span>
        </div>` : ''}
        ${order.roundOff !== 0 ? `
        <div style="display: flex; justify-content: space-between;">
          <span>Round Off:</span>
          <span>₹${order.roundOff.toFixed(2)}</span>
        </div>` : ''}
        <div style="display: flex; justify-content: space-between; font-size: 14px; font-weight: bold; border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 4px 0; margin-top: 4px;">
          <span>NET PAYABLE:</span>
          <span>₹${order.finalTotal.toFixed(2)}</span>
        </div>
        ${order.isPaid ? `
        <div style="margin-top: 6px; padding: 4px 6px; border: 1px solid #000; font-size: 11px;">
          <div style="display: flex; justify-content: space-between; font-weight: bold;">
            <span>STATUS:</span>
            <span>PAID</span>
          </div>
          ${(order.payments || []).map((p) => `
          <div style="display: flex; justify-content: space-between; font-size: 10px; margin-top: 2px;">
            <span>Paid via ${p.method.replace('_', ' ')}:</span>
            <span>₹${p.amount.toFixed(2)}</span>
          </div>`).join('')}
        </div>` : ''}
      </div>

      <div style="text-align: center; margin-top: 12px; font-size: 10px; border-top: 1px dashed #000; padding-top: 8px;">
        <div>*** THANK YOU FOR DINING WITH US ***</div>
        <div>Please visit again. Thank you.</div>
        <div style="margin-top: 4px; font-size: 9px; color: #555;">Powered by दोghut POS</div>
      </div>
    </div>
  `;
}

export function generateKOTPrintHTML(kot: KOT, outletName: string): string {
  const itemsHtml = kot.items.map(it => `
    <tr style="border-bottom: 1px dashed #000;">
      <td style="padding: 6px 0; text-align: left; font-size: 14px; font-weight: bold;">
        ${it.productName} ${it.variantName ? `[${it.variantName}]` : ''}
        ${it.modifiers.length > 0 ? `<div style="font-size: 11px; font-weight: normal;">* ${it.modifiers.join(', ')}</div>` : ''}
        ${it.notes ? `<div style="font-size: 11px; font-style: italic; font-weight: bold; color: #b91c1c;">>> NOTE: ${it.notes}</div>` : ''}
      </td>
      <td style="padding: 6px 0; text-align: right; font-size: 16px; font-weight: 800; vertical-align: top;">
        x ${it.quantity}
      </td>
    </tr>
  `).join('');

  return `
    <div style="width: 280px; font-family: 'Courier New', monospace; font-size: 12px; color: #000; margin: 0 auto; padding: 10px;">
      <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 6px;">
        <h1 style="margin: 0; font-size: 20px; font-weight: 900;">K.O.T - #${kot.kotNumber}</h1>
        <div style="font-weight: bold; font-size: 13px; text-transform: uppercase;">${kot.kitchenStation}</div>
        <div style="font-size: 11px;">${outletName}</div>
      </div>

      <div style="border-bottom: 1px dashed #000; padding-bottom: 6px; margin-bottom: 8px; font-size: 12px;">
        <div style="font-size: 16px; font-weight: 900;">
          ${kot.tableNumber ? `TABLE: ${kot.tableNumber}` : `TYPE: ${kot.orderType}`}
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 11px; margin-top: 2px;">
          <span>Waiter: ${kot.waiterName || 'Staff'}</span>
          <span>${new Date(kot.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
        </div>
      </div>

      <table style="width: 100%; border-collapse: collapse; margin-bottom: 8px;">
        <thead>
          <tr style="border-bottom: 1px solid #000;">
            <th style="text-align: left; padding-bottom: 4px;">Item Description</th>
            <th style="text-align: right; padding-bottom: 4px;">Qty</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>

      <div style="text-align: center; border-top: 2px solid #000; padding-top: 6px; font-size: 10px; font-weight: bold;">
        [END OF TICKET]
      </div>
    </div>
  `;
}

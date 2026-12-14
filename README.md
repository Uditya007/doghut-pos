# RestroFlow OS - Next-Generation Restaurant Operating System & Enterprise POS

**RestroFlow OS** is an enterprise-grade multi-tenant Restaurant Operating System engineered to compete directly with industry benchmarks such as **Petpooja, Toast POS, Restroworks (Posist), GoFrugal, and Square for Restaurants**.

Targeted primarily at Indian restaurant businesses (with comprehensive GST compliance, FSSAI standards, multi-floor table management, and UPI integration) while built on a modular architecture ready for global expansion.

---

## 🚀 Live System Architecture

The software is implemented using Next.js 16 (Turbopack), TypeScript, Tailwind CSS, an immutable Reactive State Store, a Centralized Financial Calculation Engine, and an Offline IndexedDB Synchronization Layer.

### 9 Core Modules in Persistent Left Navigation

1. **Billing / POS (`Module 1`)**
   - Interactive multi-floor dining plan (AC Hall, Rooftop Terrace, Garden Patio) with live table occupancy, running bill value, and order duration timers.
   - Order types: Dine-In, Takeaway, Delivery, Counter, QR, and Online Aggregators.
   - Menu catalog with variants (Half/Full), modifier groups (Spice level, Extra Cheese crust), and kitchen station routing.
   - Centralized Financial Calculation Engine: CGST (2.5%), SGST (2.5%), IGST, Item-level and Bill-level discounts (percentage/flat), Service Charge (5%), Packaging Fees, Delivery Fees, and Indian Round-Off logic.
   - Table Operations: Split Bills, Merge Tables, Transfer Tables, Hold & Resume.
   - Payment settlement: Cash (with change tendered calculation), UPI with QR display, Credit/Debit card, Split payment, and Customer Ledger Credit.
   - Thermal Receipt & Kitchen Order Ticket (KOT) printing in 80mm and 58mm formats.

2. **Inventory Management (`Module 2`)**
   - Raw material management, finished goods, and packaging items across units (KG, G, L, ML, PCS, BOX).
   - Real-time stock valuation, reorder threshold alerts, batch tracking, and expiry monitors.
   - **Recipe Management & Bill of Materials (BOM)**: Automatic deduction of raw ingredients upon completed order settlements.
   - Inward stock, wastage recording, and physical inventory adjustment workflows.

3. **Online Ordering & Omnichannel Hub (`Module 3`)**
   - Branded customer ordering storefront with direct online ordering (0% aggregator commission).
   - Dynamic QR table ordering generator: Table-specific tent card preview with direct ordering and UPI settlement.
   - Centralized Order Inbox syncing incoming orders from Web, QR, Swiggy, and Zomato directly into Billing and KDS.

4. **Reporting & Business Intelligence (`Module 4`)**
   - Real-time sales analytics: Net revenue, gross sales, GST tax output liability (GSTR-1 ready), and absorbed discounts.
   - Average Order Value (AOV), payment method distribution (UPI vs Cash vs Card), and channel share metrics.
   - Top 5 revenue-generating dishes and full transaction ledger exportable to CSV.

5. **Menu Master (`Module 5`)**
   - Centralized catalog management for categories, subcategories, dishes, and kitchen routing.
   - Immediate 86 / Out-of-Stock toggle that synchronizes instantly across POS, QR standees, and online storefronts.
   - Product customization editor for portions, dietary tags (Veg, Non-Veg, Egg), and tax slabs (0%, 5%, 18%).

6. **CRM & Guest Loyalty (`Module 6`)**
   - Unified guest profiles linked by phone number with visit count, lifetime value (LTV), and dining preferences.
   - Automated tier progression: Bronze, Silver, Gold, and Platinum.
   - Loyalty points accumulation (5% cashback points per settled bill) and instant POS discount redemption.

7. **Purchase & Procurement Manager (`Module 7`)**
   - Vendor directory with GSTINs, payment terms, and outstanding balances.
   - Purchase Order (PO) creation and approval lifecycle.
   - **Goods Received Note (GRN) Processing**: Automatically updates raw material stock upon receiving goods.

8. **Offline POS & Resiliency Engine (`Module 8`)**
   - Zero billing interruption during broadband outages.
   - Local transaction queue stored securely in browser sandbox.
   - Auto-detection of network connectivity with two-way ACK cloud synchronization and zero duplicate order guarantees.
   - Interactive network cut simulation and queue inspector.

9. **Marketing Automation & WhatsApp Engine (`Module 9`)**
   - Visual campaign workflow builder targeting customer segments (VIP, Inactive > 30 Days, Birthday Month).
   - WhatsApp Business API and SMS promo broadcasts with automated discount coupon generation.
   - POS coupon redemption verification with verified campaign ROI and attribution metrics.

---

### Additional Integrated Modules

- **Kitchen Display System (KDS)**: Live kitchen ticket board with station splitting (Main Kitchen, Beverage, Dessert), item-level prep strike-off, and visual timers with delayed order alerts (>15m).
- **Captain / Waiter Mobile App**: Mobile handheld touch view for waitstaff to punch orders, assign tables, and fire KOTs directly from table-side.
- **Cashier Shift Drawer Manager**: Cash float handover, shift opening/closing, and drawer reconciliation (cash counted vs expected).
- **SaaS Platform Administration**: Multi-outlet context switching, tenant license limits, seat quotas, and immutable audit logging.

---

## 🛠️ Verification & Test Suite

The system includes automated unit and integration tests:

```bash
# Run tests
npm test

# Build production assets
npm run build

# Start production server
npm start
```

### Passing Scenarios
- **Scenario 1**: Dine-in bill calculation with 5% GST and 5% service charge.
- **Scenario 2**: Takeaway order with packaging fee, 10% bill discount, and nearest-rupee round-off.
- **Scenario 3**: Product modifiers and portion pricing additions.
- **Workflow A & D**: Sales settlement auto-deducts recipe inventory and updates CRM loyalty points.
- **Workflow F**: Offline queue accumulation and automatic synchronization upon reconnection.
- **Workflow D**: Goods Received Note (GRN) inventory replenishment.

'use client';

import React, { useState } from 'react';
import { 
  Boxes, 
  AlertTriangle, 
  TrendingDown, 
  Plus, 
  FileSpreadsheet, 
  RefreshCw, 
  Search, 
  Filter, 
  CheckCircle2, 
  History,
  Scale,
  Sparkles,
  BookOpen
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';
import { InventoryItem, Recipe, UnitOfMeasure } from '@/types';

export const InventoryModule: React.FC = () => {
  const { inventory, recipes, products } = useRestroStore();
  const [activeTab, setActiveTab] = useState<'STOCK' | 'RECIPES' | 'AUDIT'>('STOCK');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Stock Adjustment Modal
  const [selectedItemForAdjust, setSelectedItemForAdjust] = useState<InventoryItem | null>(null);
  const [adjustQty, setAdjustQty] = useState<string>('');
  const [adjustType, setAdjustType] = useState<'INWARD' | 'WASTAGE' | 'ADJUSTMENT'>('INWARD');
  const [adjustReason, setAdjustReason] = useState<string>('');

  // Recipe viewer
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(recipes[0] || null);

  const filteredItems = inventory.filter((item) => {
    const matchSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) || item.code.toLowerCase().includes(searchQuery.toLowerCase());
    const matchCat = categoryFilter === 'ALL' || item.category === categoryFilter;
    return matchSearch && matchCat;
  });

  const lowStockItems = inventory.filter((item) => item.currentStock <= item.minAlertLevel);
  const totalStockValuation = inventory.reduce((acc, it) => acc + (it.currentStock * it.costPricePerUnit), 0);

  const handleAdjustSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemForAdjust) return;

    const qty = parseFloat(adjustQty) || 0;
    const effectiveQty = adjustType === 'WASTAGE' ? -Math.abs(qty) : qty;
    restroStore.adjustStock(selectedItemForAdjust.id, effectiveQty, adjustType, adjustReason || 'Manual Inventory Adjustment');
    setSelectedItemForAdjust(null);
    setAdjustQty('');
    setAdjustReason('');
  };

  return (
    <div className="flex-1 flex flex-col bg-[#f4f5f9] text-[#191f2d] overflow-hidden select-none">
      {/* Top Banner / Metrics */}
      <div className="p-6 border-b border-[#eef1f6] bg-white space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <Boxes className="w-6 h-6 text-[#ea580c]" />
              <h2 className="text-xl font-extrabold text-[#191f2d]">Inventory & Recipe Costing Master</h2>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                Auto-Deduction Engine Active
              </span>
            </div>
            <p className="text-xs text-[#8e9bb0] mt-1">
              Live consumption tracking, Bill of Materials (BOM) yield analysis & batch alerts
            </p>
          </div>

          {/* Navigation Tabs */}
          <div className="flex bg-[#f4f5f9] p-1 rounded-xl border border-[#eef1f6] text-xs">
            <button
              onClick={() => setActiveTab('STOCK')}
              className={`px-4 py-2 rounded-lg font-bold transition-colors cursor-pointer ${
                activeTab === 'STOCK' ? 'bg-[#fff4ed] text-[#ea580c] border border-[#fed7aa] shadow-sm' : 'text-[#64748b] hover:text-[#191f2d]'
              }`}
            >
              Stock Master ({inventory.length})
            </button>
            <button
              onClick={() => setActiveTab('RECIPES')}
              className={`px-4 py-2 rounded-lg font-bold transition-colors cursor-pointer ${
                activeTab === 'RECIPES' ? 'bg-[#fff4ed] text-[#ea580c] border border-[#fed7aa] shadow-sm' : 'text-[#64748b] hover:text-[#191f2d]'
              }`}
            >
              Recipe Yield & Food Cost ({recipes.length})
            </button>
          </div>
        </div>

        {/* Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-[#f8fafc] border border-[#eef1f6] flex items-center justify-between">
            <div>
              <div className="text-xs text-[#8e9bb0] font-medium">Total Inventory Valuation</div>
              <div className="text-2xl font-black text-[#191f2d] mt-0.5">
                ₹{totalStockValuation.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </div>
              <div className="text-[11px] text-[#8e9bb0] mt-0.5">{inventory.length} tracked SKUs</div>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200">
              <Scale className="w-6 h-6" />
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-[#f8fafc] border border-[#eef1f6] flex items-center justify-between">
            <div>
              <div className="text-xs text-[#8e9bb0] font-medium">Critical Stock Reorder Alerts</div>
              <div className="text-2xl font-black text-[#ea580c] mt-0.5">
                {lowStockItems.length} Items Below Min
              </div>
              <div className="text-[11px] text-[#ea580c] mt-0.5 font-medium">Requires immediate PO requisition</div>
            </div>
            <div className="p-3 rounded-2xl bg-[#fff4ed] text-[#ea580c] border border-[#fed7aa]">
              <AlertTriangle className="w-6 h-6" />
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-[#f8fafc] border border-[#eef1f6] flex items-center justify-between">
            <div>
              <div className="text-xs text-[#8e9bb0] font-medium">Avg Recipe Food Cost %</div>
              <div className="text-2xl font-black text-[#ea580c] mt-0.5">
                28.4%
              </div>
              <div className="text-[11px] text-emerald-600 mt-0.5 font-bold">71.6% Healthy Gross Margin</div>
            </div>
            <div className="p-3 rounded-2xl bg-[#fff4ed] text-[#ea580c] border border-[#fed7aa]">
              <Sparkles className="w-6 h-6" />
            </div>
          </div>
        </div>
      </div>

      {/* TAB CONTENT: STOCK MASTER */}
      {activeTab === 'STOCK' && (
        <div className="flex-1 flex flex-col p-6 overflow-hidden">
          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <div className="relative w-80">
                <Search className="w-4 h-4 text-[#8e9bb0] absolute left-3.5 top-3" />
                <input
                  type="text"
                  placeholder="Search raw material name, code"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white border border-[#e8ecf2] text-xs text-[#191f2d] placeholder-[#8e9bb0] outline-none shadow-sm focus:border-[#ea580c]"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-4 py-2.5 rounded-full bg-white border border-[#e8ecf2] text-xs text-[#191f2d] font-semibold outline-none shadow-sm cursor-pointer"
              >
                <option value="ALL">All Categories</option>
                <option value="RAW_MATERIAL">Raw Materials</option>
                <option value="PACKAGING">Packaging</option>
                <option value="BEVERAGE">Beverages</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="flex-1 overflow-y-auto rounded-[24px] border border-[#eef1f6] bg-white shadow-sm">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#f1f4f8] bg-[#f8fafc] text-[#64748b] font-bold text-[11px]">
                  <th className="p-4">Item Name & SKU</th>
                  <th className="p-4">Category</th>
                  <th className="p-4 text-right">Current Stock</th>
                  <th className="p-4 text-right">Reorder Threshold</th>
                  <th className="p-4 text-right">Avg Cost / Unit</th>
                  <th className="p-4 text-right">Total Asset Value</th>
                  <th className="p-4 text-center">Health Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f4f8]">
                {filteredItems.map((item) => {
                  const isLow = item.currentStock <= item.minAlertLevel;
                  const itemVal = item.currentStock * item.costPricePerUnit;

                  return (
                    <tr key={item.id} className="hover:bg-[#f8fafc] transition-colors">
                      <td className="p-4">
                        <div className="font-bold text-[#191f2d]">{item.name}</div>
                        <div className="text-[11px] font-mono text-[#8e9bb0]">{item.code}</div>
                      </td>
                      <td className="p-4 text-[#475569]">
                        <span className="px-2 py-0.5 rounded-full bg-[#f1f5f9] text-[#475569] text-[10px] font-medium border border-[#e2e8f0]">
                          {item.category}
                        </span>
                      </td>
                      <td className="p-4 text-right font-black text-sm text-[#191f2d]">
                        {item.currentStock.toFixed(2)} {item.unit}
                      </td>
                      <td className="p-4 text-right text-[#8e9bb0]">
                        {item.minAlertLevel} {item.unit}
                      </td>
                      <td className="p-4 text-right text-[#475569]">
                        ₹{item.costPricePerUnit.toFixed(2)}
                      </td>
                      <td className="p-4 text-right font-bold text-[#ea580c]">
                        ₹{itemVal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                      </td>
                      <td className="p-4 text-center">
                        {isLow ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#fff4ed] text-[#ea580c] font-bold text-[10px] border border-[#fed7aa]">
                            <AlertTriangle className="w-3 h-3" />
                            Low Stock
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium text-[10px] border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            Optimal
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-right">
                        <button
                          onClick={() => {
                            setSelectedItemForAdjust(item);
                            setAdjustQty('');
                            setAdjustType('INWARD');
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-[#f4f5f9] hover:bg-[#ea580c] hover:text-white font-bold text-xs text-[#191f2d] border border-[#e2e8f0] transition-colors cursor-pointer"
                        >
                          Adjust / Inward
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB CONTENT: RECIPES & FOOD COST */}
      {activeTab === 'RECIPES' && (
        <div className="flex-1 flex overflow-hidden p-6 gap-6">
          {/* Left recipe selector list */}
          <div className="w-80 bg-white border border-[#eef1f6] rounded-[24px] shadow-sm flex flex-col shrink-0 overflow-hidden">
            <div className="p-4 border-b border-[#f1f4f8] bg-[#fcfdfe] font-bold text-xs text-[#191f2d]">
              Menu Recipes & Yield ({recipes.length})
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {recipes.map((rec) => {
                const isSelected = selectedRecipe?.id === rec.id;
                return (
                  <button
                    key={rec.id}
                    onClick={() => setSelectedRecipe(rec)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#fff4ed] text-[#ea580c] font-bold border-[#ea580c] shadow-sm'
                        : 'bg-[#f8fafc] text-[#334155] border-[#e2e8f0] hover:bg-white'
                    }`}
                  >
                    <div className="text-xs font-bold leading-tight">{rec.productName}</div>
                    <div className="flex justify-between items-center mt-1 text-[11px]">
                      <span className="text-[#64748b]">Cost: ₹{rec.totalFoodCost.toFixed(1)}</span>
                      <span className={isSelected ? 'text-[#ea580c] font-bold' : 'text-emerald-700 font-bold'}>
                        {rec.grossProfitMarginPercent.toFixed(1)}% Margin
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right recipe details view */}
          {selectedRecipe && (
            <div className="flex-1 bg-white border border-[#eef1f6] rounded-[24px] p-6 shadow-sm flex flex-col overflow-y-auto space-y-6">
              <div className="flex items-start justify-between border-b border-[#f1f4f8] pb-4">
                <div>
                  <h3 className="text-lg font-extrabold text-[#191f2d]">{selectedRecipe.productName}</h3>
                  <div className="text-xs text-[#8e9bb0] mt-0.5">
                    Standard Kitchen Prep Time: {selectedRecipe.preparationTimeMinutes} minutes
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs text-[#8e9bb0]">Menu Selling Price</div>
                  <div className="text-xl font-black text-[#ea580c]">
                    ₹{selectedRecipe.suggestedSellingPrice}
                  </div>
                </div>
              </div>

              {/* Cost Summary Cards */}
              <div className="grid grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-[#f8fafc] border border-[#eef1f6]">
                  <div className="text-[11px] text-[#8e9bb0]">Total Raw Ingredient Cost</div>
                  <div className="text-lg font-bold text-rose-600 mt-0.5">
                    ₹{selectedRecipe.totalFoodCost.toFixed(2)}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-[#f8fafc] border border-[#eef1f6]">
                  <div className="text-[11px] text-[#8e9bb0]">Gross Profit Contribution</div>
                  <div className="text-lg font-bold text-emerald-600 mt-0.5">
                    ₹{(selectedRecipe.suggestedSellingPrice - selectedRecipe.totalFoodCost).toFixed(2)}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-[#f8fafc] border border-[#eef1f6]">
                  <div className="text-[11px] text-[#8e9bb0]">Profit Margin %</div>
                  <div className="text-lg font-bold text-[#ea580c] mt-0.5">
                    {selectedRecipe.grossProfitMarginPercent.toFixed(1)}%
                  </div>
                </div>
              </div>

              {/* Bill of Materials (BOM) Table */}
              <div>
                <h4 className="text-xs font-bold text-[#191f2d] mb-2">
                  Mapped Ingredients (Deducted Automatically on Sale Settlement)
                </h4>
                <div className="rounded-2xl border border-[#eef1f6] overflow-hidden bg-white shadow-sm">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#f1f4f8] bg-[#f8fafc] text-[#64748b] font-bold">
                        <th className="p-3.5">Raw Material</th>
                        <th className="p-3.5 text-right">Portion Quantity</th>
                        <th className="p-3.5 text-right">Prep Loss / Wastage %</th>
                        <th className="p-3.5 text-right">Cost / Unit</th>
                        <th className="p-3.5 text-right">Total Line Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f1f4f8]">
                      {selectedRecipe.ingredients.map((ing) => (
                        <tr key={ing.inventoryItemId}>
                          <td className="p-3.5 font-bold text-[#191f2d]">{ing.inventoryItemName}</td>
                          <td className="p-3.5 text-right font-mono text-[#334155]">{ing.quantityRequired} {ing.unit}</td>
                          <td className="p-3.5 text-right text-[#8e9bb0]">{ing.wastagePercent}%</td>
                          <td className="p-3.5 text-right text-[#8e9bb0]">₹{ing.costPerUnit}</td>
                          <td className="p-3.5 text-right font-bold text-[#ea580c]">₹{ing.totalIngredientCost.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {selectedItemForAdjust && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <form onSubmit={handleAdjustSubmit} className="bg-white border border-[#e8ecf2] rounded-3xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <h3 className="font-bold text-base text-[#191f2d]">
              Adjust Stock: {selectedItemForAdjust.name}
            </h3>
            <p className="text-xs text-[#8e9bb0]">
              Current Balance: <strong className="text-[#191f2d]">{selectedItemForAdjust.currentStock} {selectedItemForAdjust.unit}</strong>
            </p>

            <div>
              <label className="text-xs font-semibold text-[#191f2d] block mb-1">Movement Type</label>
              <div className="grid grid-cols-3 gap-2">
                {(['INWARD', 'WASTAGE', 'ADJUSTMENT'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setAdjustType(t)}
                    className={`py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      adjustType === t
                        ? 'bg-[#fff4ed] text-[#ea580c] border-[#ea580c] font-bold'
                        : 'bg-[#f8fafc] border-[#e2e8f0] text-[#475569]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#191f2d] block mb-1">
                Quantity ({selectedItemForAdjust.unit})
              </label>
              <input
                type="number"
                step="0.01"
                required
                placeholder="Enter quantity"
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#e8ecf2] text-[#191f2d] font-bold text-sm outline-none focus:border-[#ea580c]"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[#191f2d] block mb-1">
                Reason / Reference Note
              </label>
              <input
                type="text"
                placeholder="e.g. Received fresh shipment from vendor"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#e8ecf2] text-xs text-[#191f2d] outline-none focus:border-[#ea580c]"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedItemForAdjust(null)}
                className="flex-1 py-2.5 rounded-xl bg-[#f4f5f9] hover:bg-[#e9ecf2] text-[#475569] text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
              >
                Commit Adjustment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

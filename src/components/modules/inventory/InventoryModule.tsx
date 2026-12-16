'use client';

import React, { useState } from 'react';
import {
  Boxes,
  AlertTriangle,
  Plus,
  Search,
  CheckCircle2,
  Scale,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';
import { InventoryItem, Recipe, UnitOfMeasure } from '@/types';

export const InventoryModule: React.FC = () => {
  const { inventory, recipes } = useRestroStore();
  const [activeTab, setActiveTab] = useState<'STOCK' | 'RECIPES'>('STOCK');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Stock Adjustment Modal
  const [selectedItemForAdjust, setSelectedItemForAdjust] = useState<InventoryItem | null>(null);
  const [adjustQty, setAdjustQty] = useState<string>('');
  const [adjustType, setAdjustType] = useState<'INWARD' | 'WASTAGE' | 'ADJUSTMENT'>('INWARD');
  const [adjustReason, setAdjustReason] = useState<string>('');

  // Add Stock Item Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newCategory, setNewCategory] = useState<InventoryItem['category']>('RAW_MATERIAL');
  const [newUnit, setNewUnit] = useState<UnitOfMeasure>('KG');
  const [newStockQty, setNewStockQty] = useState<string>('0');
  const [newMinAlert, setNewMinAlert] = useState<string>('2');
  const [newCostPerUnit, setNewCostPerUnit] = useState<string>('0');

  // Recipe viewer
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(recipes[0] || null);

  const filteredItems = inventory.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.code.toLowerCase().includes(q);
    const matchCat = categoryFilter === 'ALL' || item.category === categoryFilter;
    return matchSearch && matchCat;
  });

  const lowStockItems = inventory.filter((item) => item.currentStock <= item.minAlertLevel);
  const totalStockValuation = inventory.reduce(
    (acc, it) => acc + it.currentStock * it.costPricePerUnit,
    0
  );
  const avgMargin =
    recipes.length > 0
      ? recipes.reduce((acc, r) => acc + (r.grossProfitMarginPercent || 0), 0) / recipes.length
      : 0;

  const handleAdjustSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemForAdjust) return;

    const qty = parseFloat(adjustQty) || 0;
    const effectiveQty = adjustType === 'WASTAGE' ? -Math.abs(qty) : qty;
    restroStore.adjustStock(
      selectedItemForAdjust.id,
      effectiveQty,
      adjustType,
      adjustReason || 'Manual Inventory Adjustment'
    );
    setSelectedItemForAdjust(null);
    setAdjustQty('');
    setAdjustReason('');
  };

  const handleAddStockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (!trimmedName) return;

    const cleanCode =
      newCode.trim().toUpperCase() ||
      `STK-${trimmedName
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 4)
        .toUpperCase()}-${String(inventory.length + 1).padStart(2, '0')}`;

    const openingQty = Math.max(0, parseFloat(newStockQty) || 0);
    const minAlert = Math.max(0, parseFloat(newMinAlert) || 0);
    const costPerUnit = Math.max(0, parseFloat(newCostPerUnit) || 0);

    restroStore.addInventoryItem({
      name: trimmedName,
      code: cleanCode,
      category: newCategory,
      currentStock: openingQty,
      unit: newUnit,
      minAlertLevel: minAlert,
      reorderQuantity: Math.max(minAlert * 2, 5),
      costPricePerUnit: costPerUnit,
    });

    setIsAddModalOpen(false);
    setNewName('');
    setNewCode('');
    setNewCategory('RAW_MATERIAL');
    setNewUnit('KG');
    setNewStockQty('0');
    setNewMinAlert('2');
    setNewCostPerUnit('0');
  };

  return (
    <div className="flex-1 flex flex-col bg-[#f5f0e8] text-[#5c040e] overflow-y-auto select-none pb-24 md:pb-6">
      {/* Top Banner / Metrics */}
      <div className="p-4 sm:p-6 border-b border-[#e6d9cc] bg-white space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <Boxes className="w-6 h-6 text-[#5c040e] shrink-0" />
              <h2 className="text-lg sm:text-xl font-extrabold text-[#5c040e]">
                Stock &amp; Inventory Manager
              </h2>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                Live Stock Control
              </span>
            </div>
            <p className="text-xs text-[#8f5b60] mt-1">
              Add your outlet&apos;s stock items, record inward/wastage updates, or remove items anytime
            </p>
          </div>

          {/* Navigation Tabs */}
          <div className="flex bg-[#f5f0e8] p-1 rounded-xl border border-[#e6d9cc] text-xs self-start md:self-auto">
            <button
              type="button"
              onClick={() => setActiveTab('STOCK')}
              className={`px-4 py-2 rounded-lg font-bold transition-colors cursor-pointer ${
                activeTab === 'STOCK'
                  ? 'bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc] shadow-sm'
                  : 'text-[#7b3a41] hover:text-[#5c040e]'
              }`}
            >
              Stock Master ({inventory.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('RECIPES')}
              className={`px-4 py-2 rounded-lg font-bold transition-colors cursor-pointer ${
                activeTab === 'RECIPES'
                  ? 'bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc] shadow-sm'
                  : 'text-[#7b3a41] hover:text-[#5c040e]'
              }`}
            >
              Recipes ({recipes.length})
            </button>
          </div>
        </div>

        {/* Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="p-4 sm:p-5 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc] flex items-center justify-between">
            <div>
              <div className="text-xs text-[#8f5b60] font-medium">Total Stock Valuation</div>
              <div className="text-2xl font-black text-[#5c040e] mt-0.5 tabular-nums">
                ₹{totalStockValuation.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </div>
              <div className="text-[11px] text-[#8f5b60] mt-0.5">
                {inventory.length} {inventory.length === 1 ? 'item' : 'items'} in stock
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200">
              <Scale className="w-6 h-6" />
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc] flex items-center justify-between">
            <div>
              <div className="text-xs text-[#8f5b60] font-medium">Low Stock Alerts</div>
              <div className="text-2xl font-black text-[#5c040e] mt-0.5 tabular-nums">
                {lowStockItems.length} Below Min
              </div>
              <div className="text-[11px] text-[#5c040e] mt-0.5 font-medium">
                {lowStockItems.length > 0 ? 'Needs restock soon' : 'All added stock optimal'}
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc]">
              <AlertTriangle className="w-6 h-6" />
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-[#f5f0e8] border border-[#e6d9cc] flex items-center justify-between">
            <div>
              <div className="text-xs text-[#8f5b60] font-medium">Avg Recipe Margin</div>
              <div className="text-2xl font-black text-[#5c040e] mt-0.5 tabular-nums">
                {recipes.length > 0 ? `${avgMargin.toFixed(1)}%` : '—'}
              </div>
              <div className="text-[11px] text-[#8f5b60] mt-0.5 font-medium">
                {recipes.length > 0 ? `${recipes.length} mapped recipes` : 'No recipes configured'}
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc]">
              <Sparkles className="w-6 h-6" />
            </div>
          </div>
        </div>
      </div>

      {/* TAB CONTENT: STOCK MASTER */}
      {activeTab === 'STOCK' && (
        <div className="flex-1 flex flex-col p-3 sm:p-6">
          {/* Action & Filter Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-[#8f5b60] absolute left-3.5 top-3" />
                <input
                  type="text"
                  placeholder="Search item name or code"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white border border-[#e6d9cc] text-xs text-[#5c040e] placeholder-[#8f5b60] outline-none shadow-xs focus:border-[#5c040e]"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-4 py-2.5 rounded-full bg-white border border-[#e6d9cc] text-xs text-[#5c040e] font-semibold outline-none shadow-xs cursor-pointer"
              >
                <option value="ALL">All Categories</option>
                <option value="RAW_MATERIAL">Raw Materials</option>
                <option value="BEVERAGE">Beverages</option>
                <option value="PACKAGING">Packaging</option>
                <option value="SEMI_FINISHED">Semi-Finished</option>
                <option value="CONSUMABLE">Consumable</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              {inventory.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`Remove all ${inventory.length} items from Stock?`)) {
                      restroStore.clearAllInventory();
                    }
                  }}
                  className="px-3.5 py-2.5 rounded-full bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear All</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="px-4 py-2.5 rounded-full bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Add Stock Item</span>
              </button>
            </div>
          </div>

          {/* Empty State vs Table */}
          {inventory.length === 0 ? (
            <div className="rounded-[24px] border border-[#e6d9cc] bg-white p-10 sm:p-14 text-center space-y-3 shadow-xs">
              <Boxes className="w-12 h-12 text-[#8f5b60] mx-auto" />
              <h3 className="text-base font-extrabold text-[#5c040e]">No Stock Items Added Yet</h3>
              <p className="text-xs text-[#7b3a41] max-w-md mx-auto">
                Your stock list is clean. Click <strong>Add Stock Item</strong> to enter your own items (milk, tea leaves, rabdi, buns, coffee, packaging) — you can adjust quantities or remove items anytime.
              </p>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] text-xs font-extrabold shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Your First Stock Item</span>
              </button>
            </div>
          ) : (
            <div className="overflow-auto rounded-[24px] border border-[#e6d9cc] bg-white shadow-sm">
              <table className="w-full min-w-[760px] text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#efe6da] bg-[#f5f0e8] text-[#7b3a41] font-bold text-[11px]">
                    <th className="p-4">Item Name &amp; SKU</th>
                    <th className="p-4">Category</th>
                    <th className="p-4 text-right">Current Stock</th>
                    <th className="p-4 text-right">Min Alert</th>
                    <th className="p-4 text-right">Cost / Unit</th>
                    <th className="p-4 text-right">Asset Value</th>
                    <th className="p-4 text-center">Status</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efe6da]">
                  {filteredItems.map((item) => {
                    const isLow = item.currentStock <= item.minAlertLevel;
                    const itemVal = item.currentStock * item.costPricePerUnit;

                    return (
                      <tr key={item.id} className="hover:bg-[#f5f0e8]/70 transition-colors">
                        <td className="p-4">
                          <div className="font-bold text-[#5c040e]">{item.name}</div>
                          <div className="text-[11px] font-mono text-[#8f5b60]">{item.code}</div>
                        </td>
                        <td className="p-4 text-[#7b3a41]">
                          <span className="px-2 py-0.5 rounded-full bg-[#efe6da] text-[#7b3a41] text-[10px] font-medium border border-[#e6d9cc]">
                            {item.category}
                          </span>
                        </td>
                        <td className="p-4 text-right font-black text-sm text-[#5c040e] tabular-nums">
                          {item.currentStock.toFixed(2)} {item.unit}
                        </td>
                        <td className="p-4 text-right text-[#8f5b60] tabular-nums">
                          {item.minAlertLevel} {item.unit}
                        </td>
                        <td className="p-4 text-right text-[#7b3a41] tabular-nums">
                          ₹{item.costPricePerUnit.toFixed(2)}
                        </td>
                        <td className="p-4 text-right font-bold text-[#5c040e] tabular-nums">
                          ₹{itemVal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                        </td>
                        <td className="p-4 text-center">
                          {isLow ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#f6e8ea] text-[#5c040e] font-bold text-[10px] border border-[#dcb7bc]">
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
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedItemForAdjust(item);
                                setAdjustQty('');
                                setAdjustType('INWARD');
                              }}
                              className="px-3 py-1.5 rounded-xl bg-[#f5f0e8] hover:bg-[#5c040e] hover:text-white font-bold text-xs text-[#5c040e] border border-[#e6d9cc] transition-colors cursor-pointer"
                            >
                              Adjust Qty
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`Remove "${item.name}" from stock?`)) {
                                  restroStore.removeInventoryItem(item.id);
                                }
                              }}
                              title="Remove item from stock"
                              className="p-1.5 rounded-xl bg-white hover:bg-rose-50 text-[#8f5b60] hover:text-rose-600 border border-[#e6d9cc] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: RECIPES & FOOD COST */}
      {activeTab === 'RECIPES' && (
        <div className="flex-1 flex flex-col lg:flex-row p-3 sm:p-6 gap-4 sm:gap-6">
          {recipes.length === 0 ? (
            <div className="w-full rounded-[24px] border border-[#e6d9cc] bg-white p-10 text-center space-y-2 shadow-xs">
              <Sparkles className="w-10 h-10 text-[#8f5b60] mx-auto" />
              <div className="text-base font-extrabold text-[#5c040e]">No Recipes Mapped Yet</div>
              <p className="text-xs text-[#7b3a41]">
                Demo recipes were cleared along with initial mock stock items.
              </p>
            </div>
          ) : (
            <>
              <div className="w-full lg:w-80 bg-white border border-[#e6d9cc] rounded-[24px] shadow-sm flex flex-col shrink-0 overflow-hidden max-h-60 lg:max-h-none">
                <div className="p-4 border-b border-[#efe6da] bg-[#fcfdfe] font-bold text-xs text-[#5c040e]">
                  Menu Recipes &amp; Yield ({recipes.length})
                </div>
                <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                  {recipes.map((rec) => {
                    const isSelected = selectedRecipe?.id === rec.id;
                    return (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => setSelectedRecipe(rec)}
                        className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#f6e8ea] text-[#5c040e] font-bold border-[#5c040e] shadow-sm'
                            : 'bg-[#f5f0e8] text-[#5c040e] border-[#e6d9cc] hover:bg-white'
                        }`}
                      >
                        <div className="text-xs font-bold leading-tight">{rec.productName}</div>
                        <div className="flex justify-between items-center mt-1 text-[11px]">
                          <span className="text-[#7b3a41]">Cost: ₹{rec.totalFoodCost.toFixed(1)}</span>
                          <span className={isSelected ? 'text-[#5c040e] font-bold' : 'text-emerald-700 font-bold'}>
                            {rec.grossProfitMarginPercent.toFixed(1)}% Margin
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedRecipe && (
                <div className="flex-1 bg-white border border-[#e6d9cc] rounded-[24px] p-6 shadow-sm flex flex-col space-y-6">
                  <div className="flex items-start justify-between border-b border-[#efe6da] pb-4">
                    <div>
                      <h3 className="text-lg font-extrabold text-[#5c040e]">{selectedRecipe.productName}</h3>
                      <div className="text-xs text-[#8f5b60] mt-0.5">
                        Standard Kitchen Prep Time: {selectedRecipe.preparationTimeMinutes} minutes
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-[#8f5b60]">Menu Selling Price</div>
                      <div className="text-xl font-black text-[#5c040e]">₹{selectedRecipe.suggestedSellingPrice}</div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Add Stock Item Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4 overflow-y-auto">
          <form
            onSubmit={handleAddStockSubmit}
            className="bg-white border border-[#e6d9cc] rounded-3xl w-full max-w-md p-6 space-y-4 shadow-xl my-auto"
          >
            <div>
              <h3 className="font-extrabold text-base text-[#5c040e]">Add New Stock Item</h3>
              <p className="text-xs text-[#8f5b60]">Enter item details to track live inventory.</p>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#5c040e] block mb-1">Item Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Fresh Whole Milk, Chai Patti, Rabdi"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f0e8] border border-[#e6d9cc] text-xs font-semibold text-[#5c040e] outline-none focus:border-[#5c040e]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[#5c040e] block mb-1">SKU / Code</label>
                <input
                  type="text"
                  placeholder="Auto if empty"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f0e8] border border-[#e6d9cc] text-xs font-mono text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#5c040e] block mb-1">Category</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as InventoryItem['category'])}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#f5f0e8] border border-[#e6d9cc] text-xs font-semibold text-[#5c040e] outline-none focus:border-[#5c040e]"
                >
                  <option value="RAW_MATERIAL">Raw Material</option>
                  <option value="BEVERAGE">Beverage</option>
                  <option value="PACKAGING">Packaging</option>
                  <option value="SEMI_FINISHED">Semi-Finished</option>
                  <option value="CONSUMABLE">Consumable</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-xs font-semibold text-[#5c040e] block mb-1">Unit</label>
                <select
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value as UnitOfMeasure)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#f5f0e8] border border-[#e6d9cc] text-xs font-semibold text-[#5c040e] outline-none focus:border-[#5c040e]"
                >
                  <option value="KG">KG</option>
                  <option value="G">G</option>
                  <option value="L">L</option>
                  <option value="ML">ML</option>
                  <option value="PCS">PCS</option>
                  <option value="BOX">BOX</option>
                  <option value="PKT">PKT</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#5c040e] block mb-1">Qty</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={newStockQty}
                  onChange={(e) => setNewStockQty(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#f5f0e8] border border-[#e6d9cc] text-xs font-bold text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#5c040e] block mb-1">Min Alert</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={newMinAlert}
                  onChange={(e) => setNewMinAlert(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#f5f0e8] border border-[#e6d9cc] text-xs font-bold text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#5c040e] block mb-1">
                Cost Price per {newUnit} (₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={newCostPerUnit}
                onChange={(e) => setNewCostPerUnit(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f0e8] border border-[#e6d9cc] text-xs font-bold text-[#5c040e] outline-none focus:border-[#5c040e]"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-[#f5f0e8] hover:bg-[#efe6da] text-[#7b3a41] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-[#f5f0e8] text-xs font-extrabold shadow-sm cursor-pointer"
              >
                Add to Stock
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {selectedItemForAdjust && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <form
            onSubmit={handleAdjustSubmit}
            className="bg-white border border-[#e6d9cc] rounded-3xl w-full max-w-md p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-bold text-base text-[#5c040e]">
              Adjust Stock: {selectedItemForAdjust.name}
            </h3>
            <p className="text-xs text-[#8f5b60]">
              Current Balance:{' '}
              <strong className="text-[#5c040e]">
                {selectedItemForAdjust.currentStock} {selectedItemForAdjust.unit}
              </strong>
            </p>

            <div>
              <label className="text-xs font-semibold text-[#5c040e] block mb-1">Movement Type</label>
              <div className="grid grid-cols-3 gap-2">
                {(['INWARD', 'WASTAGE', 'ADJUSTMENT'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setAdjustType(t)}
                    className={`py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      adjustType === t
                        ? 'bg-[#f6e8ea] text-[#5c040e] border-[#5c040e] font-bold'
                        : 'bg-[#f5f0e8] border-[#e6d9cc] text-[#7b3a41]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#5c040e] block mb-1">
                Quantity ({selectedItemForAdjust.unit})
              </label>
              <input
                type="number"
                step="0.01"
                required
                placeholder="Enter quantity"
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#e6d9cc] text-[#5c040e] font-bold text-sm outline-none focus:border-[#5c040e]"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[#5c040e] block mb-1">
                Reason / Reference Note
              </label>
              <input
                type="text"
                placeholder="e.g. Received fresh batch"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#e6d9cc] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedItemForAdjust(null)}
                className="flex-1 py-2.5 rounded-xl bg-[#f5f0e8] hover:bg-[#efe6da] text-[#7b3a41] text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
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

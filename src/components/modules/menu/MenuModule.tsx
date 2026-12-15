'use client';

import React, { useState } from 'react';
import { 
  UtensilsCrossed, 
  Plus, 
  Edit2, 
  Trash2, 
  Search, 
  ToggleLeft, 
  ToggleRight, 
  Tag, 
  Sparkles,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';
import { Product, DietaryType } from '@/types';

export const MenuModule: React.FC = () => {
  const { products, categories } = useRestroStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  
  // Product editor modal
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);

  const filteredProducts = products.filter((p) => {
    const matchCat = selectedCategory === 'ALL' || p.categoryId === selectedCategory;
    const matchSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase()) || p.shortCode.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchSearch;
  });

  const handleOpenNewProduct = () => {
    setEditingProduct({
      id: `prod-${Date.now()}`,
      categoryId: categories[0]?.id || 'cat-01',
      name: '',
      shortCode: '',
      description: '',
      dietary: 'VEG',
      basePrice: 200,
      gstRate: 5,
      isAvailable: true,
      kitchenStation: 'MAIN_KITCHEN',
      variants: [],
      modifierGroups: [],
      taxInclusive: false,
    });
    setIsEditorOpen(true);
  };

  const handleEditProduct = (prod: Product) => {
    setEditingProduct({ ...prod });
    setIsEditorOpen(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || !editingProduct.name) return;

    restroStore.saveProduct(editingProduct as Product);
    setIsEditorOpen(false);
    setEditingProduct(null);
  };

  return (
    <div className="flex-1 flex flex-col bg-[#f5f0e8] text-[#5c040e] overflow-hidden select-none">
      {/* Top Header */}
      <div className="p-6 border-b border-[#e6d9cc] bg-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <UtensilsCrossed className="w-6 h-6 text-[#5c040e]" />
            <h2 className="text-xl font-extrabold text-[#5c040e]">Centralized Menu Master & Catalog</h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
              Omnichannel Synchronized
            </span>
          </div>
          <p className="text-xs text-[#8f5b60] mt-1">
            Realtime 80mm POS, QR standee & aggregator menu pricing and 86/out-of-stock toggles
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleOpenNewProduct}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Menu Product</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="p-3 sm:p-4 border-b border-[#efe6da] bg-white flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-[#8f5b60] absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Search dishes or shortcodes"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white border border-[#e6d9cc] text-xs text-[#5c040e] placeholder-[#8f5b60] outline-none shadow-sm focus:border-[#5c040e]"
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              onClick={() => setSelectedCategory('ALL')}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                selectedCategory === 'ALL' 
                  ? 'bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc] shadow-sm font-bold' 
                  : 'bg-[#f5f0e8] text-[#7b3a41] hover:bg-[#e9ecf2]'
              }`}
            >
              All Categories
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedCategory(c.id)}
                className={`px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  selectedCategory === c.id 
                    ? 'bg-[#f6e8ea] text-[#5c040e] border border-[#dcb7bc] shadow-sm font-bold' 
                    : 'bg-[#f5f0e8] text-[#7b3a41] hover:bg-[#e9ecf2]'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Catalog Table */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-6">
        <div className="rounded-[24px] border border-[#e6d9cc] bg-white overflow-x-auto shadow-sm">
          <table className="w-full min-w-[700px] text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#efe6da] bg-[#f5f0e8] text-[#7b3a41] font-bold text-[11px]">
                <th className="p-4">Product Details</th>
                <th className="p-4">Dietary</th>
                <th className="p-4">Category</th>
                <th className="p-4">Kitchen Station</th>
                <th className="p-4 text-right">Base Price</th>
                <th className="p-4 text-right">GST Rate</th>
                <th className="p-4 text-center">Live Availability</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efe6da]">
              {filteredProducts.map((p) => {
                const categoryName = categories.find((c) => c.id === p.categoryId)?.name || 'General';
                return (
                  <tr key={p.id} className="hover:bg-[#f5f0e8] transition-colors">
                    <td className="p-4">
                      <div className="font-bold text-[#5c040e] text-sm">{p.name}</div>
                      <div className="text-[11px] text-[#8f5b60] line-clamp-1">{p.description}</div>
                      <div className="text-[10px] text-[#5c040e] font-bold mt-0.5">Code: {p.shortCode || 'N/A'}</div>
                    </td>
                    <td className="p-4">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        p.dietary === 'VEG' 
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}>
                        {p.dietary}
                      </span>
                    </td>
                    <td className="p-4 text-[#7b3a41] font-medium">{categoryName}</td>
                    <td className="p-4 font-mono text-[#8f5b60] text-[11px]">{p.kitchenStation}</td>
                    <td className="p-4 text-right font-black text-[#5c040e] text-sm">₹{p.basePrice}</td>
                    <td className="p-4 text-right text-[#7b3a41]">{p.gstRate}%</td>
                    <td className="p-4 text-center">
                      <button
                        onClick={() => restroStore.toggleProductAvailability(p.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                          p.isAvailable
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${p.isAvailable ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                        {p.isAvailable ? 'Available (In Stock)' : '86 / Out of Stock'}
                      </button>
                    </td>
                    <td className="p-4 text-right">
                      <button
                        onClick={() => handleEditProduct(p)}
                        className="p-2 rounded-xl bg-[#f5f0e8] hover:bg-[#e9ecf2] text-[#7b3a41] hover:text-[#5c040e] transition-colors cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Product Edit / Add Modal */}
      {isEditorOpen && editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <form onSubmit={handleSaveProduct} className="bg-white border border-[#e6d9cc] rounded-3xl w-full max-w-lg p-6 space-y-4 shadow-xl">
            <h3 className="font-extrabold text-base text-[#5c040e]">
              {editingProduct.id?.startsWith('prod-') ? 'Edit Menu Product' : 'Add New Product'}
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[#5c040e] block mb-1">Item Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Paneer Lababdar"
                  value={editingProduct.name || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#e6d9cc] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#5c040e] block mb-1">Short Code</label>
                <input
                  type="text"
                  placeholder="e.g. PLB"
                  value={editingProduct.shortCode || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, shortCode: e.target.value.toUpperCase() })}
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#e6d9cc] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-[#5c040e] block mb-1">Base Price (₹)</label>
                <input
                  type="number"
                  required
                  min="0"
                  value={editingProduct.basePrice || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, basePrice: parseFloat(e.target.value) || 0 })}
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#e6d9cc] text-xs text-[#5c040e] outline-none focus:border-[#5c040e] font-bold"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#5c040e] block mb-1">GST Tax Slab</label>
                <select
                  value={editingProduct.gstRate || 5}
                  onChange={(e) => setEditingProduct({ ...editingProduct, gstRate: parseFloat(e.target.value) })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#e6d9cc] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                >
                  <option value={5}>5% (Standard Restaurant)</option>
                  <option value={18}>18% (AC/Bar/Alcoholic)</option>
                  <option value={0}>0% (Tax Exempt)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#5c040e] block mb-1">Dietary Tag</label>
                <select
                  value={editingProduct.dietary || 'VEG'}
                  onChange={(e) => setEditingProduct({ ...editingProduct, dietary: e.target.value as DietaryType })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#e6d9cc] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                >
                  <option value="VEG">Vegetarian</option>
                  <option value="NON_VEG">Non-Vegetarian</option>
                  <option value="EGG">Contains Egg</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#5c040e] block mb-1">Category</label>
              <select
                value={editingProduct.categoryId || categories[0]?.id}
                onChange={(e) => setEditingProduct({ ...editingProduct, categoryId: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#e6d9cc] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#5c040e] block mb-1">Kitchen Station Route</label>
              <select
                value={editingProduct.kitchenStation || 'MAIN_KITCHEN'}
                onChange={(e) => setEditingProduct({ ...editingProduct, kitchenStation: e.target.value as any })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#e6d9cc] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
              >
                <option value="MAIN_KITCHEN">Main Kitchen (Hot Line)</option>
                <option value="BEVERAGE">Beverage & Bar Counter</option>
                <option value="DESSERT">Desserts & Bakery</option>
                <option value="PACKING">Takeaway Packing Station</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#5c040e] block mb-1">Menu Description</label>
              <textarea
                rows={2}
                value={editingProduct.description || ''}
                onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#e6d9cc] text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-[#f5f0e8] hover:bg-[#e9ecf2] text-[#7b3a41] text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[#5c040e] hover:bg-[#42030a] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
              >
                Save & Publish
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

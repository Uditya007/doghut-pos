'use client';

import React, { useRef, useState } from 'react';
import { UtensilsCrossed, Plus, Edit2, Search, ImagePlus, X, Trash2 } from 'lucide-react';
import { useRestroStore } from '@/lib/db/useRestroStore';
import { restroStore } from '@/lib/db/store';
import { Product, DietaryType } from '@/types';
import { canManageMenu } from '@/lib/menu-permissions';
import { prepareMenuImage } from '@/lib/menu-image';

interface MenuModuleProps {
  productToEditId?: string | null;
  onProductEditHandled?: () => void;
  productToRemoveId?: string | null;
  onProductRemoveHandled?: () => void;
}

export const MenuModule: React.FC<MenuModuleProps> = ({
  productToEditId,
  onProductEditHandled,
  productToRemoveId,
  onProductRemoveHandled,
}) => {
  const { products, categories, currentUser } = useRestroStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [isEditorOpen, setIsEditorOpen] = useState(() => Boolean(productToEditId));
  const [editingProduct, setEditingProduct] = useState<Product | null>(
    () => products.find((product) => product.id === productToEditId) || null
  );
  const [isPreparingImage, setIsPreparingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [productToConfirmRemoval, setProductToConfirmRemoval] = useState<Product | null>(
    () => products.find((product) => product.id === productToRemoveId) || null
  );
  const imageInputRef = useRef<HTMLInputElement>(null);
  const canEditMenu = canManageMenu(currentUser.role);

  const filteredProducts = products.filter((p) => {
    const matchCat = selectedCategory === 'ALL' || p.categoryId === selectedCategory;
    const matchSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase()) || p.shortCode.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchSearch;
  });

  const handleOpenNewProduct = () => {
    if (!canEditMenu) return;
    setEditingProduct({
      id: `prod-${crypto.randomUUID()}`,
      categoryId: categories[0]?.id || '',
      name: '',
      shortCode: '',
      description: '',
      dietary: 'VEG',
      basePrice: 0,
      gstRate: 5,
      isAvailable: true,
      kitchenStation: 'MAIN_KITCHEN',
      variants: [],
      modifierGroups: [],
      taxInclusive: false,
    });
    setImageError(null);
    setIsEditorOpen(true);
  };

  const handleEditProduct = (prod: Product) => {
    if (!canEditMenu) return;
    setEditingProduct({ ...prod });
    setImageError(null);
    setIsEditorOpen(true);
  };

  const handleRemoveProduct = (product: Product) => {
    if (!canEditMenu) return;
    setProductToConfirmRemoval(product);
  };

  const confirmRemoveProduct = () => {
    if (!canEditMenu || !productToConfirmRemoval) return;
    restroStore.removeProduct(productToConfirmRemoval.id);
    setProductToConfirmRemoval(null);
    onProductRemoveHandled?.();
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditMenu || !editingProduct || !editingProduct.name.trim() || !editingProduct.categoryId) return;

    restroStore.saveProduct({
      ...editingProduct,
      name: editingProduct.name.trim(),
      shortCode: editingProduct.shortCode.trim(),
      description: editingProduct.description.trim(),
    });
    setIsEditorOpen(false);
    setEditingProduct(null);
    onProductEditHandled?.();
  };

  const handleImageSelected = async (file?: File) => {
    if (!file || !editingProduct) return;
    const selectedProductId = editingProduct.id;
    setIsPreparingImage(true);
    setImageError(null);
    try {
      const imageUrl = await prepareMenuImage(file);
      setEditingProduct((current) =>
        current?.id === selectedProductId ? { ...current, imageUrl } : current
      );
    } catch (error) {
      setImageError(error instanceof Error ? error.message : 'Could not prepare this image.');
    } finally {
      setIsPreparingImage(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  if (!canEditMenu) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#f5f0e8] p-6">
        <div className="max-w-md rounded-2xl border border-[#e6d9cc] bg-white p-6 text-center shadow-sm">
          <h2 className="text-lg font-extrabold text-[#5c040e]">Owner access required</h2>
          <p className="mt-2 text-sm text-[#7b3a41]">Only a business owner can add or change menu items.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-[#f5f0e8] text-[#5c040e] overflow-hidden select-none">
      {/* Top Header */}
      <div className="p-6 border-b border-[#e6d9cc] bg-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <UtensilsCrossed className="w-6 h-6 text-[#5c040e]" />
            <h2 className="text-xl font-extrabold text-[#5c040e]">Centralized Menu Master & Catalog</h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
              Owner access
            </span>
          </div>
          <p className="text-xs text-[#8f5b60] mt-1">
            Edit menu pricing and availability here; item pictures are compressed and saved for offline use on this POS.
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
                <th className="p-4">Picture</th>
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
                      {p.imageUrl ? (
                        <img src={p.imageUrl} alt={p.name} className="h-12 w-12 rounded-xl object-cover" />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#f5f0e8] text-[#8f5b60]">
                          <UtensilsCrossed className="h-5 w-5" />
                        </div>
                      )}
                    </td>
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
                        type="button"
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
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => handleEditProduct(p)}
                          type="button"
                          aria-label={`Edit ${p.name}`}
                          className="rounded-xl bg-[#f5f0e8] p-2 text-[#7b3a41] transition-colors hover:bg-[#e9ecf2] hover:text-[#5c040e] cursor-pointer"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleRemoveProduct(p)}
                          type="button"
                          aria-label={`Remove ${p.name} from menu`}
                          className="rounded-xl bg-rose-50 p-2 text-rose-700 transition-colors hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {productToConfirmRemoval && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="remove-product-title"
            aria-describedby="remove-product-description"
            className="w-full max-w-md rounded-3xl border border-[#e6d9cc] bg-white p-6 shadow-2xl"
          >
            <h3 id="remove-product-title" className="text-lg font-extrabold text-[#5c040e]">
              Remove {productToConfirmRemoval.name}?
            </h3>
            <p id="remove-product-description" className="mt-2 text-sm text-[#7b3a41]">
              This item will no longer appear on the menu or be available for new orders. Past orders will remain unchanged.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setProductToConfirmRemoval(null);
                  onProductRemoveHandled?.();
                }}
                className="flex-1 rounded-xl bg-[#f5f0e8] px-4 py-2.5 text-sm font-semibold text-[#7b3a41] hover:bg-[#e9ecf2]"
              >
                Keep item
              </button>
              <button
                type="button"
                onClick={confirmRemoveProduct}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-800"
              >
                <Trash2 className="h-4 w-4" />
                Remove item
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Product Edit / Add Modal */}
      {isEditorOpen && editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-sm sm:p-4">
          <form onSubmit={handleSaveProduct} className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#e6d9cc] bg-white p-5 shadow-xl sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="font-extrabold text-base text-[#5c040e]">
                {products.some((product) => product.id === editingProduct.id) ? 'Edit Menu Product' : 'Add New Product'}
              </h3>
              <button type="button" onClick={() => {
                setIsEditorOpen(false);
                setEditingProduct(null);
                onProductEditHandled?.();
              }} aria-label="Close editor" className="rounded-full p-2 text-[#7b3a41] hover:bg-[#f5f0e8]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5c040e]">Item Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Paneer Lababdar"
                    value={editingProduct.name}
                    onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                    className="w-full rounded-xl border border-[#e6d9cc] bg-white px-4 py-2.5 text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5c040e]">Short Code</label>
                  <input
                    type="text"
                    placeholder="e.g. PLB"
                    value={editingProduct.shortCode}
                    onChange={(e) => setEditingProduct({ ...editingProduct, shortCode: e.target.value.toUpperCase() })}
                    className="w-full rounded-xl border border-[#e6d9cc] bg-white px-4 py-2.5 text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5c040e]">Base Price (₹)</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={editingProduct.basePrice}
                    onChange={(e) => setEditingProduct({ ...editingProduct, basePrice: Number(e.target.value) || 0 })}
                    className="w-full rounded-xl border border-[#e6d9cc] bg-white px-4 py-2.5 text-xs font-bold text-[#5c040e] outline-none focus:border-[#5c040e]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5c040e]">GST Tax Slab</label>
                  <select
                    value={editingProduct.gstRate}
                    onChange={(e) => setEditingProduct({ ...editingProduct, gstRate: Number(e.target.value) })}
                    className="w-full rounded-xl border border-[#e6d9cc] bg-white px-3.5 py-2.5 text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                  >
                    <option value={5}>5% (Standard Restaurant)</option>
                    <option value={18}>18% (AC/Bar/Alcoholic)</option>
                    <option value={0}>0% (Tax Exempt)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5c040e]">Dietary Tag</label>
                  <select
                    value={editingProduct.dietary}
                    onChange={(e) => setEditingProduct({ ...editingProduct, dietary: e.target.value as DietaryType })}
                    className="w-full rounded-xl border border-[#e6d9cc] bg-white px-3.5 py-2.5 text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                  >
                    <option value="VEG">Vegetarian</option>
                    <option value="NON_VEG">Non-Vegetarian</option>
                    <option value="EGG">Contains Egg</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5c040e]">Category</label>
                  <select
                    required
                    value={editingProduct.categoryId}
                    onChange={(e) => setEditingProduct({ ...editingProduct, categoryId: e.target.value })}
                    className="w-full rounded-xl border border-[#e6d9cc] bg-white px-3.5 py-2.5 text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                  >
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5c040e]">Subcategory</label>
                  <input
                    type="text"
                    value={editingProduct.subcategoryId || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, subcategoryId: e.target.value || undefined })}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-[#e6d9cc] bg-white px-4 py-2.5 text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5c040e]">Kitchen Station Route</label>
                <select
                  value={editingProduct.kitchenStation}
                  onChange={(e) => setEditingProduct({ ...editingProduct, kitchenStation: e.target.value as Product['kitchenStation'] })}
                  className="w-full rounded-xl border border-[#e6d9cc] bg-white px-3.5 py-2.5 text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                >
                  <option value="MAIN_KITCHEN">Main Kitchen (Hot Line)</option>
                  <option value="BEVERAGE">Beverage & Bar Counter</option>
                  <option value="BAKERY">Bakery</option>
                  <option value="DESSERT">Desserts</option>
                  <option value="PACKING">Takeaway Packing Station</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5c040e]">Menu Description</label>
                <textarea
                  rows={2}
                  value={editingProduct.description}
                  onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                  className="w-full rounded-xl border border-[#e6d9cc] bg-white px-4 py-2.5 text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5c040e]">Item Picture</label>
                <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-[#dcb7bc] bg-[#fdfbf7] p-3 sm:flex-row sm:items-center">
                  {editingProduct.imageUrl ? (
                    <img src={editingProduct.imageUrl} alt={`${editingProduct.name || 'Menu item'} preview`} className="h-24 w-24 rounded-xl object-cover" />
                  ) : (
                    <div className="flex h-24 w-24 items-center justify-center rounded-xl bg-[#f5f0e8] text-[#8f5b60]">
                      <ImagePlus className="h-7 w-7" />
                    </div>
                  )}
                  <div className="flex-1 space-y-2">
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => void handleImageSelected(e.target.files?.[0])}
                      className="block w-full text-xs text-[#7b3a41] file:mr-3 file:rounded-lg file:border-0 file:bg-[#5c040e] file:px-3 file:py-2 file:text-xs file:font-bold file:text-white"
                    />
                    <input
                      type="text"
                      value={editingProduct.imageUrl?.startsWith('data:') ? '' : editingProduct.imageUrl || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, imageUrl: e.target.value || undefined })}
                      placeholder="Or paste an image URL"
                      className="w-full rounded-xl border border-[#e6d9cc] bg-white px-3 py-2 text-xs text-[#5c040e] outline-none focus:border-[#5c040e]"
                    />
                    <p className="text-[11px] text-[#8f5b60]">JPG, PNG, or WebP, up to 8 MB. Uploaded images are compressed for offline use.</p>
                    {isPreparingImage && <p role="status" className="text-xs font-semibold text-[#5c040e]">Preparing picture…</p>}
                    {imageError && <p role="alert" className="text-xs font-semibold text-rose-700">{imageError}</p>}
                  </div>
                  {editingProduct.imageUrl && (
                    <button
                      type="button"
                      onClick={() => setEditingProduct({ ...editingProduct, imageUrl: undefined })}
                      className="rounded-xl px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Remove picture
                    </button>
                  )}
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditorOpen(false);
                    setEditingProduct(null);
                    onProductEditHandled?.();
                  }}
                  className="flex-1 rounded-xl bg-[#f5f0e8] py-2.5 text-xs font-semibold text-[#7b3a41] transition-colors hover:bg-[#e9ecf2]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPreparingImage}
                  className="flex-1 rounded-xl bg-[#5c040e] py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#42030a] disabled:opacity-50"
                >
                  Save Menu Item
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

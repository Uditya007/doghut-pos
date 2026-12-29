import type { Product } from '@/types';

export function removeMenuProduct(products: Product[], productId: string): Product[] {
  return products.filter((product) => product.id !== productId);
}

export function mergeSeedMenuProducts(
  products: Product[],
  seedProducts: Product[],
  removedProductIds: ReadonlySet<string>
): Product[] {
  const existingIds = new Set(products.map((product) => product.id));
  const additions = seedProducts.filter(
    (product) => !existingIds.has(product.id) && !removedProductIds.has(product.id)
  );
  return [...products, ...additions];
}

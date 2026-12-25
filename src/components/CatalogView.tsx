import { useMemo, useState } from "react";
import { Database, Loader2, LogIn, MessageSquare, Pencil, Plus, Search } from "lucide-react";
import type { Product } from "../types";
import { formatPrice, formatStockSummary } from "../utils/privacyGuard";
import { ImageWithFallback } from "./ImageWithFallback";

interface CatalogViewProps {
  catalog: Product[];
  isLoading: boolean;
  isSeeded: boolean;
  isAdmin: boolean;
  authReady: boolean;
  onSignIn: () => void;
  onSeedDefaults: () => void;
  onAskAboutProduct: (product: Product) => void;
  onAddProduct: () => void;
  onEditProduct: (product: Product) => void;
}

export function CatalogView({
  catalog,
  isLoading,
  isSeeded,
  isAdmin,
  authReady,
  onSignIn,
  onSeedDefaults,
  onAskAboutProduct,
  onAddProduct,
  onEditProduct,
}: CatalogViewProps) {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");

  const categories = useMemo(() => {
    const unique = Array.from(new Set(catalog.map((p) => p.category)));
    return ["All", ...unique];
  }, [catalog]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter((item) => {
      const catOk =
        selectedCategory === "All" || item.category === selectedCategory;
      if (!catOk) return false;
      if (!q) return true;
      return [item.name, item.category, item.color, item.material, item.description]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [catalog, selectedCategory, searchQuery]);

  return (
    <main className="max-w-[1380px] mx-auto px-5 sm:px-8 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[#E5E5E2] pb-6">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141416] tracking-tight">
            Product Catalogue
          </h1>
          <p className="text-[15px] text-[#5C5C63] leading-relaxed">
            Authoritative prices, available sizes, and stock counts shared across the storefront and Style Hub support agent.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {isAdmin ? (
            <>
              {!isSeeded && (
                <button
                  type="button"
                  onClick={onSeedDefaults}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#1E3A5F] hover:text-[#141416] border border-[#E5E5E2] bg-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Database className="w-4 h-4" />
                  Save defaults to database
                </button>
              )}
              <button
                type="button"
                onClick={onAddProduct}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#141416] hover:bg-[#1E3A5F] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add item
              </button>
            </>
          ) : authReady ? (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#5C5C63] hover:text-[#141416] border border-[#E5E5E2] bg-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              Staff sign-in to edit
            </button>
          ) : null}
        </div>
      </div>

      {/* Interactive Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Filter products by category"
          className="flex flex-wrap items-center gap-1 p-1 bg-[#EFEEEA] rounded-lg w-fit"
        >
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-white text-[#141416] shadow-xs"
                    : "text-[#5C5C63] hover:text-[#141416]"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#7A7A82] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="catalog-search" className="sr-only">
            Search catalog
          </label>
          <input
            id="catalog-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search items, colors, fabrics…"
            className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-[#E5E5E2] rounded-md text-[#141416] placeholder:text-[#7A7A82] focus:border-[#1E3A5F] transition-colors"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="bg-white border border-[#E5E5E2] rounded-lg py-16 px-6 flex items-center justify-center gap-2.5 text-sm text-[#5C5C63]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading product catalogue…</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#E5E5E2] rounded-lg py-16 px-6 text-center space-y-3">
          <h2 className="font-display text-xl font-semibold text-[#141416]">
            No matching products
          </h2>
          <p className="text-sm text-[#5C5C63] max-w-md mx-auto">
            Try clearing your filter{isAdmin ? " or add a new item to the catalogue." : "."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7 lg:gap-8">
          {filtered.map((product) => (
            <article
              key={product.id}
              className="group flex flex-col bg-white border border-[#E5E5E2] rounded-lg overflow-hidden transition-transform duration-200 hover:-translate-y-0.5"
            >
              <div className="aspect-[3/4] w-full bg-[#F4F4F2] overflow-hidden">
                <ImageWithFallback
                  src={product.image}
                  alt={`${product.name} in ${product.color}`}
                  fallbackTitle={product.name}
                  className={
                    product.imageCrop === "softbox-trim"
                      ? "w-full h-full object-cover object-bottom scale-[1.12] transition-transform duration-300 group-hover:scale-[1.15]"
                      : "w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  }
                />
              </div>

              <div className="p-5 flex-1 flex flex-col">
                <div className="text-xs text-[#7A7A82] flex items-center gap-1.5">
                  <span>{product.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{product.color}</span>
                </div>

                <div className="flex items-baseline justify-between gap-3 mt-1.5">
                  <h2 className="text-base font-semibold text-[#141416] leading-snug">
                    {product.name}
                  </h2>
                  <span className="text-[15px] font-mono tabular-nums font-medium text-[#141416] whitespace-nowrap shrink-0">
                    {formatPrice(product.price, product.currency)}
                  </span>
                </div>

                <p className="text-xs text-[#5C5C63] mt-1">{product.material}</p>

                <div className="mt-3 pt-3 border-t border-[#E5E5E2] text-xs space-y-1">
                  <p
                    className={`font-medium tabular-nums ${
                      product.stockStatus === "in_stock"
                        ? "text-[#1F4D3F]"
                        : product.stockStatus === "low_stock"
                          ? "text-[#8A5316]"
                          : "text-[#8B2635]"
                    }`}
                  >
                    {formatStockSummary(product.stockStatus, product.stockQuantity)}
                    {product.sizes.length > 0 ? ` · ${product.sizes.join(", ")}` : ""}
                  </p>
                  {product.stockNote && (
                    <p className="text-[#7A7A82] line-clamp-1">{product.stockNote}</p>
                  )}
                </div>

                <div className="mt-5 pt-3 border-t border-[#E5E5E2] flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onAskAboutProduct(product)}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1E3A5F] hover:text-[#141416] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4" />
                    Ask support
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onEditProduct(product)}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5C5C63] hover:text-[#141416] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

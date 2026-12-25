import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import type { Product, StockStatus } from "../types";

interface ProductModalProps {
  open: boolean;
  initialProduct: Product | null;
  onClose: () => void;
  onSave: (product: Product) => Promise<boolean>;
  onDelete?: (productId: string) => Promise<boolean>;
}

const CATEGORIES = ["T-Shirts", "Jeans", "Hoodies", "Shirts", "Outerwear", "Accessories"];

export function ProductModal({
  open,
  initialProduct,
  onClose,
  onSave,
  onDelete,
}: ProductModalProps) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("T-Shirts");
  const [priceStr, setPriceStr] = useState("");
  const [currency, setCurrency] = useState("₹");
  const [color, setColor] = useState("");
  const [material, setMaterial] = useState("");
  const [sizesStr, setSizesStr] = useState("");
  const [stockQtyStr, setStockQtyStr] = useState("");
  const [stockStatus, setStockStatus] = useState<StockStatus>("in_stock");
  const [stockNote, setStockNote] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialProduct) {
      setName(initialProduct.name);
      setCategory(initialProduct.category);
      setPriceStr(initialProduct.price === null ? "" : String(initialProduct.price));
      setCurrency(initialProduct.currency || "₹");
      setColor(initialProduct.color);
      setMaterial(initialProduct.material);
      setSizesStr(initialProduct.sizes.join(", "));
      setStockQtyStr(
        initialProduct.stockQuantity === null || initialProduct.stockQuantity === undefined
          ? ""
          : String(initialProduct.stockQuantity)
      );
      setStockStatus(initialProduct.stockStatus);
      setStockNote(initialProduct.stockNote);
      setDescription(initialProduct.description);
    } else {
      setName("");
      setCategory("T-Shirts");
      setPriceStr("");
      setCurrency("₹");
      setColor("");
      setMaterial("");
      setSizesStr("S, M, L, XL");
      setStockQtyStr("");
      setStockStatus("in_stock");
      setStockNote("");
      setDescription("");
    }
    setError("");
    setIsBusy(false);
  }, [open, initialProduct]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    if (!name.trim() || name.trim().length < 2) {
      setError("Please enter a product name (at least 2 characters).");
      return;
    }

    const trimmedPrice = priceStr.trim();
    let parsedPrice: number | null = null;
    if (trimmedPrice !== "") {
      const n = Number(trimmedPrice);
      if (Number.isNaN(n) || n < 0) {
        setError("Price must be a valid non-negative number, or leave blank if unavailable.");
        return;
      }
      parsedPrice = n;
    }

    const trimmedQty = stockQtyStr.trim();
    let parsedQty: number | null = null;
    if (trimmedQty !== "") {
      const q = Number(trimmedQty);
      if (Number.isNaN(q) || q < 0 || !Number.isInteger(q)) {
        setError("Stock count must be a non-negative whole number, or leave blank if unavailable.");
        return;
      }
      parsedQty = q;
    }

    const derivedStatus: StockStatus =
      parsedQty === 0 ? "out_of_stock" : stockStatus;

    const sizes = sizesStr
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    setError("");
    setIsBusy(true);
    try {
      const ok = await onSave({
        id: initialProduct?.id ?? `sh-${Date.now()}`,
        name: name.trim(),
        category: category.trim() || "Clothing",
        price: parsedPrice,
        currency: currency.trim() || "₹",
        color: color.trim() || "Not specified",
        material: material.trim() || "Not specified",
        sizes,
        stockQuantity: parsedQty,
        stockStatus: derivedStatus,
        stockNote:
          stockNote.trim() ||
          (parsedQty !== null ? `${parsedQty} units available` : ""),
        description: description.trim() || "No additional description supplied.",
        image: initialProduct?.image,
        imageCrop: initialProduct?.imageCrop,
      });
      if (ok) {
        onClose();
      } else {
        setError("Could not save this item to the database. Please try again.");
      }
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141416]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white h-full overflow-y-auto quiet-scroll border-l border-[#E5E5E2] flex flex-col">
        <div className="px-6 py-5 border-b border-[#E5E5E2] flex items-center justify-between gap-4 sticky top-0 bg-white z-10">
          <h2
            id="product-modal-title"
            className="font-display text-xl font-semibold text-[#141416]"
          >
            {initialProduct ? "Edit catalog item" : "Add catalog item"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 inline-flex items-center justify-center rounded-md text-[#5C5C63] hover:bg-[#F4F4F2] hover:text-[#141416] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 flex-1">
          <p className="text-sm text-[#5C5C63] leading-relaxed">
            The support agent only quotes prices, sizes, and stock status listed here. Leave price blank to test how unavailable information is handled.
          </p>

          {error && (
            <div className="px-3.5 py-2.5 text-sm text-[#8B2635] bg-[#8B2635]/8 border border-[#8B2635]/20 rounded-md">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="prod-name" className="block text-xs font-medium text-[#5C5C63] mb-1.5">
              Product name
            </label>
            <input
              id="prod-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Tailored Cashmere Scarf"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] placeholder:text-[#7A7A82] focus:border-[#1E3A5F] focus:bg-white transition-colors"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="prod-cat" className="block text-xs font-medium text-[#5C5C63] mb-1.5">
                Category
              </label>
              <select
                id="prod-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] focus:border-[#1E3A5F] focus:bg-white transition-colors"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prod-stock" className="block text-xs font-medium text-[#5C5C63] mb-1.5">
                Availability
              </label>
              <select
                id="prod-stock"
                value={stockStatus}
                onChange={(e) => setStockStatus(e.target.value as StockStatus)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] focus:border-[#1E3A5F] focus:bg-white transition-colors"
              >
                <option value="in_stock">In stock</option>
                <option value="low_stock">Low stock</option>
                <option value="out_of_stock">Out of stock</option>
                <option value="unavailable">Unavailable</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-[88px_1fr] gap-4">
            <div>
              <label htmlFor="prod-curr" className="block text-xs font-medium text-[#5C5C63] mb-1.5">
                Currency
              </label>
              <input
                id="prod-curr"
                type="text"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                maxLength={4}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] focus:border-[#1E3A5F] focus:bg-white transition-colors"
              />
            </div>
            <div>
              <label htmlFor="prod-price" className="block text-xs font-medium text-[#5C5C63] mb-1.5">
                Price (optional)
              </label>
              <input
                id="prod-price"
                type="number"
                step="0.01"
                min="0"
                value={priceStr}
                onChange={(e) => setPriceStr(e.target.value)}
                placeholder="Leave blank if unavailable"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] placeholder:text-[#7A7A82] placeholder:font-sans focus:border-[#1E3A5F] focus:bg-white transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="prod-color" className="block text-xs font-medium text-[#5C5C63] mb-1.5">
                Color
              </label>
              <input
                id="prod-color"
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="e.g. Slate Navy"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] focus:border-[#1E3A5F] focus:bg-white transition-colors"
              />
            </div>
            <div>
              <label htmlFor="prod-material" className="block text-xs font-medium text-[#5C5C63] mb-1.5">
                Material
              </label>
              <input
                id="prod-material"
                type="text"
                value={material}
                onChange={(e) => setMaterial(e.target.value)}
                placeholder="e.g. 100% Cotton"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] focus:border-[#1E3A5F] focus:bg-white transition-colors"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prod-sizes" className="block text-xs font-medium text-[#5C5C63] mb-1.5">
              Available sizes (comma separated)
            </label>
            <input
              id="prod-sizes"
              type="text"
              value={sizesStr}
              onChange={(e) => setSizesStr(e.target.value)}
              placeholder="XS, S, M, L, XL"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] focus:border-[#1E3A5F] focus:bg-white transition-colors"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="prod-qty" className="block text-xs font-medium text-[#5C5C63] mb-1.5">
                Stock quantity
              </label>
              <input
                id="prod-qty"
                type="number"
                min="0"
                step="1"
                value={stockQtyStr}
                onChange={(e) => {
                  const val = e.target.value;
                  setStockQtyStr(val);
                  if (val.trim() !== "") {
                    const n = Number(val);
                    if (!Number.isNaN(n) && n >= 0) {
                      setStockStatus(n === 0 ? "out_of_stock" : n <= 8 ? "low_stock" : "in_stock");
                    }
                  }
                }}
                placeholder="e.g. 20"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] placeholder:text-[#7A7A82] placeholder:font-sans focus:border-[#1E3A5F] focus:bg-white transition-colors"
              />
            </div>

            <div>
              <label htmlFor="prod-note" className="block text-xs font-medium text-[#5C5C63] mb-1.5">
                Stock note
              </label>
              <input
                id="prod-note"
                type="text"
                value={stockNote}
                onChange={(e) => setStockNote(e.target.value)}
                placeholder="e.g. 20 units available"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] focus:border-[#1E3A5F] focus:bg-white transition-colors"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prod-desc" className="block text-xs font-medium text-[#5C5C63] mb-1.5">
              Description
            </label>
            <textarea
              id="prod-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short fit, styling, and care notes"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F7] border border-[#E5E5E2] rounded-md text-[#141416] focus:border-[#1E3A5F] focus:bg-white transition-colors resize-none"
            />
          </div>

          <div className="pt-4 border-t border-[#E5E5E2] flex items-center justify-between gap-3">
            {initialProduct && onDelete ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  void (async () => {
                    setIsBusy(true);
                    setError("");
                    try {
                      const ok = await onDelete(initialProduct.id);
                      if (ok) {
                        onClose();
                      } else {
                        setError("Could not remove this item right now. Please try again.");
                      }
                    } finally {
                      setIsBusy(false);
                    }
                  })();
                }}
                className="px-3.5 py-2 text-sm font-medium text-[#8B2635] hover:bg-[#8B2635]/8 rounded-md transition-colors cursor-pointer disabled:opacity-60"
              >
                Remove item
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-[#5C5C63] hover:text-[#141416] rounded-md transition-colors cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-5 py-2 text-sm font-medium text-white bg-[#141416] hover:bg-[#1E3A5F] rounded-md transition-colors cursor-pointer disabled:opacity-60"
              >
                {isBusy ? "Saving…" : "Save item"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

import React, { useState, useMemo, useEffect, useRef } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useCart } from "@/contexts/CartContext";
import { useTenant } from "@/contexts/TenantContext";
import { useAuth } from "@/contexts/AuthContext";
import { salesApi } from "@/lib/api/sales";
import { productsApi } from "@/lib/api/products";
import { customersApi } from "@/lib/api/customers";
import { notificationsApi } from "@/lib/api/notifications";
import { Product, Category, Customer, PaymentMethod, Sale } from "@/lib/types";
import { formatKES } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ReceiptModal } from "@/components/business/ReceiptModal";
import {
  Search,
  ScanLine,
  Plus,
  Minus,
  Trash2,
  User,
  CheckCircle2,
  Printer,
  CreditCard,
  Banknote,
  Smartphone,
  Tag,
  AlertCircle,
  Lock,
  KeyRound,
  ShieldAlert,
  Package,
  ShoppingCart,
  ArrowRight,
  ArrowLeft,
  QrCode,
  Wifi,
  Copy,
} from "lucide-react";
import { ManagerPasscodeModal } from "@/components/business/ManagerPasscodeModal";
import { BlindCloseoutModal } from "@/components/business/BlindCloseoutModal";
import { ContinuousBarcodeScanner, ScanFeedback } from "@/components/business/ContinuousBarcodeScanner";

export default function PosPage() {
  const { currentTenant, currentBranch } = useTenant();
  const { user } = useAuth();
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);

  // Remote Phone-to-Computer Pairing State
  const [pairedSessionId, setPairedSessionId] = useState<string | null>(null);
  const [isPairModalOpen, setIsPairModalOpen] = useState(false);
  const [isCreatingPair, setIsCreatingPair] = useState(false);
  const [pairQrDataUrl, setPairQrDataUrl] = useState<string>("");
  const lastEventIdRef = useRef<number>(0);
  const {
    cart,
    selectedCustomer,
    paymentMethod,
    paymentReference,
    notes,
    isCreditSale,
    subtotal,
    discountTotal,
    taxTotal,
    totalAmount,
    addToCart,
    removeFromCart,
    updateQuantity,
    updateItemDiscount,
    setSelectedCustomer,
    setPaymentMethod,
    setPaymentReference,
    setNotes,
    setIsCreditSale,
    clearCart,
    toSaleItems,
  } = useCart();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadPosData = async () => {
    setIsLoading(true);
    try {
      const tenantId = currentTenant?.id || (typeof window !== "undefined" ? localStorage.getItem("active_tenant_id") : undefined);
      const [prodData, catData, custData] = await Promise.all([
        productsApi.getProducts(tenantId || undefined),
        productsApi.getCategories(tenantId || undefined),
        customersApi.getCustomers(tenantId || undefined),
      ]);
      setProducts(prodData);
      setCategories(catData);
      setCustomers(custData);
    } catch (err) {
      console.warn("Failed to load POS catalog data:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPosData();
  }, [currentTenant?.id]);

  const productsRef = useRef<Product[]>(products);
  productsRef.current = products;

  const handleOpenPairPhone = async () => {
    if (pairedSessionId) {
      setIsPairModalOpen(true);
      return;
    }
    setIsCreatingPair(true);
    try {
      const res = await apiClient.post<{ id: string }>("/scanner-sessions/", {});
      const url = `${window.location.origin}/scan/${res.id}`;
      const qrUrl = await QRCode.toDataURL(url, { width: 220, margin: 1 });
      lastEventIdRef.current = 0;
      setPairQrDataUrl(qrUrl);
      setPairedSessionId(res.id);
      setIsPairModalOpen(true);
    } catch (err: any) {
      toast.error(err?.message || "Failed to start phone pairing session.");
    } finally {
      setIsCreatingPair(false);
    }
  };

  const handleDisconnectPhone = async () => {
    const sid = pairedSessionId;
    setPairedSessionId(null);
    setIsPairModalOpen(false);
    setPairQrDataUrl("");
    if (sid) {
      apiClient.post(`/scanner-sessions/${sid}/close/`, {}).catch(() => {});
    }
  };

  useEffect(() => {
    if (!pairedSessionId) return;
    let active = true;
    const poll = async () => {
      if (!active) return;
      try {
        const res = await apiClient.get<{
          events: { id: number; code: string }[];
          lastId: number;
          isActive: boolean;
        }>(`/scanner-sessions/${pairedSessionId}/events/?since=${lastEventIdRef.current}`);

        if (!active) return;
        if (!res.isActive) {
          setPairedSessionId(null);
          return;
        }
        if (res.lastId > lastEventIdRef.current) {
          lastEventIdRef.current = res.lastId;
        }
        for (const ev of res.events || []) {
          const code = (ev.code || "").trim();
          const matched = productsRef.current.find(
            (p) =>
              (p.barcode && p.barcode.trim() === code) ||
              (p.sku && p.sku.trim().toUpperCase() === code.toUpperCase())
          );
          if (matched && matched.currentStock > 0) {
            addToCart(matched);
            toast.success(`Phone scanned: ${matched.name}`);
          } else if (matched) {
            toast.error(`${matched.name} is out of stock`);
          } else {
            toast.error(`Unknown barcode from phone: ${code}`);
          }
        }
      } catch {
        // Ignore transient network errors while polling
      }
    };

    const timer = setInterval(poll, 750);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [pairedSessionId]);

  const { currentRole } = useAuth();
  const isStaffRole = currentRole === "cashier" || currentRole === "salesperson";

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [mobileTab, setMobileTab] = useState<"catalog" | "cart">("catalog");
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const totalCartQuantity = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);

  // Manager Authorization State
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [pinConfig, setPinConfig] = useState<{ title: string; desc: string; onApproved: () => void } | null>(null);
  const [isBlindCloseoutOpen, setIsBlindCloseoutOpen] = useState(false);

  // Filter products by search and category safely
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesCategory =
        selectedCategory === "all" ||
        p.categoryId === selectedCategory ||
        (selectedCategory === "general" && (!p.categoryId || p.categoryName === "General"));

      const query = (searchQuery || "").trim().toLowerCase();
      if (!query) return matchesCategory;

      const nameMatch = (p.name || "").toLowerCase().includes(query);
      const skuMatch = (p.sku || "").toLowerCase().includes(query);
      const barcodeMatch = Boolean(p.barcode && p.barcode.includes(query));
      return matchesCategory && (nameMatch || skuMatch || barcodeMatch);
    });
  }, [products, searchQuery, selectedCategory]);

  const executeSale = async () => {
    setIsProcessing(true);
    try {
      const saleItems = toSaleItems();
      const currentStaffName = user?.name || "Staff Cashier";

      const sale = await salesApi.recordSale({
        tenantId: currentTenant.id,
        branchId: currentBranch.id,
        customerId: selectedCustomer?.id,
        customerName: selectedCustomer?.name,
        customerPhone: selectedCustomer?.phone,
        items: saleItems,
        subtotal,
        discountTotal,
        taxTotal,
        totalAmount,
        paymentMethod: isCreditSale ? "credit" : paymentMethod,
        paymentReference: paymentReference || (paymentMethod === "mpesa" ? `MPESA-${Math.floor(100000 + Math.random() * 900000)}` : undefined),
        isCreditSale,
        notes,
        staffId: user?.id || "stf-1",
        staffName: currentStaffName,
        cashierName: currentStaffName,
      });

      // Provide fully populated sale object for the receipt modal
      const populatedSale: Sale = {
        ...sale,
        saleNumber: sale?.saleNumber || (sale as any)?.invoiceNumber || `REC-${Date.now().toString().slice(-6)}`,
        staffName: sale?.staffName || (sale as any)?.cashierName || currentStaffName,
        date: sale?.date || (sale as any)?.createdAt || new Date().toISOString(),
        items: (sale?.items && sale.items.length > 0 ? sale.items : saleItems).map((it: any) => ({
          ...it,
          total: it.total ?? it.subtotal ?? (Number(it.quantity || 1) * Number(it.unitPrice || 0) - Number(it.discount || 0)),
        })),
        subtotal: sale?.subtotal ?? subtotal,
        discountTotal: sale?.discountTotal ?? discountTotal,
        taxTotal: sale?.taxTotal ?? taxTotal,
        totalAmount: sale?.totalAmount ?? totalAmount,
      };

      setCompletedSale(populatedSale);
      setIsReceiptOpen(true);
      clearCart();

      // Immediately reload catalog data so decremented stock is displayed right away in the POS table
      await loadPosData();
    } catch (err: any) {
      alert(err.message || "Failed to complete sale.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCompleteSale = () => {
    if (cart.length === 0) return;

    // Check 1: If credit sale, staff requires Manager PIN approval
    if (isCreditSale && isStaffRole) {
      setPinConfig({
        title: "Authorize Credit Sale",
        desc: `Issuing merchandise on Credit / Pay Later (KES ${totalAmount}) requires store manager authorization.`,
        onApproved: () => {
          notificationsApi.recordManagerOverride("Credit Sale Authorization", `Approved credit sale of KES ${totalAmount} for ${selectedCustomer?.name || 'Walk-in Customer'}`);
          executeSale();
        },
      });
      setIsPinModalOpen(true);
      return;
    }

    // Check 2: If custom discounts applied, staff requires Manager PIN approval
    if (discountTotal > 0 && isStaffRole) {
      setPinConfig({
        title: "Authorize Discount",
        desc: `Total discount of ${formatKES(discountTotal)} requires store manager approval before finalizing receipt.`,
        onApproved: () => {
          notificationsApi.recordManagerOverride("Custom Discount Authorization", `Approved cart discount of ${formatKES(discountTotal)}`);
          executeSale();
        },
      });
      setIsPinModalOpen(true);
      return;
    }

    // Otherwise proceed directly
    executeSale();
  };

  const handleRequestClearCart = () => {
    if (cart.length === 0) return;
    if (isStaffRole) {
      setPinConfig({
        title: "Authorize Void / Clear Cart",
        desc: "Voiding an active transaction and clearing items requires Manager PIN approval to prevent off-book sales.",
        onApproved: () => {
          notificationsApi.recordManagerOverride("Cart Void & Clear", `Voided cart with ${cart.length} item(s) valued at ${formatKES(totalAmount)}`);
          clearCart();
        },
      });
      setIsPinModalOpen(true);
    } else {
      clearCart();
    }
  };

  return (
    <>
      <div className="h-[calc(100vh-6.5rem)] flex flex-col gap-3">
      {/* Mobile Top View Switcher */}
      <div className="lg:hidden flex items-center bg-slate-200/80 p-1 rounded-xl shrink-0">
        <button
          type="button"
          onClick={() => setMobileTab("catalog")}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-all ${
            mobileTab === "catalog"
              ? "bg-white text-blue-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Package className="h-4 w-4" />
          <span>Products ({filteredProducts.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("cart")}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-all relative ${
            mobileTab === "cart"
              ? "bg-white text-blue-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <ShoppingCart className="h-4 w-4" />
          <span>Sale Slip</span>
          {totalCartQuantity > 0 && (
            <span className="bg-blue-600 text-white text-[10px] font-extrabold px-1.5 py-0.2 rounded-full">
              {totalCartQuantity}
            </span>
          )}
        </button>
      </div>

      <ContinuousBarcodeScanner
        isOpen={isCameraScannerOpen}
        onClose={() => setIsCameraScannerOpen(false)}
        title="POS Continuous Barcode Scanner"
        onScan={(code): ScanFeedback => {
          const matched = products.find(
            (p) =>
              (p.barcode && p.barcode.trim() === code) ||
              (p.sku && p.sku.trim().toUpperCase() === code.toUpperCase())
          );
          if (!matched) {
            return { type: "error", message: `No product found for barcode: ${code}` };
          }
          if (matched.currentStock <= 0) {
            return { type: "error", message: `${matched.name} is out of stock` };
          }
          addToCart(matched);
          return {
            type: "success",
            message: `Added ${matched.name} (${formatKES(matched.sellingPrice)})`,
          };
        }}
      />

      <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-0 overflow-hidden">
        {/* LEFT PANEL: Products Catalog and Search */}
        <div
          className={`flex-1 flex flex-col bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden min-h-0 ${
            mobileTab === "cart" ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* Search and Category Header */}
          <div className="p-4 border-b border-slate-100 space-y-3 shrink-0">
            <div className="flex items-center gap-2">
              <Input
                icon={<Search className="h-4 w-4" />}
                placeholder="Search by name, SKU, or scan barcode (e.g. 61640001001)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && searchQuery.trim()) {
                    const q = searchQuery.trim();
                    const exact = products.find(
                      (p) =>
                        (p.barcode && p.barcode.trim() === q) ||
                        (p.sku && p.sku.trim().toUpperCase() === q.toUpperCase())
                    );
                    if (exact && exact.currentStock > 0) {
                      e.preventDefault();
                      addToCart(exact);
                      setSearchQuery("");
                    }
                  }
                }}
                className="h-10 text-xs"
                autoFocus
              />
              <Button
                type="button"
                variant={isCameraScannerOpen ? "default" : "outline"}
                size="sm"
                onClick={() => setIsCameraScannerOpen((v) => !v)}
                className={`h-10 px-3 shrink-0 gap-1.5 text-xs ${
                  isCameraScannerOpen ? "bg-blue-600 hover:bg-blue-700 text-white" : "text-slate-700"
                }`}
                title="Scan barcodes continuously with this device's camera"
              >
                <ScanLine className={`h-4 w-4 ${isCameraScannerOpen ? "text-white" : "text-blue-600"}`} />
                <span className="hidden sm:inline">{isCameraScannerOpen ? "Close Camera" : "Scan Camera"}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleOpenPairPhone}
                isLoading={isCreatingPair}
                className={`h-10 px-3 shrink-0 gap-1.5 text-xs ${
                  pairedSessionId
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    : "text-slate-700"
                }`}
                title="Pair a phone to scan barcodes into this computer POS"
              >
                {pairedSessionId ? (
                  <Wifi className="h-4 w-4 text-emerald-600" />
                ) : (
                  <QrCode className="h-4 w-4 text-purple-600" />
                )}
                <span className="hidden sm:inline">{pairedSessionId ? "Phone Paired" : "Pair Phone"}</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsBlindCloseoutOpen(true)}
                className="h-10 px-3 shrink-0 gap-1.5 text-xs text-amber-800 bg-amber-50/60 border-amber-200 hover:bg-amber-100"
                title="Perform Shift Closeout"
              >
                <Banknote className="h-4 w-4 text-amber-600" />
                <span className="hidden sm:inline">Till Closeout</span>
              </Button>
            </div>

            {/* Category Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                onClick={() => setSelectedCategory("all")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                  selectedCategory === "all"
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                All Items ({products.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                    selectedCategory === cat.id
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Product Cards View (< sm) */}
          <div className="sm:hidden flex-1 overflow-y-auto divide-y divide-slate-100 min-h-0">
            {isLoading ? (
              <div className="py-16 text-center text-slate-400 text-xs">
                <div className="flex flex-col items-center justify-center gap-2">
                  <div className="h-5 w-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                  <span>Loading products for POS terminal...</span>
                </div>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-xs px-4">
                {searchQuery ? (
                  <span>No products found matching &ldquo;{searchQuery}&rdquo;</span>
                ) : (
                  <span>No products available in this category.</span>
                )}
              </div>
            ) : (
              filteredProducts.map((product) => {
                const isOutOfStock = product.currentStock <= 0;
                const isLowStock = product.currentStock <= product.minStockLevel;
                const cartItem = cart.find((item) => item.product.id === product.id);

                return (
                  <div
                    key={product.id}
                    onClick={() => !isOutOfStock && addToCart(product)}
                    className={`p-3 transition-colors ${
                      isOutOfStock
                        ? "opacity-50 bg-slate-50/70 cursor-not-allowed"
                        : "hover:bg-blue-50/40 active:bg-blue-100/40 cursor-pointer"
                    } ${cartItem ? "bg-blue-50/30" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-xs text-slate-900 leading-tight">
                          {product.name}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className="font-mono text-[10px] text-slate-400">{product.sku}</span>
                          <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium">
                            {product.categoryName || "General"}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                              isOutOfStock
                                ? "bg-red-100 text-red-700"
                                : isLowStock
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {isOutOfStock ? "Out of stock" : `${product.currentStock} left`}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="font-mono font-bold text-xs text-slate-950 block">
                          {formatKES(product.sellingPrice)}
                        </span>
                        {cartItem && (
                          <span className="inline-block mt-0.5 text-[10px] font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
                            {cartItem.quantity} in cart
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
                      <Button
                        size="sm"
                        disabled={isOutOfStock}
                        onClick={() => addToCart(product)}
                        className="h-7 px-3 text-xs font-semibold gap-1 bg-blue-600 hover:bg-blue-700 text-white shadow-2xs w-full"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{cartItem ? `Add More (${cartItem.quantity} in cart)` : "Add to Cart"}</span>
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Products Table (hidden on mobile phone screens, visible on tablet/desktop) */}
          <div className="hidden sm:block flex-1 overflow-y-auto overflow-x-auto min-h-0">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200 sticky top-0 z-10 select-none">
                <tr>
                  <th className="py-3 px-4">Product &amp; SKU</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3 text-right">Selling Price</th>
                  <th className="py-3 px-3 text-center">Stock Level</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {isLoading ? (
                  <tr>
                    <td colSpan={5} className="py-16 text-center text-slate-400 text-xs">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <div className="h-5 w-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                        <span>Loading products for POS terminal...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-16 text-center text-slate-400 text-xs">
                      {searchQuery ? (
                        <span>No products found matching &ldquo;{searchQuery}&rdquo;</span>
                      ) : (
                        <span>No products available in this category.</span>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((product) => {
                    const isOutOfStock = product.currentStock <= 0;
                    const isLowStock = product.currentStock <= product.minStockLevel;
                    const cartItem = cart.find((item) => item.product.id === product.id);

                    return (
                      <tr
                        key={product.id}
                        onClick={() => !isOutOfStock && addToCart(product)}
                        className={`group transition-colors ${
                          isOutOfStock
                            ? "opacity-50 bg-slate-50/70 cursor-not-allowed"
                            : "hover:bg-blue-50/50 cursor-pointer"
                        } ${cartItem ? "bg-blue-50/20" : ""}`}
                      >
                        {/* Product and SKU */}
                        <td className="py-3 px-4">
                          <div>
                            <p className="font-bold text-slate-900 leading-tight group-hover:text-blue-600 transition-colors">
                              {product.name}
                            </p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="font-mono text-[11px] text-slate-400">{product.sku}</span>
                              {product.barcode && (
                                <span className="font-mono text-[10px] bg-slate-100 px-1 py-0.2 rounded text-slate-500">
                                  {product.barcode}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Category */}
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700 whitespace-nowrap">
                            {product.categoryName || "General"}
                          </span>
                        </td>

                        {/* Selling Price */}
                        <td className="py-3 px-3 text-right">
                          <span className="font-mono font-bold text-xs text-slate-950">
                            {formatKES(product.sellingPrice)}
                          </span>
                        </td>

                        {/* Stock Level */}
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`inline-flex items-center gap-1 font-mono text-[11px] font-bold px-2 py-0.5 rounded-full ${
                              isOutOfStock
                                ? "bg-red-100 text-red-700"
                                : isLowStock
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {isOutOfStock ? "Out of stock" : `${product.currentStock} left`}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-2">
                            {cartItem && (
                              <span className="text-[11px] font-bold text-blue-600 bg-blue-100/80 px-2 py-0.5 rounded-md">
                                {cartItem.quantity} in cart
                              </span>
                            )}
                            <Button
                              size="sm"
                              disabled={isOutOfStock}
                              onClick={() => addToCart(product)}
                              className="h-8 px-3 text-xs font-semibold gap-1 bg-blue-600 hover:bg-blue-700 text-white shadow-2xs"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Add</span>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile bottom checkout pill when cart has items */}
          {cart.length > 0 && (
            <div className="lg:hidden p-2.5 bg-slate-900 text-white flex items-center justify-between border-t border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                <div className="relative bg-blue-600 p-1.5 rounded-lg text-white">
                  <ShoppingCart className="h-4 w-4" />
                  <span className="absolute -top-1 -right-1 bg-amber-400 text-slate-950 text-[9px] font-black h-3.5 w-3.5 rounded-full flex items-center justify-center">
                    {totalCartQuantity}
                  </span>
                </div>
                <div className="leading-tight">
                  <span className="text-[11px] text-slate-300 font-medium">
                    {totalCartQuantity} item{totalCartQuantity > 1 ? "s" : ""}
                  </span>
                  <p className="text-xs font-black font-mono text-emerald-400">
                    {formatKES(totalAmount)}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                onClick={() => setMobileTab("cart")}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs h-7 px-3 gap-1 shadow-2xs"
              >
                <span>View Slip &amp; Pay</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>

        {/* RIGHT PANEL: Live Cart and Checkout Slip */}
        <div
          className={`w-full lg:w-96 flex flex-col bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden min-h-0 ${
            mobileTab === "catalog" ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* Mobile Back Button */}
          <div className="lg:hidden p-2.5 bg-blue-50/80 border-b border-blue-100 flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => setMobileTab("catalog")}
              className="text-xs font-bold text-blue-700 hover:text-blue-800 flex items-center gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>← Back to Products</span>
            </button>
            <span className="text-[11px] font-semibold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full">
              {totalCartQuantity} in cart
            </span>
          </div>
        {/* Customer Selector and Title */}
        <div className="p-3.5 border-b border-slate-100 bg-slate-50/50 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900">Current Sale Slip</span>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={handleRequestClearCart}
                className="text-[11px] text-red-600 hover:underline font-medium flex items-center gap-1"
                title={isStaffRole ? "Requires Manager PIN" : "Clear All Items"}
              >
                {isStaffRole && <Lock className="h-3 w-3" />}
                <span>Clear Cart</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <select
              value={selectedCustomer?.id || ""}
              onChange={(e) => {
                const cust = customers.find((c) => c.id === e.target.value) || null;
                setSelectedCustomer(cust);
              }}
              className="flex-1 h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-800"
            >
              <option value="">Walk-in Customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.loyaltyTier} - {c.loyaltyPoints} pts)
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 divide-y divide-slate-100 min-h-0">
          {cart.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-xs space-y-3">
              <p className="font-semibold text-slate-600">Cart is empty</p>
              <p className="text-[11px]">Click products or scan barcodes to add items</p>
              <div className="pt-1 lg:hidden">
                <Button
                  size="sm"
                  onClick={() => setMobileTab("catalog")}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold gap-1 shadow-2xs"
                >
                  <Package className="h-3.5 w-3.5" />
                  <span>Browse Products for Sale</span>
                </Button>
              </div>
            </div>
          ) : (
            cart.map((item) => (
              <div key={item.product.id} className="pt-2.5 first:pt-0 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h5 className="text-xs font-semibold text-slate-900 line-clamp-1">
                      {item.product.name}
                    </h5>
                    <p className="text-[11px] font-mono text-slate-500">
                      {formatKES(item.product.sellingPrice)} each
                    </p>
                  </div>
                  <span className="text-xs font-bold text-slate-900 font-mono">
                    {formatKES(item.product.sellingPrice * item.quantity - item.discount)}
                  </span>
                </div>

                {/* Quantity Controls and Discount */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
                    <button
                      onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                      className="h-6 w-6 rounded bg-white text-slate-700 flex items-center justify-center hover:bg-slate-50 shadow-2xs"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-8 text-center text-xs font-bold text-slate-900">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                      disabled={item.quantity >= item.product.currentStock}
                      className="h-6 w-6 rounded bg-white text-slate-700 flex items-center justify-center hover:bg-slate-50 shadow-2xs disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 text-[11px] text-slate-500">
                      <Tag className="h-3 w-3" />
                      <input
                        type="number"
                        placeholder="Disc"
                        value={item.discount || ""}
                        onChange={(e) => updateItemDiscount(item.product.id, Number(e.target.value))}
                        className="w-14 h-6 px-1.5 text-[11px] rounded border border-slate-200 bg-white"
                      />
                    </div>
                    <button
                      onClick={() => removeFromCart(item.product.id)}
                      className="text-slate-400 hover:text-red-600 p-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Calculations and Payment Selection */}
        <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-3">
          {/* Subtotal, Discount and Total */}
          <div className="space-y-1 text-xs">
            <div className="flex justify-between text-slate-500">
              <span>Subtotal:</span>
              <span>{formatKES(subtotal)}</span>
            </div>
            {discountTotal > 0 && (
              <div className="flex justify-between text-emerald-600 font-semibold">
                <span>Total Discount:</span>
                <span>-{formatKES(discountTotal)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-500 text-[11px]">
              <span>VAT Included (16%):</span>
              <span>{formatKES(taxTotal)}</span>
            </div>
            <div className="flex justify-between text-base font-black text-slate-950 pt-1.5 border-t border-slate-200">
              <span>Payable Total:</span>
              <span className="text-blue-600 font-mono">{formatKES(totalAmount)}</span>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div className="space-y-1.5 pt-1">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Payment Method
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod("mpesa");
                  setIsCreditSale(false);
                }}
                className={`p-2 rounded-xl border flex flex-col items-center gap-1 transition-all ${
                  paymentMethod === "mpesa" && !isCreditSale
                    ? "border-emerald-600 bg-emerald-50 text-emerald-800 font-bold shadow-2xs"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Smartphone className="h-4 w-4" />
                <span className="text-[11px]">M-Pesa</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod("cash");
                  setIsCreditSale(false);
                }}
                className={`p-2 rounded-xl border flex flex-col items-center gap-1 transition-all ${
                  paymentMethod === "cash" && !isCreditSale
                    ? "border-blue-600 bg-blue-50 text-blue-800 font-bold shadow-2xs"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Banknote className="h-4 w-4" />
                <span className="text-[11px]">Cash</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod("card");
                  setIsCreditSale(false);
                }}
                className={`p-2 rounded-xl border flex flex-col items-center gap-1 transition-all ${
                  paymentMethod === "card" && !isCreditSale
                    ? "border-purple-600 bg-purple-50 text-purple-800 font-bold shadow-2xs"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                <CreditCard className="h-4 w-4" />
                <span className="text-[11px]">Card</span>
              </button>
            </div>
          </div>

          {/* Credit Sale Toggle */}
          <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer pt-1">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isCreditSale}
                onChange={(e) => setIsCreditSale(e.target.checked)}
                className="h-4 w-4 text-blue-600 rounded border-slate-300"
              />
              <span className="font-semibold text-rose-700">Record as Credit Sale (Pay Later)</span>
            </div>
            {isStaffRole && (
              <span className="text-[10px] font-semibold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 flex items-center gap-1">
                <Lock className="h-2.5 w-2.5" /> PIN Required
              </span>
            )}
          </label>

          {/* Complete Sale Button */}
          <Button
            onClick={handleCompleteSale}
            disabled={cart.length === 0 || isProcessing}
            isLoading={isProcessing}
            className="w-full h-12 text-sm font-black bg-blue-600 hover:bg-blue-700 shadow-md"
          >
            Complete Sale and Print Receipt ({formatKES(totalAmount)})
          </Button>
        </div>
      </div>
    </div>
  </div>

    {/* Receipt Modal */}
    <ReceiptModal
      isOpen={isReceiptOpen}
      onClose={() => setIsReceiptOpen(false)}
      sale={completedSale}
      tenant={currentTenant}
    />

    {/* Manager Passcode / PIN Authorization Modal */}
    {pinConfig && (
      <ManagerPasscodeModal
        isOpen={isPinModalOpen}
        onClose={() => {
          setIsPinModalOpen(false);
          setPinConfig(null);
        }}
        onSuccess={() => {
          pinConfig.onApproved();
          setPinConfig(null);
        }}
        title={pinConfig.title}
        description={pinConfig.desc}
        actionName="Approve &amp; Proceed"
      />
    )}

    {/* Blind Closeout Till Modal */}
    <BlindCloseoutModal
      isOpen={isBlindCloseoutOpen}
      onClose={() => setIsBlindCloseoutOpen(false)}
      expectedAmount={subtotal || 24500}
    />

    {/* Pair Phone Wireless Scanner Modal */}
    <Dialog open={isPairModalOpen} onOpenChange={setIsPairModalOpen}>
      <DialogContent className="sm:max-w-[380px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <QrCode className="h-4 w-4 text-purple-600" />
            <span>Pair Phone as Wireless Scanner</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Scan this QR code with your phone's camera to stream barcodes directly into this computer's POS cart.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center py-3 space-y-3">
          {pairQrDataUrl && (
            <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-xs">
              <img src={pairQrDataUrl} alt="Pair Phone Scanner QR Code" className="w-48 h-48" />
            </div>
          )}

          {pairedSessionId && (
            <div className="w-full space-y-2">
              <div className="flex items-center gap-1.5 justify-center text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg py-1.5 px-3">
                <Wifi className="h-3.5 w-3.5" />
                <span>Listening for scans from phone...</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full gap-1.5 text-xs"
                onClick={() => {
                  const url = `${window.location.origin}/scan/${pairedSessionId}`;
                  navigator.clipboard?.writeText(url);
                  toast.success("Scanner link copied!");
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Scanner Link</span>
              </Button>
            </div>
          )}
        </div>

        <DialogFooter className="flex items-center justify-between gap-2">
          {pairedSessionId && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleDisconnectPhone}
              className="text-xs text-rose-600 hover:text-rose-700"
            >
              Disconnect Phone
            </Button>
          )}
          <Button type="button" size="sm" onClick={() => setIsPairModalOpen(false)} className="text-xs font-bold">
            Keep Paired &amp; Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}

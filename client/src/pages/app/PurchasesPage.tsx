import React, { useState, useEffect } from "react";
import { useTenant } from "@/contexts/TenantContext";
import { purchasesApi } from "@/lib/api/purchases";
import { suppliersApi } from "@/lib/api/suppliers";
import { productsApi } from "@/lib/api/products";
import { Purchase, Supplier, Product, PurchaseItem } from "@/lib/types";
import { formatKES, formatDate } from "@/lib/utils";
import { DataTable, Column } from "@/components/business/DataTable";
import { StatusBadge } from "@/components/business/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus, CheckCircle, Truck, Package, PlusCircle, Trash2, Banknote, X, Printer } from "lucide-react";
import { PriceTagPrintModal } from "@/components/business/PriceTagPrintModal";

export default function PurchasesPage() {
  const { currentTenant } = useTenant();
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [items, setItems] = useState<{ productId: string; quantity: number; unitCost: number }[]>([]);
  const [amountPaid, setAmountPaid] = useState<number>(0);
  const [notes, setNotes] = useState("");

  // Receive Stock with optional expiry dates modal state
  const [receiveTarget, setReceiveTarget] = useState<Purchase | null>(null);
  const [receiveBatchDetails, setReceiveBatchDetails] = useState<Record<string, { expiryDate: string; batchNumber: string }>>({});
  const [isReceiving, setIsReceiving] = useState(false);

  // Price Tag Print Modal
  const [tagPrintProducts, setTagPrintProducts] = useState<Product[] | null>(null);

  // Record Payment modal state
  const [paymentTarget, setPaymentTarget] = useState<Purchase | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentNote, setPaymentNote] = useState("");
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState("");

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [poData, supData, prodData] = await Promise.all([
        purchasesApi.getPurchases(currentTenant.id),
        suppliersApi.getSuppliers(currentTenant.id),
        productsApi.getProducts(currentTenant.id),
      ]);
      setPurchases(poData);
      setSuppliers(supData);
      setProducts(prodData);
      if (supData.length > 0) setSelectedSupplierId(supData[0].id);
      if (prodData.length > 0) {
        setItems([{ productId: prodData[0].id, quantity: 10, unitCost: prodData[0].buyingPrice }]);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentTenant.id]);

  const openReceiveModal = (po: Purchase) => {
    setReceiveTarget(po);
    setReceiveBatchDetails({});
  };

  const handleConfirmReceiveStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveTarget) return;
    setIsReceiving(true);
    try {
      const cleaned: Record<string, { expiryDate?: string; batchNumber?: string }> = {};
      Object.entries(receiveBatchDetails).forEach(([key, val]) => {
        if (val.expiryDate) {
          cleaned[key] = {
            expiryDate: val.expiryDate,
            batchNumber: val.batchNumber || undefined,
          };
        }
      });
      await purchasesApi.receiveStock(
        receiveTarget.id,
        "John Kamau",
        Object.keys(cleaned).length > 0 ? cleaned : undefined
      );
      setReceiveTarget(null);
      await loadData();
    } finally {
      setIsReceiving(false);
    }
  };

  const handlePrintPoTags = (po: Purchase) => {
    const productIds = new Set((po.items || []).map((it: any) => it.productId).filter(Boolean));
    const matched = products.filter((p) => productIds.has(p.id));
    if (matched.length > 0) {
      setTagPrintProducts(matched);
    }
  };

  const openPaymentModal = (po: Purchase) => {
    setPaymentTarget(po);
    setPaymentAmount(0);
    setPaymentNote("");
    setPaymentError("");
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTarget) return;
    if (paymentAmount <= 0) {
      setPaymentError("Enter an amount greater than 0.");
      return;
    }
    if (paymentAmount > paymentTarget.balance) {
      setPaymentError(`Amount exceeds outstanding balance of ${formatKES(paymentTarget.balance)}.`);
      return;
    }
    setIsRecordingPayment(true);
    setPaymentError("");
    try {
      await purchasesApi.recordPayment(paymentTarget.id, paymentAmount, paymentNote || undefined);
      setPaymentTarget(null);
      loadData();
    } catch (err: any) {
      setPaymentError(err?.message || "Failed to record payment. Please try again.");
    } finally {
      setIsRecordingPayment(false);
    }
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplierId || items.length === 0) return;
    setIsSubmitting(true);

    try {
      const supplier = suppliers.find((s) => s.id === selectedSupplierId);
      const purchaseItems: PurchaseItem[] = items.map((i) => {
        const prod = products.find((p) => p.id === i.productId);
        return {
          productId: i.productId,
          productName: prod?.name || "Product",
          sku: prod?.sku || "SKU",
          quantityOrdered: i.quantity,
          quantityReceived: 0,
          unitCost: i.unitCost,
          total: i.quantity * i.unitCost,
        };
      });

      const subtotal = purchaseItems.reduce((sum, item) => sum + item.total, 0);
      const tax = Math.round(subtotal * 0.16);
      const totalAmount = subtotal + tax;

      await purchasesApi.createPurchase({
        tenantId: currentTenant.id,
        supplierId: selectedSupplierId,
        supplierName: supplier?.name || "Supplier",
        items: purchaseItems,
        subtotal,
        tax,
        shipping: 0,
        totalAmount,
        amountPaid: Number(amountPaid),
        notes,
      });

      setIsAddModalOpen(false);
      loadData();
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: Column<Purchase>[] = [
    {
      header: "PO #",
      accessorKey: "purchaseNumber",
      sortable: true,
      cell: (po) => <span className="font-bold text-slate-900 font-mono">{po.purchaseNumber}</span>,
    },
    {
      header: "Supplier",
      accessorKey: "supplierName",
      sortable: true,
      cell: (po) => <span className="font-semibold text-slate-800">{po.supplierName}</span>,
    },
    {
      header: "Items Ordered",
      cell: (po) => (
        <span className="text-xs text-slate-600">
          {po.items.map((i) => `${i.productName} (${i.quantityOrdered})`).join(", ").slice(0, 35)}...
        </span>
      ),
    },
    {
      header: "Total Cost",
      accessorKey: "totalAmount",
      sortable: true,
      cell: (po) => <span className="font-mono text-xs font-bold text-slate-900">{formatKES(po.totalAmount)}</span>,
    },
    {
      header: "Paid / Balance",
      cell: (po) => (
        <div className="text-xs">
          <span className="text-emerald-600 font-medium">{formatKES(po.amountPaid)}</span> /{" "}
          <span className="text-rose-600 font-medium">{formatKES(po.balance)}</span>
        </div>
      ),
    },
    {
      header: "Delivery Status",
      accessorKey: "status",
      cell: (po) => <StatusBadge status={po.status} />,
    },
    {
      header: "Payment",
      accessorKey: "paymentStatus",
      cell: (po) => <StatusBadge status={po.paymentStatus} />,
    },
    {
      header: "Date",
      accessorKey: "date",
      sortable: true,
      cell: (po) => <span className="text-xs text-slate-500">{formatDate(po.date)}</span>,
    },
    {
      header: "Actions",
      className: "text-right",
      cell: (po) => (
        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          {po.status === "pending" && (
            <Button
              size="sm"
              onClick={() => openReceiveModal(po)}
              className="h-7 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 font-bold"
            >
              <CheckCircle className="h-3.5 w-3.5" />
              <span>Receive Stock</span>
            </Button>
          )}
          {po.status === "received" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => handlePrintPoTags(po)}
              className="h-7 text-xs gap-1"
              title="Print Price Tags for Received Items"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Tags</span>
            </Button>
          )}
          {po.balance > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => openPaymentModal(po)}
              className="h-7 text-xs gap-1 border-blue-200 text-blue-700 hover:bg-blue-50 font-bold"
            >
              <Banknote className="h-3.5 w-3.5" />
              <span>Pay</span>
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">Purchases and Supplier Orders</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage purchase orders, restock inventory, and track supplier payables.
          </p>
        </div>

        <Button
          onClick={() => setIsAddModalOpen(true)}
          size="sm"
          className="gap-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          <span>New Purchase Order</span>
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={purchases}
        searchKey="purchaseNumber"
        searchPlaceholder="Search PO number or supplier name..."
        isLoading={isLoading}
        emptyTitle="No purchase orders"
        emptyDescription="Create your first supplier PO to restock inventory."
        emptyActionLabel="Create Purchase Order"
        onEmptyAction={() => setIsAddModalOpen(true)}
      />

      {/* New Purchase Order Modal */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle>Create Supplier Purchase Order</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreatePO} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Select Supplier</label>
              <select
                value={selectedSupplierId}
                onChange={(e) => setSelectedSupplierId(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.phone})
                  </option>
                ))}
              </select>
            </div>

            {/* Line items list */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700">Order Items</label>
              {items.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={item.productId}
                    onChange={(e) => {
                      const list = [...items];
                      list[idx].productId = e.target.value;
                      const p = products.find((prod) => prod.id === e.target.value);
                      if (p) list[idx].unitCost = p.buyingPrice;
                      setItems(list);
                    }}
                    className="flex-1 h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <Input
                    type="number"
                    min="1"
                    className="w-20 h-9 text-xs"
                    placeholder="Qty"
                    value={item.quantity}
                    onChange={(e) => {
                      const list = [...items];
                      list[idx].quantity = Number(e.target.value);
                      setItems(list);
                    }}
                  />
                  <Input
                    type="number"
                    min="0"
                    className="w-28 h-9 text-xs"
                    placeholder="Unit Cost"
                    value={item.unitCost}
                    onChange={(e) => {
                      const list = [...items];
                      list[idx].unitCost = Number(e.target.value);
                      setItems(list);
                    }}
                  />
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setItems(items.filter((_, i) => i !== idx))}
                      className="text-red-500 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (products.length > 0) {
                    setItems([...items, { productId: products[0].id, quantity: 10, unitCost: products[0].buyingPrice }]);
                  }
                }}
                className="w-full gap-1 text-xs"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Add Item</span>
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Deposit / Amount Paid (KES)</label>
                <Input
                  type="number"
                  min="0"
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Notes (Optional)</label>
                <Input
                  placeholder="e.g. Delivery terms"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsAddModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={isSubmitting}>
                Save Order
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {/* Record Payment Modal */}
      {paymentTarget && (
        <Dialog open={!!paymentTarget} onOpenChange={(open) => { if (!open) setPaymentTarget(null); }}>
          <DialogContent className="sm:max-w-[400px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Banknote className="h-5 w-5 text-blue-600" />
                Record Supplier Payment
              </DialogTitle>
            </DialogHeader>

            <form onSubmit={handleRecordPayment} className="space-y-4 py-2">
              {/* PO Summary */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Purchase Order</span>
                  <span className="font-mono font-bold text-slate-900">{paymentTarget.purchaseNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Supplier</span>
                  <span className="font-semibold text-slate-800">{paymentTarget.supplierName}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2">
                  <span className="text-slate-500">Total Cost</span>
                  <span className="font-mono font-bold">{formatKES(paymentTarget.totalAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Already Paid</span>
                  <span className="font-mono font-bold text-emerald-600">{formatKES(paymentTarget.amountPaid)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-700">Outstanding Balance</span>
                  <span className="font-mono font-bold text-rose-600">{formatKES(paymentTarget.balance)}</span>
                </div>
              </div>

              {/* Error */}
              {paymentError && (
                <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {paymentError}
                </p>
              )}

              {/* Amount */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Payment Amount (KES)</label>
                <Input
                  type="number"
                  min="1"
                  step="1"
                  max={paymentTarget.balance}
                  placeholder={`Max: ${formatKES(paymentTarget.balance)}`}
                  value={paymentAmount || ""}
                  onChange={(e) => { setPaymentAmount(Number(e.target.value)); setPaymentError(""); }}
                  className="font-mono"
                  required
                  autoFocus
                />
                {/* Quick-fill buttons */}
                <div className="flex gap-2 flex-wrap pt-0.5">
                  <button
                    type="button"
                    onClick={() => setPaymentAmount(paymentTarget.balance)}
                    className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors"
                  >
                    Pay Full Balance
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentAmount(Math.round(paymentTarget.balance / 2))}
                    className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 transition-colors"
                  >
                    Pay Half
                  </button>
                </div>
              </div>

              {/* Note */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Payment Note (Optional)</label>
                <Input
                  placeholder="e.g. M-Pesa ref: QH12345, cash payment..."
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                />
              </div>

              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={() => setPaymentTarget(null)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  isLoading={isRecordingPayment}
                  disabled={!paymentAmount || paymentAmount <= 0}
                  className="bg-blue-600 hover:bg-blue-700 font-bold"
                >
                  <Banknote className="h-4 w-4 mr-1.5" />
                  Record Payment
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Receive Stock Modal (Optional Expiry Dates) */}
      {receiveTarget && (
        <Dialog open={Boolean(receiveTarget)} onOpenChange={(open) => !open && setReceiveTarget(null)}>
          <DialogContent className="sm:max-w-[540px]">
            <DialogHeader>
              <DialogTitle>Receive Stock — {receiveTarget.purchaseNumber}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleConfirmReceiveStock} className="space-y-4 py-2">
              <p className="text-xs text-slate-500">
                Optionally enter expiry dates & batch numbers for perishable items below. Leave blank for non-expiring goods.
              </p>
              <div className="max-h-[280px] overflow-y-auto space-y-2 pr-1">
                {(receiveTarget.items || []).map((item: any) => {
                  const key = item.id || item.productId;
                  const meta = receiveBatchDetails[key] || { expiryDate: "", batchNumber: "" };
                  return (
                    <div key={key} className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-900">{item.productName}</span>
                        <span className="font-mono font-bold text-slate-700">
                          {item.quantityOrdered || item.quantity} units
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] font-medium text-slate-600">Expiry Date (Optional)</label>
                          <Input
                            type="date"
                            value={meta.expiryDate}
                            onChange={(e) =>
                              setReceiveBatchDetails((prev) => ({
                                ...prev,
                                [key]: { ...meta, expiryDate: e.target.value },
                              }))
                            }
                            className="h-8 text-xs bg-white"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-slate-600">Batch # (Optional)</label>
                          <Input
                            placeholder="Auto-generated"
                            value={meta.batchNumber}
                            onChange={(e) =>
                              setReceiveBatchDetails((prev) => ({
                                ...prev,
                                [key]: { ...meta, batchNumber: e.target.value },
                              }))
                            }
                            className="h-8 text-xs bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={() => setReceiveTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={isReceiving} className="bg-emerald-600 hover:bg-emerald-700 font-bold">
                  Confirm & Receive Stock
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Printable Price Tags Modal */}
      <PriceTagPrintModal
        isOpen={Boolean(tagPrintProducts)}
        onClose={() => setTagPrintProducts(null)}
        products={tagPrintProducts || []}
        tenant={currentTenant}
      />
    </div>
  );
}

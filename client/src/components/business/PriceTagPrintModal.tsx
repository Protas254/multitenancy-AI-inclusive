import React, { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Printer, Tag, Minus, Plus, Download } from "lucide-react";
import { Product, Tenant } from "@/lib/types";

export type LabelPreset = "a4-24" | "a4-40" | "thermal-50x30" | "thermal-40x25";

interface PriceTagPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  tenant: Tenant;
}

// Code 39 encoding table (0-9, A-Z, space, - . $ / + %)
const CODE39_MAP: Record<string, string> = {
  "0": "nnnwwnwnn", "1": "wnnwnnnnw", "2": "nnwwnnnnw", "3": "wnwwnnnnn",
  "4": "nnnwwnnnw", "5": "wnnwwnnnn", "6": "nnwwwnnnn", "7": "nnnwnnwnw",
  "8": "wnnwnnwnn", "9": "nnwwnnwnn", "A": "wnnnnwnnw", "B": "nnwnnwnnw",
  "C": "wnwnnwnnn", "D": "nnnnwwnnw", "E": "wnnnwwnnn", "F": "nnwnwwnnn",
  "G": "nnnnnwwnw", "H": "wnnnnwwnn", "I": "nnwnnwwnn", "J": "nnnnwwwnn",
  "K": "wnnnnnnww", "L": "nnwnnnnww", "M": "wnwnnnnwn", "N": "nnnnwnnww",
  "O": "wnnnwnnwn", "P": "nnwnwnnwn", "Q": "nnnnnnwww", "R": "wnnnnnwwn",
  "S": "nnwnnnwwn", "T": "nnnnwnwwn", "U": "wwnnnnnnw", "V": "nwwnnnnnw",
  "W": "wwwnnnnnn", "X": "nwnnwnnnw", "Y": "wwnnwnnnn", "Z": "nwwnwnnnn",
  "-": "nwnnnnwnw", ".": "wwnnnnwnn", " ": "nwwnnnwnn", "$": "nwnwnwnnn",
  "/": "nwnwnnnwn", "+": "nwnnnwnwn", "%": "nnnwnwnwn", "*": "nwnnwnwnn",
};

const BarcodeSvg: React.FC<{ value: string; height?: number }> = ({ value, height = 24 }) => {
  const sanitized = (value || "0000")
    .toUpperCase()
    .replace(/[^0-9A-Z\-. $/+%]/g, "-");
  const full = `*${sanitized}*`;

  const bars: { x: number; w: number }[] = [];
  let cursor = 0;
  for (let i = 0; i < full.length; i++) {
    const pattern = CODE39_MAP[full[i]] || CODE39_MAP["-"];
    for (let j = 0; j < pattern.length; j++) {
      const width = pattern[j] === "w" ? 2.4 : 1;
      if (j % 2 === 0) {
        bars.push({ x: cursor, w: width });
      }
      cursor += width;
    }
    cursor += 1.2; // inter-character gap
  }

  return (
    <svg
      viewBox={`0 0 ${Math.max(cursor, 10)} ${height}`}
      className="w-full max-w-[160px] mx-auto block"
      style={{ height: `${height}px` }}
      preserveAspectRatio="none"
      aria-label={`Barcode ${sanitized}`}
    >
      {bars.map((b, idx) => (
        <rect key={idx} x={b.x} y={0} width={b.w} height={height} fill="#0f172a" />
      ))}
    </svg>
  );
};

export const PriceTagPrintModal: React.FC<PriceTagPrintModalProps> = ({
  isOpen,
  onClose,
  products,
  tenant,
}) => {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [preset, setPreset] = useState<LabelPreset>("a4-24");
  const [showBusinessName, setShowBusinessName] = useState(true);
  const [showBarcode, setShowBarcode] = useState(true);
  const [showSku, setShowSku] = useState(true);
  const [showExpiry, setShowExpiry] = useState(true);
  const [showBranding, setShowBranding] = useState(true);

  useEffect(() => {
    if (isOpen) {
      const initial: Record<string, number> = {};
      products.forEach((p) => {
        initial[p.id] = 1;
      });
      setQuantities(initial);
    }
  }, [isOpen, products]);

  const encodeBarcodeBars = (value: string) => {
    const sanitized = (value || "0000")
      .toUpperCase()
      .replace(/[^0-9A-Z\-. $/+%]/g, "-");
    const full = `*${sanitized}*`;
    const bars: { x: number; w: number }[] = [];
    let cursor = 0;
    for (let i = 0; i < full.length; i++) {
      const pattern = CODE39_MAP[full[i]] || CODE39_MAP["-"];
      for (let j = 0; j < pattern.length; j++) {
        const width = pattern[j] === "w" ? 2.4 : 1;
        if (j % 2 === 0) {
          bars.push({ x: cursor, w: width });
        }
        cursor += width;
      }
      cursor += 1.2;
    }
    return { bars, totalWidth: Math.max(cursor, 10), sanitized };
  };

  const currency = tenant?.settings?.currency || "KES";
  const businessName =
    tenant?.id && tenant.name && tenant.name !== "Loading Business..."
      ? tenant.name
      : "";

  const expandedTags = useMemo(() => {
    const list: { key: string; product: Product }[] = [];
    products.forEach((p) => {
      const qty = Math.max(0, Math.min(200, quantities[p.id] ?? 1));
      for (let i = 0; i < qty; i++) {
        list.push({ key: `${p.id}-${i}`, product: p });
      }
    });
    return list;
  }, [products, quantities]);

  const updateQty = (id: string, next: number) => {
    setQuantities((prev) => ({ ...prev, [id]: Math.max(0, Math.min(200, next)) }));
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPng = () => {
    if (expandedTags.length === 0) return;
    const cols = preset === "a4-40" ? 4 : isThermal ? 2 : 3;
    const rows = Math.ceil(expandedTags.length / cols);
    const cardW = 280;
    const cardH = 180;
    const gap = 16;
    const pad = 24;
    const scale = 2;

    const canvasW = pad * 2 + cols * cardW + (cols - 1) * gap;
    const canvasH = pad * 2 + rows * cardH + (rows - 1) * gap;

    const canvas = document.createElement("canvas");
    canvas.width = canvasW * scale;
    canvas.height = canvasH * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.scale(scale, scale);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvasW, canvasH);

    expandedTags.forEach((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = pad + col * (cardW + gap);
      const y = pad + row * (cardH + gap);
      const p = item.product;

      // Card border
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, cardW, cardH);

      const cx = x + cardW / 2;
      ctx.textAlign = "center";

      let curY = y + 20;
      if (showBusinessName && businessName) {
        ctx.fillStyle = "#64748b";
        ctx.font = "bold 10px sans-serif";
        ctx.fillText(businessName.toUpperCase().slice(0, 32), cx, curY);
        curY += 18;
      }

      // Product name
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 13px sans-serif";
      ctx.fillText((p.name || "").slice(0, 28), cx, curY);
      curY += 28;

      // Price
      ctx.fillStyle = "#020617";
      ctx.font = "900 20px sans-serif";
      ctx.fillText(`${currency} ${Number(p.sellingPrice || 0).toLocaleString()}`, cx, curY);
      curY += 16;

      // Barcode
      const codeVal = p.barcode || p.sku || p.id;
      if (showBarcode) {
        const { bars, totalWidth } = encodeBarcodeBars(codeVal);
        const targetW = cardW - 48;
        const barH = 34;
        const startX = x + 24;
        const barScale = targetW / totalWidth;
        ctx.fillStyle = "#0f172a";
        bars.forEach((b) => {
          ctx.fillRect(startX + b.x * barScale, curY, Math.max(1, b.w * barScale), barH);
        });
        curY += barH + 14;
      }

      // SKU / Expiry footer
      const footerParts: string[] = [];
      if (showSku) footerParts.push(codeVal);
      if (showExpiry && p.nearestExpiryDate) footerParts.push(`EXP: ${p.nearestExpiryDate}`);
      if (footerParts.length > 0) {
        ctx.fillStyle = "#475569";
        ctx.font = "10px monospace";
        ctx.fillText(footerParts.join("  •  ").slice(0, 38), cx, curY);
      }

      if (showBranding) {
        ctx.fillStyle = "#94a3b8";
        ctx.font = "8px monospace";
        ctx.fillText("Powered by StoreGrid Cloud · storegrid.co.ke", cx, y + cardH - 8);
      }
    });

    const link = document.createElement("a");
    link.download = `price-tags-${new Date().toISOString().slice(0, 10)}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const isThermal = preset === "thermal-50x30" || preset === "thermal-40x25";

  const pageCss = useMemo(() => {
    if (preset === "thermal-50x30") {
      return "@page { size: 50mm 30mm; margin: 0; }";
    }
    if (preset === "thermal-40x25") {
      return "@page { size: 40mm 25mm; margin: 0; }";
    }
    return "@page { size: A4 portrait; margin: 8mm; }";
  }, [preset]);

  const renderTagCard = (product: Product, key: string, forPrint = false) => {
    const codeValue = product.barcode || product.sku || product.id;
    const isCompact = preset === "thermal-40x25" || preset === "a4-40";
    const isThermalPrint = forPrint && isThermal;

    const thermalPrintStyle: React.CSSProperties | undefined =
      forPrint && preset === "thermal-50x30"
        ? {
            width: "50mm",
            height: "30mm",
            padding: "2mm 2.5mm",
            boxSizing: "border-box",
            overflow: "hidden",
            pageBreakAfter: "always",
            breakAfter: "page",
          }
        : forPrint && preset === "thermal-40x25"
        ? {
            width: "40mm",
            height: "25mm",
            padding: "1.5mm 2mm",
            boxSizing: "border-box",
            overflow: "hidden",
            pageBreakAfter: "always",
            breakAfter: "page",
          }
        : forPrint
        ? {
            height: preset === "a4-40" ? "24mm" : "32mm",
            boxSizing: "border-box",
            overflow: "hidden",
          }
        : undefined;

    return (
      <div
        key={key}
        className={`bg-white flex flex-col justify-between items-center text-center overflow-hidden break-inside-avoid ${
          isThermalPrint
            ? "border-0 rounded-none"
            : "border border-dashed border-slate-300 rounded-md " + (isCompact ? "p-2" : "p-2.5")
        }`}
        style={thermalPrintStyle}
      >
        <div className="w-full min-w-0">
          {showBusinessName && businessName && (
            <p
              className={`${
                isThermalPrint || isCompact ? "text-[8px]" : "text-[9px]"
              } font-bold uppercase tracking-wider text-slate-500 truncate leading-tight`}
            >
              {businessName}
            </p>
          )}
          <p
            className={`${
              isThermalPrint
                ? "text-[10px] truncate"
                : isCompact
                ? "text-[11px] truncate"
                : "text-xs line-clamp-2"
            } font-bold text-slate-900 leading-tight mt-0.5`}
          >
            {product.name}
          </p>
        </div>

        <div className="w-full">
          <p
            className={`${
              isThermalPrint && preset === "thermal-40x25"
                ? "text-xs"
                : isThermalPrint || isCompact
                ? "text-sm"
                : "text-base"
            } font-black text-slate-950 tracking-tight leading-none`}
          >
            {currency} {Number(product.sellingPrice || 0).toLocaleString()}
          </p>
        </div>

        <div className="w-full space-y-0.5">
          {showBarcode && (
            <BarcodeSvg
              value={codeValue}
              height={isThermalPrint ? (preset === "thermal-40x25" ? 11 : 13) : isCompact ? 16 : 19}
            />
          )}
          <div className="flex items-center justify-center gap-1.5 text-[7.5px] font-mono text-slate-600 truncate leading-none">
            {showSku && <span className="truncate">{product.barcode || product.sku}</span>}
            {showExpiry && product.nearestExpiryDate && (
              <span className="font-semibold text-slate-800 shrink-0">EXP: {product.nearestExpiryDate}</span>
            )}
          </div>
          {showBranding && (
            <p
              className={`${
                isThermalPrint || isCompact ? "text-[5.5px]" : "text-[6.5px]"
              } font-mono text-slate-400 truncate leading-none pt-0.5`}
            >
              Powered by StoreGrid Cloud · storegrid.co.ke
            </p>
          )}
        </div>
      </div>
    );
  };

  if (!isOpen) return null;

  return (
    <>
      <style>{`
        @media print {
          ${pageCss}
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
          }
          body > *:not(#price-tag-print-portal) {
            display: none !important;
          }
          #price-tag-print-portal {
            display: block !important;
            visibility: visible !important;
            position: static !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
          }
          #price-tag-print-portal * {
            visibility: visible !important;
          }
        }
      `}</style>

      {/* Hidden print portal rendered directly under body */}
      {typeof document !== "undefined" &&
        createPortal(
          <div id="price-tag-print-portal" className="hidden">
            <div
              className={
                isThermal
                  ? "block"
                  : preset === "a4-40"
                  ? "grid grid-cols-4 gap-2"
                  : "grid grid-cols-3 gap-2.5"
              }
            >
              {expandedTags.map((t) => renderTagCard(t.product, t.key, true))}
            </div>
          </div>,
          document.body
        )}

      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-[760px] max-h-[90dvh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-blue-600" />
              <span>Print Price Tags</span>
            </DialogTitle>
            <DialogDescription>
              Customize tag layout and quantities. Tags are optional and use your business name{businessName ? ` (${businessName})` : ""} and product SKU/barcode.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 overflow-y-auto py-2 pr-1">
            {/* Left controls */}
            <div className="md:col-span-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Paper / Label Preset</label>
                <select
                  value={preset}
                  onChange={(e) => setPreset(e.target.value as LabelPreset)}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium"
                >
                  <option value="a4-24">A4 Sticker Sheet (3 × 8 — Standard)</option>
                  <option value="a4-40">A4 Sticker Sheet (4 × 10 — Compact)</option>
                  <option value="thermal-50x30">Thermal Label Roll (50 × 30 mm)</option>
                  <option value="thermal-40x25">Thermal Label Roll (40 × 25 mm)</option>
                </select>
              </div>

              <div className="space-y-2 p-3 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xs font-semibold text-slate-700">Tag Contents</p>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showBusinessName}
                    onChange={(e) => setShowBusinessName(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Show Business Name{businessName ? ` (${businessName})` : ""}</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showBarcode}
                    onChange={(e) => setShowBarcode(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Show Scannable Barcode</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showSku}
                    onChange={(e) => setShowSku(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Show SKU / Barcode Text</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showExpiry}
                    onChange={(e) => setShowExpiry(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Show Expiry Date (if tracked)</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showBranding}
                    onChange={(e) => setShowBranding(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Show StoreGrid Branding</span>
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Products & Tag Copies ({expandedTags.length} total)
                  </label>
                </div>
                <div className="max-h-[200px] overflow-y-auto space-y-1.5 pr-1">
                  {products.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900 truncate">{p.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {currency} {Number(p.sellingPrice || 0).toLocaleString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateQty(p.id, (quantities[p.id] ?? 1) - 1)}
                          className="h-6 w-6 rounded border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <Input
                          type="number"
                          min={0}
                          max={200}
                          value={quantities[p.id] ?? 1}
                          onChange={(e) => updateQty(p.id, Number(e.target.value))}
                          className="h-6 w-12 text-center text-xs px-1"
                        />
                        <button
                          type="button"
                          onClick={() => updateQty(p.id, (quantities[p.id] ?? 1) + 1)}
                          className="h-6 w-6 rounded border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right live preview */}
            <div className="md:col-span-7 bg-slate-100 rounded-xl p-4 border border-slate-200 overflow-y-auto max-h-[420px]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Live Preview ({expandedTags.length} tag{expandedTags.length === 1 ? "" : "s"})
              </p>
              {expandedTags.length === 0 ? (
                <div className="h-40 flex items-center justify-center text-xs text-slate-500">
                  Set at least 1 copy for a product to preview tags.
                </div>
              ) : (
                <div
                  className={
                    preset === "a4-40"
                      ? "grid grid-cols-3 sm:grid-cols-4 gap-2"
                      : isThermal
                      ? "grid grid-cols-2 sm:grid-cols-3 gap-2"
                      : "grid grid-cols-2 sm:grid-cols-3 gap-2.5"
                  }
                >
                  {expandedTags.slice(0, 24).map((t) => renderTagCard(t.product, t.key, false))}
                </div>
              )}
              {expandedTags.length > 24 && (
                <p className="text-[11px] text-slate-500 text-center mt-3">
                  Showing first 24 tags in preview; all {expandedTags.length} will print.
                </p>
              )}
            </div>
          </div>

          <DialogFooter className="pt-2 border-t border-slate-100">
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleDownloadPng}
              disabled={expandedTags.length === 0}
              className="gap-1.5"
            >
              <Download className="h-4 w-4" />
              <span>Download PNG</span>
            </Button>
            <Button
              type="button"
              onClick={handlePrint}
              disabled={expandedTags.length === 0}
              className="gap-1.5 bg-blue-600 hover:bg-blue-700"
            >
              <Printer className="h-4 w-4" />
              <span>Print {expandedTags.length} Tag{expandedTags.length === 1 ? "" : "s"}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

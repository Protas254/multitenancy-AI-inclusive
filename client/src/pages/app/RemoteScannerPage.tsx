import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { ContinuousBarcodeScanner, ScanFeedback } from "@/components/business/ContinuousBarcodeScanner";
import { apiClient } from "@/lib/api/client";
import { CheckCircle2, AlertCircle, Smartphone, Wifi } from "lucide-react";

interface SessionStatus {
  id: string;
  isActive: boolean;
  tenantName: string;
  currency: string;
}

interface RecentScan {
  id: number;
  code: string;
  productName: string | null;
  matched: boolean;
  time: string;
}

export default function RemoteScannerPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [session, setSession] = useState<SessionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scannerOpen, setScannerOpen] = useState(true);
  const [recentScans, setRecentScans] = useState<RecentScan[]>([]);

  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    apiClient
      .get<SessionStatus>(`/scanner-sessions/${sessionId}/status/`)
      .then((res) => {
        if (!active) return;
        setSession(res);
        if (!res.isActive) {
          setError("This POS pairing session has expired or been closed.");
        }
      })
      .catch(() => {
        if (active) setError("Invalid or expired POS scanner link.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId]);

  const handleRemoteScan = async (code: string): Promise<ScanFeedback> => {
    if (!sessionId) return { type: "error", message: "Missing session ID." };
    try {
      const res = await apiClient.post<{
        ok: boolean;
        id: number;
        code: string;
        matched: boolean;
        productName: string | null;
        sellingPrice: number | null;
        currentStock: number | null;
      }>(`/scanner-sessions/${sessionId}/scan/`, { code });

      setRecentScans((prev) => [
        {
          id: res.id,
          code: res.code,
          productName: res.productName,
          matched: res.matched,
          time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        },
        ...prev.slice(0, 14),
      ]);

      if (res.matched && res.productName) {
        if ((res.currentStock ?? 0) <= 0) {
          return { type: "error", message: `${res.productName} is out of stock` };
        }
        return {
          type: "success",
          message: `Sent to POS: ${res.productName} (${session?.currency || "KES"} ${res.sellingPrice})`,
        };
      }
      return { type: "error", message: `Unknown barcode: ${code}` };
    } catch (err: any) {
      return { type: "error", message: err?.message || "Session closed or unreachable." };
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white p-4 flex flex-col gap-4 max-w-md mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center">
            <Smartphone className="h-5 w-5 text-blue-400" />
          </div>
          <div>
            <h1 className="text-sm font-black tracking-tight">
              {session?.tenantName || "StoreGrid POS"} Scanner
            </h1>
            <p className="text-[11px] text-slate-400 flex items-center gap-1">
              <Wifi className="h-3 w-3 text-emerald-400" />
              <span>Paired to computer POS</span>
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-xs text-slate-400">Connecting to POS session...</div>
      ) : error ? (
        <div className="p-5 rounded-xl bg-rose-950/60 border border-rose-800 text-center space-y-2">
          <AlertCircle className="h-7 w-7 text-rose-400 mx-auto" />
          <p className="text-xs font-semibold text-rose-200">{error}</p>
          <p className="text-[11px] text-slate-400">
            Click "Pair Phone" on the computer POS to generate a new QR code.
          </p>
        </div>
      ) : (
        <>
          <ContinuousBarcodeScanner
            isOpen={scannerOpen}
            onClose={() => setScannerOpen(false)}
            onScan={handleRemoteScan}
            title="Wireless Phone Scanner"
          />

          {!scannerOpen && (
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-bold"
            >
              Reopen Camera Scanner
            </button>
          )}

          {/* Recent Sent Scans */}
          <div className="flex-1 bg-slate-900 rounded-xl border border-slate-800 p-3 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Sent to Computer Cart ({recentScans.length})
            </p>
            {recentScans.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Point your camera at any product barcode to add it to the computer POS.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-[260px] overflow-y-auto">
                {recentScans.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-950/70 border border-slate-800 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {item.matched ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold truncate">
                          {item.productName || `Unknown (${item.code})`}
                        </p>
                        <p className="text-[10px] font-mono text-slate-400">{item.code}</p>
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-500 shrink-0">{item.time}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

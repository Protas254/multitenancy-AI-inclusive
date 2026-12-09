import React, { useEffect, useRef, useState } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { Camera, CameraOff, Volume2, VolumeX, Pause, Play, X, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface ScanFeedback {
  type: "success" | "error";
  message: string;
}

interface ContinuousBarcodeScannerProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (code: string) => ScanFeedback | void | Promise<ScanFeedback | void>;
  /** Cooldown in ms before the exact same barcode can be scanned again (default 1800ms) */
  cooldownMs?: number;
  /** If true, closes automatically after the first scan (useful for single-field entry) */
  singleScan?: boolean;
  title?: string;
}

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.CODABAR,
  Html5QrcodeSupportedFormats.QR_CODE,
];

function playBeep(success: boolean) {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = success ? 1046.5 : 330;
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
    setTimeout(() => ctx.close().catch(() => {}), 250);
  } catch {
    // Audio context may be blocked on some devices; ignore
  }
}

export const ContinuousBarcodeScanner: React.FC<ContinuousBarcodeScannerProps> = ({
  isOpen,
  onClose,
  onScan,
  cooldownMs = 1800,
  singleScan = false,
  title = "Continuous Camera Scanner",
}) => {
  const containerIdRef = useRef(`barcode-reader-${Math.random().toString(36).slice(2, 9)}`);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ code: string; time: number }>({ code: "", time: 0 });
  const isPausedRef = useRef(false);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const isMutedRef = useRef(false);
  isMutedRef.current = isMuted;

  const [cameraError, setCameraError] = useState<string>("");
  const [isStarting, setIsStarting] = useState(false);
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  const [scanCount, setScanCount] = useState(0);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setCameraError("");
    setIsStarting(true);
    setIsPaused(false);
    isPausedRef.current = false;

    const startScanner = async () => {
      try {
        // Wait a tick for DOM container to mount
        await new Promise((r) => setTimeout(r, 50));
        if (cancelled) return;

        const el = document.getElementById(containerIdRef.current);
        if (!el) return;

        const scanner = new Html5Qrcode(containerIdRef.current, {
          formatsToSupport: SUPPORTED_FORMATS,
          verbose: false,
        });
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: "environment" },
          {
            fps: 12,
            qrbox: { width: 260, height: 140 },
            aspectRatio: 1.7777778,
          },
          async (decodedText) => {
            if (cancelled || isPausedRef.current) return;
            const code = decodedText.trim();
            if (!code) return;

            const now = Date.now();
            if (
              lastScanRef.current.code === code &&
              now - lastScanRef.current.time < cooldownMs
            ) {
              return;
            }
            lastScanRef.current = { code, time: now };

            const result = await onScanRef.current(code);
            const fb: ScanFeedback = result || {
              type: "success",
              message: `Scanned: ${code}`,
            };
            setFeedback(fb);
            if (fb.type === "success") {
              setScanCount((c) => c + 1);
            }
            if (!isMutedRef.current) {
              playBeep(fb.type === "success");
            }

            if (singleScan) {
              onClose();
            }
          },
          () => {
            // Ignore per-frame "no barcode found" errors
          }
        );
      } catch (err: any) {
        if (!cancelled) {
          const msg =
            err?.message ||
            "Unable to access camera. Please allow camera permission and ensure you are on HTTPS.";
          setCameraError(msg);
        }
      } finally {
        if (!cancelled) {
          setIsStarting(false);
        }
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (instance) {
        instance
          .stop()
          .catch(() => {})
          .finally(() => {
            try {
              instance.clear();
            } catch {
              // ignore
            }
          });
      }
    };
  }, [isOpen, cooldownMs, singleScan]);

  if (!isOpen) return null;

  return (
    <div className="rounded-xl border border-blue-200 bg-slate-950 text-white overflow-hidden shadow-md">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-3 py-2 bg-slate-900 border-b border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <Camera className="h-3.5 w-3.5 text-blue-400 shrink-0" />
          <span className="text-xs font-bold truncate">{title}</span>
          {!singleScan && scanCount > 0 && (
            <span className="text-[10px] font-bold bg-blue-600 text-white px-1.5 py-0.5 rounded-full">
              {scanCount} scanned
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {!singleScan && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsPaused((p) => !p)}
              className="h-7 px-2 text-[11px] text-slate-200 hover:bg-slate-800 hover:text-white gap-1"
              title={isPaused ? "Resume scanning" : "Pause scanning"}
            >
              {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              <span className="hidden sm:inline">{isPaused ? "Resume" : "Pause"}</span>
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setIsMuted((m) => !m)}
            className="h-7 w-7 p-0 text-slate-200 hover:bg-slate-800 hover:text-white"
            title={isMuted ? "Unmute beep" : "Mute beep"}
          >
            {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="h-7 px-2 text-[11px] text-rose-300 hover:bg-rose-950/60 hover:text-rose-200 gap-1"
          >
            <X className="h-3.5 w-3.5" />
            <span>Close</span>
          </Button>
        </div>
      </div>

      {/* Camera Viewport */}
      <div className="relative bg-black flex items-center justify-center min-h-[190px] max-h-[240px] overflow-hidden">
        {cameraError ? (
          <div className="p-4 text-center space-y-2 max-w-xs">
            <CameraOff className="h-7 w-7 text-rose-400 mx-auto" />
            <p className="text-xs text-rose-200 font-medium">{cameraError}</p>
            <p className="text-[11px] text-slate-400">
              Tip: Mobile browsers require HTTPS and camera permission to scan barcodes.
            </p>
          </div>
        ) : (
          <>
            <div id={containerIdRef.current} className="w-full max-w-[420px]" />
            {isStarting && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-xs text-slate-300">
                Starting rear camera...
              </div>
            )}
            {isPaused && !isStarting && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/75 text-xs font-bold text-amber-300">
                Scanner Paused — Tap Resume to continue
              </div>
            )}
          </>
        )}
      </div>

      {/* Live Feedback Strip */}
      <div className="px-3 py-1.5 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-[11px]">
        {feedback ? (
          <div
            className={`flex items-center gap-1.5 font-semibold truncate ${
              feedback.type === "success" ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="truncate">{feedback.message}</span>
          </div>
        ) : (
          <span className="text-slate-400">
            Point camera at any barcode — items add continuously without closing.
          </span>
        )}
      </div>
    </div>
  );
};

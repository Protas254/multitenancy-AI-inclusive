import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { KeyRound, Lock } from "lucide-react";
import { useSecurity } from "@/contexts/SecurityContext";

interface ManagerPasscodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  title?: string;
  description?: string;
  actionName?: string;
}

export const ManagerPasscodeModal: React.FC<ManagerPasscodeModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  title = "Security Authorization Required",
  description = "This action requires 4-digit security PIN authorization to access protected business metrics.",
  actionName = "Authorize Action",
}) => {
  const { hasPin, verifyPin, unlock, setupPin, resetPinWithPassword } = useSecurity();
  const [mode, setMode] = useState<"verify" | "setup" | "forgot">(hasPin ? "verify" : "setup");
  const [pin, setPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMode(hasPin ? "verify" : "setup");
      setPin("");
      setNewPin("");
      setConfirmPin("");
      setPassword("");
      setError("");
    }
  }, [isOpen, hasPin]);

  const handleClose = () => {
    setPin("");
    setNewPin("");
    setConfirmPin("");
    setPassword("");
    setError("");
    onClose();
  };

  const handleVerify = (pinToTest?: string) => {
    const code = pinToTest !== undefined ? pinToTest : pin;
    setError("");

    if (!code) {
      setError("Please enter your 4-digit security PIN.");
      return;
    }

    setIsVerifying(true);
    setTimeout(() => {
      if (verifyPin(code)) {
        unlock(code);
        setPin("");
        setError("");
        setIsVerifying(false);
        onSuccess();
        onClose();
      } else {
        setIsVerifying(false);
        setError("Invalid PIN. Please enter your 4-digit security PIN.");
        setPin("");
      }
    }, 200);
  };

  const handleSetupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (newPin.length !== 4 || !/^\d{4}$/.test(newPin)) {
      setError("PIN must be exactly 4 digits.");
      return;
    }
    if (newPin !== confirmPin) {
      setError("PINs do not match.");
      return;
    }
    const res = setupPin(newPin);
    if (res.success) {
      onSuccess();
      handleClose();
    } else {
      setError(res.error || "Failed to set PIN.");
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (newPin.length !== 4 || !/^\d{4}$/.test(newPin)) {
      setError("New PIN must be exactly 4 digits.");
      return;
    }
    if (newPin !== confirmPin) {
      setError("New PIN and confirm PIN do not match.");
      return;
    }
    setIsVerifying(true);
    const res = await resetPinWithPassword(password, newPin);
    setIsVerifying(false);
    if (res.success) {
      onSuccess();
      handleClose();
    } else {
      setError(res.error || "Incorrect account password.");
    }
  };

  const handleKeypadPress = (val: string) => {
    if (pin.length < 4) {
      const newVal = pin + val;
      setPin(newVal);
      if (newVal.length === 4) {
        handleVerify(newVal);
      }
    }
  };

  const handleDelete = () => {
    setPin((prev) => prev.slice(0, -1));
    setError("");
  };

  const handleClear = () => {
    setPin("");
    setError("");
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-sm p-6 bg-white rounded-2xl shadow-2xl border border-slate-200">
        <DialogHeader className="text-center sm:text-center pb-2">
          <div className="h-12 w-12 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 mx-auto flex items-center justify-center mb-3">
            {mode === "verify" ? <Lock className="h-6 w-6" /> : <KeyRound className="h-6 w-6" />}
          </div>
          <DialogTitle className="text-lg font-black text-slate-900 tracking-tight">
            {mode === "setup"
              ? "Set Your 4-Digit Security PIN"
              : mode === "forgot"
              ? "Reset Forgotten PIN"
              : title}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
            {mode === "setup"
              ? "Create a personal 4-digit PIN to protect sensitive store metrics and manager actions."
              : mode === "forgot"
              ? "Verify your account password to set a new 4-digit Store Manager PIN."
              : description}
          </DialogDescription>
        </DialogHeader>

        {mode === "setup" && (
          <form onSubmit={handleSetupSubmit} className="space-y-3 pt-2">
            {error && <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded p-2">{error}</p>}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">New 4-Digit PIN</label>
              <Input
                type="password"
                eyeToggle
                maxLength={4}
                inputMode="numeric"
                placeholder="••••"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
                className="font-mono tracking-widest h-10 text-sm"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Confirm 4-Digit PIN</label>
              <Input
                type="password"
                eyeToggle
                maxLength={4}
                inputMode="numeric"
                placeholder="••••"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ""))}
                className="font-mono tracking-widest h-10 text-sm"
                required
              />
            </div>
            <div className="pt-2 flex items-center justify-between gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={handleClose} className="text-xs text-slate-500">
                Cancel
              </Button>
              <Button type="submit" size="sm" className="text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white">
                Save PIN & Unlock
              </Button>
            </div>
          </form>
        )}

        {mode === "forgot" && (
          <form onSubmit={handleForgotSubmit} className="space-y-3 pt-2">
            {error && <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded p-2">{error}</p>}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Account Password</label>
              <Input
                type="password"
                eyeToggle
                placeholder="Enter your login password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-10 text-sm"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">New 4-Digit PIN</label>
              <Input
                type="password"
                eyeToggle
                maxLength={4}
                inputMode="numeric"
                placeholder="••••"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
                className="font-mono tracking-widest h-10 text-sm"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Confirm New PIN</label>
              <Input
                type="password"
                eyeToggle
                maxLength={4}
                inputMode="numeric"
                placeholder="••••"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ""))}
                className="font-mono tracking-widest h-10 text-sm"
                required
              />
            </div>
            <div className="pt-2 flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setError("");
                  setMode("verify");
                }}
                className="text-xs text-slate-500"
              >
                Back to PIN
              </Button>
              <Button
                type="submit"
                size="sm"
                isLoading={isVerifying}
                className="text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white"
              >
                Reset PIN
              </Button>
            </div>
          </form>
        )}

        {mode === "verify" && (
          <>
            {/* PIN Indicators */}
            <div className="flex flex-col items-center justify-center my-3 space-y-2">
              <div className="flex items-center gap-3">
                {[0, 1, 2, 3].map((idx) => {
                  const isFilled = pin.length > idx;
                  return (
                    <div
                      key={idx}
                      className={`h-4 w-4 rounded-full border-2 transition-all ${
                        isFilled
                          ? "bg-blue-600 border-blue-600 scale-110 shadow-sm"
                          : "border-slate-300 bg-slate-50"
                      }`}
                    />
                  );
                })}
              </div>

              {error ? (
                <p className="text-[11px] font-semibold text-rose-600 text-center animate-shake">
                  {error}
                </p>
              ) : (
                <p className="text-[11px] text-slate-400 text-center">
                  Enter your 4-digit Store Manager PIN
                </p>
              )}
            </div>

            {/* Keypad */}
            <div className="grid grid-cols-3 gap-2 max-w-[240px] mx-auto pt-2">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleKeypadPress(digit)}
                  className="h-12 w-16 mx-auto rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-blue-100 active:text-blue-700 text-base font-bold text-slate-800 transition-colors shadow-2xs flex items-center justify-center"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={handleClear}
                className="h-12 w-16 mx-auto rounded-xl bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-500 transition-colors flex items-center justify-center"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => handleKeypadPress("0")}
                className="h-12 w-16 mx-auto rounded-xl bg-slate-100 hover:bg-slate-200 text-base font-bold text-slate-800 transition-colors shadow-2xs flex items-center justify-center"
              >
                0
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="h-12 w-16 mx-auto rounded-xl bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-rose-600 transition-colors flex items-center justify-center"
              >
                Delete
              </button>
            </div>

            {/* Forgot PIN + Cancel/Authorize Footer */}
            <div className="pt-3 text-center">
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setMode("forgot");
                }}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Forgot PIN? Reset with password
              </button>
            </div>

            <div className="pt-3 flex items-center justify-between gap-2 border-t border-slate-100 mt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClose}
                className="text-xs text-slate-500"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => handleVerify()}
                disabled={pin.length < 4 || isVerifying}
                className="text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white"
              >
                {actionName}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

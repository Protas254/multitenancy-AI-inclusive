import React, { createContext, useContext, useState, useEffect } from "react";
import { useTenant } from "./TenantContext";
import { apiClient } from "@/lib/api/client";

export interface SecurityContextType {
  isProtectionEnabled: boolean;
  securityPin: string | null;
  hasPin: boolean;
  isUnlocked: boolean;
  verifyPin: (pin: string) => boolean;
  unlock: (pin: string) => boolean;
  lock: () => void;
  enableProtection: () => void;
  disableProtection: (pin?: string) => boolean;
  setupPin: (newPin: string) => { success: boolean; error?: string };
  changePin: (currentPin: string, newPin: string) => { success: boolean; error?: string };
  resetPinWithPassword: (password: string, newPin: string) => Promise<{ success: boolean; error?: string }>;
}

const SecurityContext = createContext<SecurityContextType | undefined>(undefined);

export const SecurityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentTenant, updateSettings } = useTenant();
  const tenantId = currentTenant?.id || "default";

  const pinStorageKey = `storegrid_pin_${tenantId}`;
  const enabledStorageKey = `storegrid_protection_enabled_${tenantId}`;

  const resolveStoredPin = (): string | null => {
    const serverPin = (currentTenant?.settings as any)?.managerPin;
    if (serverPin && /^\d{4}$/.test(String(serverPin))) {
      return String(serverPin);
    }
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(pinStorageKey);
      if (saved && /^\d{4}$/.test(saved)) {
        return saved;
      }
    }
    return null;
  };

  const [securityPin, setSecurityPin] = useState<string | null>(() => resolveStoredPin());

  const [isProtectionEnabled, setIsProtectionEnabled] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(enabledStorageKey);
      if (saved !== null) {
        return saved === "true";
      }
    }
    return true;
  });

  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setSecurityPin(resolveStoredPin());

      const savedEnabled = localStorage.getItem(enabledStorageKey);
      if (savedEnabled !== null) {
        setIsProtectionEnabled(savedEnabled === "true");
      } else {
        setIsProtectionEnabled(true);
      }
      setIsUnlocked(false);
    }
  }, [tenantId, (currentTenant?.settings as any)?.managerPin]);

  const hasPin = Boolean(securityPin && /^\d{4}$/.test(securityPin));

  const persistPin = (newPin: string) => {
    setSecurityPin(newPin);
    if (typeof window !== "undefined") {
      localStorage.setItem(pinStorageKey, newPin);
    }
    try {
      updateSettings({ managerPin: newPin } as any).catch(() => {});
    } catch {
      // non-blocking
    }
  };

  const verifyPin = (pin: string): boolean => {
    if (!pin || !hasPin) return false;
    return pin === securityPin;
  };

  const unlock = (pin: string): boolean => {
    if (verifyPin(pin)) {
      setIsUnlocked(true);
      return true;
    }
    return false;
  };

  const lock = () => {
    setIsUnlocked(false);
  };

  const enableProtection = () => {
    setIsProtectionEnabled(true);
    setIsUnlocked(false);
    if (typeof window !== "undefined") {
      localStorage.setItem(enabledStorageKey, "true");
    }
  };

  const disableProtection = (pin?: string): boolean => {
    if (hasPin && pin && !verifyPin(pin)) {
      return false;
    }
    setIsProtectionEnabled(false);
    setIsUnlocked(true);
    if (typeof window !== "undefined") {
      localStorage.setItem(enabledStorageKey, "false");
    }
    return true;
  };

  const setupPin = (newPin: string): { success: boolean; error?: string } => {
    if (!newPin || newPin.length !== 4 || !/^\d{4}$/.test(newPin)) {
      return { success: false, error: "PIN must be exactly 4 digits (numeric only)." };
    }
    persistPin(newPin);
    setIsUnlocked(true);
    return { success: true };
  };

  const changePin = (currentPin: string, newPin: string): { success: boolean; error?: string } => {
    if (!hasPin) {
      return setupPin(newPin);
    }
    if (!verifyPin(currentPin)) {
      return { success: false, error: "Incorrect current PIN. Please check and try again." };
    }
    if (!newPin || newPin.length !== 4 || !/^\d{4}$/.test(newPin)) {
      return { success: false, error: "New PIN must be exactly 4 digits (numeric only)." };
    }
    persistPin(newPin);
    return { success: true };
  };

  const resetPinWithPassword = async (
    password: string,
    newPin: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!password) {
      return { success: false, error: "Please enter your account password." };
    }
    if (!newPin || newPin.length !== 4 || !/^\d{4}$/.test(newPin)) {
      return { success: false, error: "New PIN must be exactly 4 digits (numeric only)." };
    }
    try {
      await apiClient.post(`/tenants/${tenantId}/reset-pin/`, { password, newPin });
      setSecurityPin(newPin);
      if (typeof window !== "undefined") {
        localStorage.setItem(pinStorageKey, newPin);
      }
      setIsUnlocked(true);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || "Failed to reset PIN. Check your password." };
    }
  };

  return (
    <SecurityContext.Provider
      value={{
        isProtectionEnabled,
        securityPin,
        hasPin,
        isUnlocked,
        verifyPin,
        unlock,
        lock,
        enableProtection,
        disableProtection,
        setupPin,
        changePin,
        resetPinWithPassword,
      }}
    >
      {children}
    </SecurityContext.Provider>
  );
};

export const useSecurity = () => {
  const context = useContext(SecurityContext);
  if (!context) {
    throw new Error("useSecurity must be used within a SecurityProvider");
  }
  return context;
};

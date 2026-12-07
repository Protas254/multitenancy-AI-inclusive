import React, { useState, useEffect } from "react";
import { useTenant } from "@/contexts/TenantContext";
import { useAuth } from "@/contexts/AuthContext";
import { useSecurity } from "@/contexts/SecurityContext";
import { adminApi } from "@/lib/api/admin";
import { tenantsApi } from "@/lib/api/tenants";
import { SaaSPlan } from "@/lib/types";
import { formatKES } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { apiClient } from "@/lib/api/client";
import { ManagerPasscodeModal } from "@/components/business/ManagerPasscodeModal";
import { toast } from "sonner";
import {
  Building2,
  MapPin,
  Percent,
  Shield,
  CreditCard,
  CheckCircle2,
  Plus,
  Receipt,
  Sparkles,
  Lock,
  Unlock,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";

const DEFAULT_PLANS: SaaSPlan[] = [
  {
    id: "trial",
    slug: "trial",
    name: "14-Day Free Trial",
    price: 0,
    billingPeriod: "14_days",
    description: "Full unrestricted access to all StoreGrid features for 14 days. No credit card required.",
    features: [
      "Full Enterprise Access for 14 Days",
      "Up to 3 Branch Locations",
      "Up to 10 Staff Accounts (Manager PIN Protection)",
      "Core POS, Barcode Scanner & Digital Receipts",
      "Customer Credit Accounts & B2B Invoicing",
      "Customer CRM & Loyalty Program",
      "Inter-Branch Stock Transfers",
      "Employee Payroll, Commissions & Payslips",
      "Consolidated Multi-Branch Financial Reports",
    ],
    maxStaff: 10,
    maxProducts: 2500,
    maxInvoicesPerMonth: 200,
    maxBranches: 3,
    isPopular: false,
    isActive: true,
  },
  {
    id: "growth",
    slug: "growth",
    name: "Growth Plan",
    price: 1500,
    billingPeriod: "monthly",
    description: "Ideal for growing retail stores, supermarkets, and boutiques requiring staff control & credit management.",
    features: [
      "1 Main Store Branch",
      "Up to 8 Staff Accounts (Manager PIN Protection)",
      "Core POS, Barcode Scanner & Digital Receipts",
      "Up to 5,000 Inventory SKUs",
      "Customer Credit Accounts & Debt Tracking",
      "Customer CRM & Loyalty Program",
      "Daily Blind Cash Reconciliation",
      "Expense Tracking & Profit/Loss Analytics",
      "B2B Invoicing (Up to 300/month)",
      "Staff Sales Targets",
      "Priority WhatsApp Support",
    ],
    maxStaff: 8,
    maxProducts: 5000,
    maxInvoicesPerMonth: 300,
    maxBranches: 1,
    isPopular: true,
    isActive: true,
  },
  {
    id: "enterprise",
    slug: "enterprise",
    name: "Enterprise Plan",
    price: 3000,
    billingPeriod: "monthly",
    description: "For multi-branch retail chains, supermarkets, central warehouses, and franchise networks.",
    features: [
      "Unlimited Branch Locations & Central Warehouses",
      "Unlimited Staff Accounts & Custom Role Builder",
      "Unlimited Inventory SKUs & Product Variations",
      "Unlimited Monthly Invoices & Transactions",
      "Inter-Branch Stock Transfers & Transit Tracking",
      "Staff Payroll, Commissions & Automated Payslips",
      "Consolidated Head-Office Financial Reports",
      "Multi-Branch Tax & Automated Reconciliations",
      "Bulk Data Exports & Accounting Integrations",
      "Dedicated Account Manager & 24/7 SLA",
    ],
    maxStaff: 9999,
    maxProducts: 999999,
    maxInvoicesPerMonth: 999999,
    maxBranches: 999,
    isPopular: false,
    isActive: true,
  },
];

export default function SettingsPage() {
  const { currentTenant, updateSettings, allBranches, addBranch } = useTenant();
  const { currentRole, user } = useAuth();
  const { isProtectionEnabled, hasPin, enableProtection, disableProtection, setupPin, changePin, resetPinWithPassword } = useSecurity();

  // Profile Form
  const [profile, setProfile] = useState({
    name: currentTenant.name || "",
    phone: currentTenant.phone || "",
    email: currentTenant.email || "",
    address: currentTenant.address || "",
    location: currentTenant.location || "",
    receiptHeader: currentTenant.settings?.receiptHeader || "",
    receiptFooter: currentTenant.settings?.receiptFooter || "",
  });

  // Tax Form
  const [tax, setTax] = useState({
    taxRate: currentTenant.settings?.taxRate ?? 16,
    taxNumber: currentTenant.settings?.taxNumber || "",
    currency: currentTenant.settings?.currency || "KES",
    expiryWarningDays: currentTenant.settings?.expiryWarningDays ?? 30,
  });

  // Sync state whenever currentTenant changes or finishes loading
  useEffect(() => {
    if (currentTenant && currentTenant.id) {
      setProfile({
        name: currentTenant.name || "",
        phone: currentTenant.phone || "",
        email: currentTenant.email || "",
        address: currentTenant.address || "",
        location: currentTenant.location || "",
        receiptHeader: currentTenant.settings?.receiptHeader || "",
        receiptFooter: currentTenant.settings?.receiptFooter || "",
      });
      setTax({
        taxRate: currentTenant.settings?.taxRate ?? 16,
        taxNumber: currentTenant.settings?.taxNumber || "",
        currency: currentTenant.settings?.currency || "KES",
        expiryWarningDays: currentTenant.settings?.expiryWarningDays ?? 30,
      });
    }
  }, [currentTenant]);

  // Security UI state
  const [showDisableModal, setShowDisableModal] = useState(false);
  const [showChangePinForm, setShowChangePinForm] = useState(false);
  const [isForgotPinMode, setIsForgotPinMode] = useState(false);
  const [accountPasswordInput, setAccountPasswordInput] = useState("");
  const [isResettingPin, setIsResettingPin] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState("");
  const [newPinInput, setNewPinInput] = useState("");
  const [confirmPinInput, setConfirmPinInput] = useState("");
  const [changePinError, setChangePinError] = useState("");
  const [changePinSuccess, setChangePinSuccess] = useState(false);

  const [isSaved, setIsSaved] = useState(false);
  const [saveMessage, setSaveMessage] = useState("Settings saved successfully!");
  const [plans, setPlans] = useState<SaaSPlan[]>(DEFAULT_PLANS);
  const [isSwitchingPlan, setIsSwitchingPlan] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Add Branch Modal State
  const [isAddBranchOpen, setIsAddBranchOpen] = useState(false);
  const [isAddingBranch, setIsAddingBranch] = useState(false);
  const [newBranch, setNewBranch] = useState({ name: "", location: "", address: "", phone: "" });
  const canAddBranch = currentTenant.plan === "enterprise" || currentTenant.plan === "trial";

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAddBranch) {
      toast.error("Adding branches is only available on the Enterprise plan.");
      return;
    }
    if (!newBranch.name.trim()) return;
    setIsAddingBranch(true);
    try {
      await addBranch({
        name: newBranch.name.trim(),
        location: newBranch.location.trim(),
        address: newBranch.address.trim(),
        phone: newBranch.phone.trim(),
      });
      setNewBranch({ name: "", location: "", address: "", phone: "" });
      setIsAddBranchOpen(false);
      toast.success("Branch added successfully!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to add branch.");
    } finally {
      setIsAddingBranch(false);
    }
  };

  useEffect(() => {
    adminApi.getPlans().then((data) => {
      if (Array.isArray(data) && data.length > 0) {
        setPlans(data);
      }
    }).catch(console.error);
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    try {
      // Save top-level tenant fields and settings
      await apiClient.patch(`/tenants/${currentTenant.id}/`, {
        name: profile.name,
        phone: profile.phone,
        email: profile.email,
        address: profile.address,
        location: profile.location,
        receiptHeader: profile.receiptHeader,
        receiptFooter: profile.receiptFooter,
        settings: {
          receiptHeader: profile.receiptHeader,
          receiptFooter: profile.receiptFooter,
        },
      });
      // Update tenant context settings
      await updateSettings({
        receiptHeader: profile.receiptHeader,
        receiptFooter: profile.receiptFooter,
      });
      setSaveMessage("Business profile updated successfully!");
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2500);
      toast.success("Business profile saved successfully!");
    } catch (err: any) {
      toast.error(err.message || "Failed to save profile. Please try again.");
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePin = async () => {
    setChangePinError("");
    setChangePinSuccess(false);
    if (newPinInput !== confirmPinInput) {
      setChangePinError("New PIN and confirm PIN do not match.");
      return;
    }

    if (isForgotPinMode) {
      setIsResettingPin(true);
      const res = await resetPinWithPassword(accountPasswordInput, newPinInput);
      setIsResettingPin(false);
      if (res.success) {
        setChangePinSuccess(true);
        setAccountPasswordInput("");
        setNewPinInput("");
        setConfirmPinInput("");
        setIsForgotPinMode(false);
        setSaveMessage("Security PIN reset successfully!");
        setIsSaved(true);
        setTimeout(() => { setIsSaved(false); setShowChangePinForm(false); setChangePinSuccess(false); }, 2500);
      } else {
        setChangePinError(res.error || "Failed to reset PIN.");
      }
      return;
    }

    const result = hasPin ? changePin(currentPinInput, newPinInput) : setupPin(newPinInput);
    if (result.success) {
      setChangePinSuccess(true);
      setCurrentPinInput("");
      setNewPinInput("");
      setConfirmPinInput("");
      setSaveMessage(hasPin ? "Security PIN updated successfully!" : "Security PIN set successfully!");
      setIsSaved(true);
      setTimeout(() => { setIsSaved(false); setShowChangePinForm(false); setChangePinSuccess(false); }, 2500);
    } else {
      setChangePinError(result.error || "Failed to update PIN.");
    }
  };

  const handleSwitchPlan = async (targetPlan: SaaSPlan) => {
    if (user?.isSuperAdmin) {
      if (!window.confirm(`Superadmin: Switch subscription to ${targetPlan.name} at ${formatKES(targetPlan.price)}/month?`)) {
        return;
      }
      setIsSwitchingPlan(true);
      try {
        await apiClient.patch(`/tenants/${currentTenant.id}/`, {
          plan: targetPlan.id,
        });
        currentTenant.plan = targetPlan.id as any;
        currentTenant.planStatus = targetPlan.id === "trial" ? "trial" : "active";
        setSaveMessage(`Successfully activated ${targetPlan.name} package!`);
        setIsSaved(true);
        setTimeout(() => setIsSaved(false), 3000);
      } catch (err: any) {
        alert(err.message || "Failed to switch plan.");
      } finally {
        setIsSwitchingPlan(false);
      }
      return;
    }

    // Standard merchants: open WhatsApp activation concierge with store details
    const businessName = currentTenant?.name || "My Business";
    const businessId = currentTenant?.id || "";
    const waMessage = encodeURIComponent(
      `Hello StoreGrid Support,\n\nI would like to activate the ${targetPlan.name} (${formatKES(targetPlan.price)}/month) for my store.\n\nBusiness Details:\n• Business Name: ${businessName}\n• Account ID: ${businessId}\n\nPlease assist me with payment settlement and account activation.\n\nThank you.`
    );
    window.open(`https://wa.me/254743849304?text=${waMessage}`, "_blank");
  };

  const handleSaveTax = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateSettings({
        taxRate: Number(tax.taxRate),
        taxNumber: tax.taxNumber,
        currency: tax.currency,
        expiryWarningDays: Math.max(1, Number(tax.expiryWarningDays) || 30),
      });
      setSaveMessage("Tax settings updated successfully!");
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2000);
      toast.success("Tax & currency settings saved successfully!");
    } catch (err: any) {
      toast.error(err.message || "Failed to update tax settings.");
    }
  };

  const permissionMatrix = [
    { module: "Dashboard and Store Insights", owner: true, staff: true, note: "Staff view has Profit & Expenses masked" },
    { module: "POS Checkout & Register", owner: true, staff: true, note: "Staff can process cash, M-Pesa & cards" },
    { module: "Sales & Receipts History", owner: true, staff: true, note: "Staff can view & reprint receipts" },
    { module: "Product Catalog (Viewing & Selling)", owner: true, staff: true, note: "Wholesale buying price is hidden" },
    { module: "Wholesale Cost Prices (COGS)", owner: true, staff: false, note: "Protected with Owner PIN" },
    { module: "Inventory Adjustments & Stock Take", owner: true, staff: false, note: "Protected with Owner PIN" },
    { module: "Purchases and Supplier POs", owner: true, staff: false, note: "Protected with Owner PIN" },
    { module: "Operating Expenses Tracking", owner: true, staff: false, note: "Protected with Owner PIN" },
    { module: "Customers CRM & Directory", owner: true, staff: true, note: "Staff can search & add customers" },
    { module: "Customer Debt & Credit Sales", owner: true, staff: false, note: "Protected with Owner PIN" },
    { module: "Invoicing & Quotations", owner: true, staff: false, note: "Protected with Owner PIN" },
    { module: "Payroll, Salaries & Commissions", owner: true, staff: false, note: "Protected with Owner PIN" },
    { module: "Sales Targets & Quotas", owner: true, staff: false, note: "Protected with Owner PIN" },
    { module: "Business Intelligence & Profit Reports", owner: true, staff: false, note: "Protected with Owner PIN" },
    { module: "Store Settings & Subscription Billing", owner: true, staff: false, note: "Protected with Owner PIN" },
  ];

  return (
    <div className="space-y-6 w-full">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-slate-900">Business and System Settings</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Configure business details, thermal receipt branding, multi-branch network, and staff role permissions.
        </p>
      </div>

      {isSaved && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-xl flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{saveMessage}</span>
        </div>
      )}

      <Tabs defaultValue="profile" className="space-y-6">
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="profile">Business Profile</TabsTrigger>
          <TabsTrigger value="security">Security &amp; PIN</TabsTrigger>
          <TabsTrigger value="branches">Store Branches ({allBranches.length})</TabsTrigger>
          <TabsTrigger value="tax">Tax and Currency</TabsTrigger>
          <TabsTrigger value="subscription">Subscription and Limits</TabsTrigger>
        </TabsList>

        {/* TAB 1: Business Profile */}
        <TabsContent value="profile" className="space-y-4">
          <Card className="p-6">
            <CardTitle className="text-sm font-bold mb-4">Business Information</CardTitle>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Business Legal Name</label>
                  <Input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} required />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Business Phone</label>
                  <Input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} required />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Official Email</label>
                  <Input value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} required />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Location / City</label>
                  <Input value={profile.location} onChange={(e) => setProfile({ ...profile, location: e.target.value })} required />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Physical Store Address</label>
                <Input value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} required />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Thermal Receipt Header Note</label>
                  <textarea
                    value={profile.receiptHeader}
                    onChange={(e) => setProfile({ ...profile, receiptHeader: e.target.value })}
                    rows={2}
                    className="flex w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Receipt Footer Disclaimer</label>
                  <textarea
                    value={profile.receiptFooter}
                    onChange={(e) => setProfile({ ...profile, receiptFooter: e.target.value })}
                    rows={2}
                    className="flex w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" disabled={isSavingProfile} className="font-bold text-xs min-w-[160px]">
                  {isSavingProfile ? "Saving Changes..." : "Save Profile Changes"}
                </Button>
              </div>
            </form>
          </Card>
        </TabsContent>

        {/* TAB 2: Owner Security & PIN */}
        <TabsContent value="security" className="space-y-4">

          {/* ── Security & Privacy Card (Disable Protection / Change PIN) ── */}
          <Card className="p-6">
            <div className="flex items-start justify-between pb-4 border-b border-slate-100">
              <div className="space-y-0.5">
                <CardTitle className="text-sm font-bold">Security &amp; Privacy</CardTitle>
                <p className="text-xs text-slate-500">Secure your sensitive business data</p>
              </div>
              {isProtectionEnabled ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                  <ShieldCheck className="h-3 w-3" /> Protection Active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200 px-2 py-0.5 rounded-full">
                  <ShieldOff className="h-3 w-3" /> Protection Disabled
                </span>
              )}
            </div>

            {/* Security PIN row */}
            <div className="flex items-center justify-between py-4 border-b border-slate-100">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-800">Security PIN</p>
                <p className="text-[11px] text-slate-400">Update or disable your 4-digit security PIN used to unlock metrics.</p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0 ml-4">
                {isProtectionEnabled ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-xs font-bold text-red-600 border-red-200 hover:bg-red-50"
                    onClick={() => setShowDisableModal(true)}
                  >
                    <ShieldOff className="h-3.5 w-3.5 mr-1" />
                    Disable Protection
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-xs font-bold text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                    onClick={() => { enableProtection(); setSaveMessage("PIN protection enabled."); setIsSaved(true); setTimeout(() => setIsSaved(false), 2500); }}
                  >
                    <ShieldCheck className="h-3.5 w-3.5 mr-1" />
                    Enable Protection
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="text-xs font-bold"
                  onClick={() => {
                    setShowChangePinForm((v) => !v);
                    setIsForgotPinMode(false);
                    setChangePinError("");
                  }}
                >
                  <KeyRound className="h-3.5 w-3.5 mr-1" />
                  {hasPin ? "Change PIN" : "Set Security PIN"}
                </Button>
              </div>
            </div>

            {/* Set / Change / Forgot PIN inline form */}
            {showChangePinForm && (
              <div className="pt-4 pb-2 space-y-3 max-w-sm">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-700">
                    {isForgotPinMode
                      ? "Reset Forgotten PIN"
                      : hasPin
                      ? "Change Security PIN"
                      : "Set Your 4-Digit Security PIN"}
                  </p>
                  {hasPin && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsForgotPinMode((v) => !v);
                        setChangePinError("");
                      }}
                      className="text-[11px] font-semibold text-blue-600 hover:underline"
                    >
                      {isForgotPinMode ? "Use Current PIN" : "Forgot PIN?"}
                    </button>
                  )}
                </div>
                {changePinError && (
                  <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded p-2">{changePinError}</p>
                )}
                {changePinSuccess && (
                  <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded p-2">PIN updated successfully!</p>
                )}
                {isForgotPinMode ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-600">Account Password</label>
                    <Input
                      type="password"
                      eyeToggle
                      placeholder="Enter your login password"
                      value={accountPasswordInput}
                      onChange={(e) => setAccountPasswordInput(e.target.value)}
                      className="h-10 text-sm"
                    />
                  </div>
                ) : hasPin ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-600">Current PIN</label>
                    <Input
                      type="password"
                      eyeToggle
                      maxLength={4}
                      placeholder="Current 4-digit PIN"
                      value={currentPinInput}
                      onChange={(e) => setCurrentPinInput(e.target.value.replace(/\D/g, ""))}
                      className="font-mono tracking-widest h-10 text-sm"
                    />
                  </div>
                ) : null}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">New PIN</label>
                  <Input
                    type="password"
                    eyeToggle
                    maxLength={4}
                    placeholder="New 4-digit PIN"
                    value={newPinInput}
                    onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, ""))}
                    className="font-mono tracking-widest h-10 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Confirm New PIN</label>
                  <Input
                    type="password"
                    eyeToggle
                    maxLength={4}
                    placeholder="Confirm new PIN"
                    value={confirmPinInput}
                    onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, ""))}
                    className="font-mono tracking-widest h-10 text-sm"
                  />
                </div>
                <div className="flex gap-2 pt-1">
                  <Button
                    size="sm"
                    className="text-xs font-bold"
                    isLoading={isResettingPin}
                    onClick={handleChangePin}
                  >
                    {isForgotPinMode ? "Reset PIN" : hasPin ? "Update PIN" : "Save PIN"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-xs"
                    onClick={() => { setShowChangePinForm(false); setChangePinError(""); setChangePinSuccess(false); setCurrentPinInput(""); setNewPinInput(""); setConfirmPinInput(""); }}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {/* ── Disable Protection confirmation modal ── */}
          {showDisableModal && (
            <ManagerPasscodeModal
              isOpen={showDisableModal}
              onClose={() => setShowDisableModal(false)}
              onSuccess={() => {
                disableProtection();
                setShowDisableModal(false);
                setSaveMessage("PIN protection has been disabled.");
                setIsSaved(true);
                setTimeout(() => setIsSaved(false), 2500);
              }}
              title="Confirm Disable Protection"
              description="Enter your current 4-digit PIN to disable financial protection across all staff views."
            />
          )}
        </TabsContent>

        {/* TAB 3: Branches */}
        <TabsContent value="branches" className="space-y-4">
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-bold">Store Branches</CardTitle>
                <p className="text-xs text-slate-500">Manage multiple store locations and point-of-sale registers.</p>
              </div>
              {canAddBranch ? (
                <Button size="sm" onClick={() => setIsAddBranchOpen(true)} className="gap-1 text-xs font-bold">
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Branch</span>
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled
                  title="Upgrade to Enterprise to add multiple branches"
                  className="gap-1.5 text-xs font-bold text-slate-500"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Enterprise Only</span>
                </Button>
              )}
            </div>

            {!canAddBranch && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center justify-between gap-2">
                <span>
                  Your current <strong>{currentTenant.plan}</strong> package includes 1 main branch. Upgrade to the <strong>Enterprise</strong> package to add and manage multiple branches.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {allBranches.map((branch) => (
                <div key={branch.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">{branch.name}</span>
                    {branch.isMain && (
                      <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full uppercase">
                        Main Flagship
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">{branch.address} ({branch.location})</p>
                  <p className="text-xs text-slate-400">Tel: {branch.phone}</p>
                </div>
              ))}
            </div>
          </Card>
        </TabsContent>

        {/* TAB 3: Tax and Currency */}
        <TabsContent value="tax" className="space-y-4">
          <Card className="p-6">
            <CardTitle className="text-sm font-bold mb-4">Tax Configuration and Currency</CardTitle>
            <form onSubmit={handleSaveTax} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Default Currency</label>
                  <Input value={tax.currency} onChange={(e) => setTax({ ...tax, currency: e.target.value })} required />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Standard VAT Rate (%)</label>
                  <Input
                    type="number"
                    value={tax.taxRate}
                    onChange={(e) => setTax({ ...tax, taxRate: Number(e.target.value) })}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">KRA Tax PIN / Number</label>
                  <Input
                    placeholder="e.g. P051239847Z"
                    value={tax.taxNumber}
                    onChange={(e) => setTax({ ...tax, taxNumber: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Expiry Reminder Window (Days)</label>
                  <Input
                    type="number"
                    min={1}
                    max={365}
                    value={tax.expiryWarningDays}
                    onChange={(e) => setTax({ ...tax, expiryWarningDays: Number(e.target.value) })}
                    required
                  />
                  <p className="text-[10px] text-slate-400">Warn before batches expire</p>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" className="font-bold text-xs">Update Tax Settings</Button>
              </div>
            </form>
          </Card>
        </TabsContent>

        {/* TAB 5: Subscription and Plan Limits */}
        <TabsContent value="subscription" className="space-y-6">
          {/* Active Subscription Status Banner */}
          <Card className="p-6 bg-slate-900 text-white space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-400">Current Subscription</span>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full capitalize ${
                    currentTenant.planStatus === 'trial' || currentTenant.plan === 'trial'
                      ? 'bg-blue-500/30 text-blue-200'
                      : currentTenant.planStatus === 'expired'
                      ? 'bg-red-500/30 text-red-300'
                      : 'bg-emerald-500/20 text-emerald-400'
                  }`}>
                    {currentTenant.planStatus === 'trial' || currentTenant.plan === 'trial'
                      ? `14-Day Trial (${currentTenant.daysRemainingInTrial ?? 14} days left)`
                      : currentTenant.planStatus}
                  </span>
                </div>
                <h3 className="text-2xl font-black uppercase tracking-tight">
                  {currentTenant.plan === 'trial' ? '14-Day Free Trial (Enterprise Access)' : `${currentTenant.plan} Plan`}
                </h3>
                {currentTenant.plan === 'trial' || currentTenant.planStatus === 'trial' ? (
                  <p className="text-xs text-blue-300">
                    You have complete unrestricted Enterprise access to all StoreGrid modules during your evaluation.
                  </p>
                ) : (
                  <p className="text-xs text-slate-400">Next renewal billing date: {currentTenant.nextBillingDate || 'Auto-renews monthly'}</p>
                )}
              </div>
            </div>

            {/* Dynamic Usage Meters */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-800 text-xs">
              <div className="space-y-1.5">
                <div className="flex justify-between text-slate-400">
                  <span>Staff Seats</span>
                  <span className="text-white font-bold">{currentTenant.staffCount || 1} / {currentTenant.plan === 'enterprise' ? 'Unlimited' : '10'}</span>
                </div>
                <Progress value={Math.min(100, Math.round(((currentTenant.staffCount || 1) / 10) * 100))} max={100} indicatorClassName="bg-blue-500" />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-slate-400">
                  <span>Products Catalog</span>
                  <span className="text-white font-bold">{currentTenant.productsCount || 0} / {currentTenant.plan === 'enterprise' ? 'Unlimited' : '5,000'}</span>
                </div>
                <Progress value={Math.min(100, Math.round(((currentTenant.productsCount || 0) / 5000) * 100))} max={100} indicatorClassName="bg-emerald-500" />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-slate-400">
                  <span>Active Branches</span>
                  <span className="text-white font-bold">
                    {allBranches.length || 1} / {currentTenant.plan === 'enterprise' ? 'Unlimited' : currentTenant.plan === 'trial' ? '3' : '1'}
                  </span>
                </div>
                <Progress
                  value={Math.min(
                    100,
                    Math.round(((allBranches.length || 1) / (currentTenant.plan === 'enterprise' ? 10 : currentTenant.plan === 'trial' ? 3 : 1)) * 100)
                  )}
                  max={100}
                  indicatorClassName="bg-purple-500"
                />
              </div>
            </div>
          </Card>

          {/* Pricing Tiers Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {plans.map((plan) => (
              <Card
                key={plan.id}
                className={`p-6 flex flex-col justify-between ${
                  plan.id === currentTenant.plan ? "ring-2 ring-blue-600 bg-blue-50/20" : ""
                }`}
              >
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <h4 className="text-base font-bold text-slate-900">{plan.name}</h4>
                    {plan.id === currentTenant.plan && (
                      <span className="text-[10px] font-bold bg-blue-600 text-white px-2 py-0.5 rounded-full">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-2xl font-black font-mono text-slate-950">
                    {plan.price === 0 ? "KES 0 (Free)" : `${formatKES(plan.price)}/mo`}
                  </p>
                  <p className="text-xs text-slate-500">{plan.description}</p>
                  <div className="space-y-1.5 pt-2 text-xs text-slate-600">
                    {plan.features.map((f, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                        <span>{f}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-6">
                  <Button
                    onClick={() => handleSwitchPlan(plan)}
                    variant={plan.id === currentTenant.plan ? "secondary" : "default"}
                    disabled={plan.id === currentTenant.plan || isSwitchingPlan || (plan.id === "trial" && currentTenant.plan !== "trial")}
                    className="w-full text-xs font-bold"
                  >
                    {plan.id === currentTenant.plan
                      ? "Current Active Plan"
                      : plan.id === "trial"
                      ? "Trial (One-time)"
                      : "Activate " + plan.name}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Add Branch Modal (Enterprise / Trial only) */}
      <Dialog open={isAddBranchOpen} onOpenChange={setIsAddBranchOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Add Store Branch</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateBranch} className="space-y-3 py-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Branch Name</label>
              <Input
                placeholder="e.g. Westlands Branch"
                value={newBranch.name}
                onChange={(e) => setNewBranch({ ...newBranch, name: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Location / City</label>
              <Input
                placeholder="e.g. Nairobi"
                value={newBranch.location}
                onChange={(e) => setNewBranch({ ...newBranch, location: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Street Address</label>
              <Input
                placeholder="e.g. Sarit Centre, 2nd Floor"
                value={newBranch.address}
                onChange={(e) => setNewBranch({ ...newBranch, address: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Phone</label>
              <Input
                placeholder="e.g. +2547..."
                value={newBranch.phone}
                onChange={(e) => setNewBranch({ ...newBranch, phone: e.target.value })}
              />
            </div>
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsAddBranchOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={isAddingBranch} className="font-bold">
                Create Branch
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

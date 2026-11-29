import React from "react";
import { useTenant } from "@/contexts/TenantContext";
import { useAuth } from "@/contexts/AuthContext";
import { Lock, AlertTriangle, LogOut } from "lucide-react";

const ADMIN_WHATSAPP = "254743849304";

export const SubscriptionExpiredScreen: React.FC = () => {
  const { currentTenant } = useTenant();
  const { logout } = useAuth();

  const businessName = currentTenant?.name || "My Business";
  const businessId = currentTenant?.id || "";
  const isPaidPlan = currentTenant?.plan && currentTenant.plan !== "trial";
  const expiryDateRaw = isPaidPlan ? currentTenant?.subscriptionEndsAt : currentTenant?.trialEndsAt;
  const expiryDate = expiryDateRaw
    ? new Date(expiryDateRaw).toLocaleDateString("en-KE", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "recently";

  const waMessage = encodeURIComponent(
    isPaidPlan
      ? `Hello StoreGrid Support,\n\nMy ${currentTenant.plan} subscription has ended and I would like to renew/reactivate my account to continue using the platform.\n\nBusiness Details:\n• Business Name: ${businessName}\n• Account ID: ${businessId}\n• Current Plan: ${currentTenant.plan}\n• Expired On: ${expiryDate}\n\nPlease assist me with renewing my Growth Plan (KES 2,500/month) or Enterprise Plan (KES 6,500/month).\n\nThank you.`
      : `Hello StoreGrid Support,\n\nMy 14-day free trial has ended and I would like to activate a paid subscription to continue using the platform.\n\nBusiness Details:\n• Business Name: ${businessName}\n• Account ID: ${businessId}\n• Trial Ended: ${expiryDate}\n\nPlease assist me in activating either the Growth Plan (KES 2,500/month) or Enterprise Plan (KES 6,500/month).\n\nThank you.`
  );
  const waUrl = `https://wa.me/${ADMIN_WHATSAPP}?text=${waMessage}`;

  return (
    <div className="max-w-md w-full bg-white rounded-3xl border border-amber-200 shadow-2xl overflow-hidden">
        {/* Top accent stripe */}
        <div className="bg-gradient-to-r from-amber-400 via-orange-500 to-red-600 h-2 w-full" />

        <div className="p-8 space-y-6 text-center">
          {/* Lock icon */}
          <div className="h-20 w-20 mx-auto rounded-3xl bg-amber-50 border-2 border-amber-200 flex items-center justify-center shadow-inner">
            <Lock className="h-10 w-10 text-amber-600" />
          </div>

          {/* Badge */}
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-100 text-red-800 text-[11px] font-bold uppercase tracking-wider">
              <AlertTriangle className="h-3.5 w-3.5" />
              {isPaidPlan ? "Subscription Expired" : "Trial Period Concluded"}
            </span>
          </div>

          {/* Title */}
          <div className="space-y-2">
            <h2 className="text-2xl font-black text-slate-900 tracking-tight leading-tight">
              {isPaidPlan ? "Your Subscription Has Ended" : "Your 14-Day Free Trial Has Ended"}
            </h2>
            <p className="text-sm text-slate-500 leading-relaxed">
              {isPaidPlan ? "Your subscription for " : "Your trial for "}
              <span className="font-semibold text-slate-700">{businessName}</span>{" "}
              ended on {expiryDate}. Your store data is completely safe — contact our admin on WhatsApp to activate a paid plan and resume operations.
            </p>
          </div>

          {/* Plan hint */}
          <div className="bg-slate-50 rounded-2xl border border-slate-100 p-4 text-left space-y-2.5">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Available Plans
            </p>
            <div className="flex justify-between items-center text-sm">
              <span className="text-slate-700">🚀 Growth Plan</span>
              <span className="font-black text-slate-900">KES 2,500 / mo</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-slate-700">🏢 Enterprise Plan</span>
              <span className="font-black text-slate-900">KES 6,500 / mo</span>
            </div>
          </div>

          {/* WhatsApp CTA */}
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-3 w-full bg-[#25D366] hover:bg-[#1ebe5d] active:scale-[0.98] text-white font-bold text-sm py-4 rounded-2xl transition-all duration-200 shadow-lg hover:shadow-xl"
          >
            <svg
              className="h-5 w-5 fill-current shrink-0"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path d="M17.472 14.382c-.301-.15-1.78-.879-2.056-.98-.276-.1-.477-.15-.678.15-.2.301-.778.98-.954 1.181-.176.2-.352.226-.653.075-.301-.15-1.272-.469-2.423-1.496-.896-.799-1.501-1.787-1.677-2.088-.176-.301-.019-.464.132-.614.136-.135.301-.352.452-.528.15-.176.2-.301.301-.502.101-.201.05-.377-.025-.528-.075-.15-.678-1.633-.929-2.236-.245-.588-.494-.508-.678-.518-.176-.01-.377-.01-.578-.01-.201 0-.528.075-.804.377-.276.301-1.055 1.03-1.055 2.512 0 1.482 1.08 2.912 1.23 3.113.15.201 2.125 3.245 5.148 4.551.719.311 1.28.497 1.718.636.722.23 1.379.197 1.898.12.578-.087 1.78-.728 2.031-1.431.251-.703.251-1.305.176-1.431-.076-.126-.277-.201-.578-.352zm-5.452 7.618c-2.181 0-4.218-.621-5.945-1.698l-.426-.254-4.423 1.16 1.18-4.312-.278-.442c-1.181-1.879-1.808-4.062-1.808-6.302 0-6.627 5.373-12 12-12s12 5.373 12 12-5.373 12-12 12zm0-22c-5.523 0-10 4.477-10 10 0 1.942.557 3.754 1.517 5.289l-1.517 5.545 5.688-1.492c1.478.887 3.208 1.398 5.062 1.398 5.523 0 10-4.477 10-10s-4.477-10-10-10z" />
            </svg>
            <span>Contact Admin on WhatsApp to Activate</span>
          </a>

          {/* Sign out link */}
          <button
            onClick={logout}
            className="flex items-center justify-center gap-2 w-full text-xs text-slate-400 hover:text-slate-600 py-2 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out of {businessName}
          </button>
        </div>
      </div>
  );
};

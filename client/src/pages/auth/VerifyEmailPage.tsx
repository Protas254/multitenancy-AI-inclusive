import React from "react";
import Link from "@/components/ui/link";
import { Button } from "@/components/ui/button";
import { Mail, CheckCircle2, ArrowRight } from "lucide-react";

export default function VerifyEmailPage() {
  return (
    <div className="text-center space-y-6">
      <div className="flex h-16 w-16 mx-auto items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
        <CheckCircle2 className="h-8 w-8" />
      </div>

      <div className="space-y-2">
        <h1 className="text-2xl font-black tracking-tight text-slate-900">Email Confirmed</h1>
        <p className="text-xs text-slate-500 max-w-sm mx-auto">
          Your registered email address has been verified. You can now access your StoreGrid store dashboard.
        </p>
      </div>

      <div className="pt-2">
        <Link href="/dashboard">
          <Button className="w-full h-11 text-xs font-bold gap-1.5">
            <span>Continue to Dashboard</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>
    </div>
  );
}

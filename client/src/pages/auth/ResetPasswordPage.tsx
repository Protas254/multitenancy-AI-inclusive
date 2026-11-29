import React, { useState } from "react";
import Link from "@/components/ui/link";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Lock, CheckCircle2, AlertCircle } from "lucide-react";
import { authApi } from "@/lib/api/auth";

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const uid = searchParams.get("uid") || "";
  const token = searchParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!uid || !token) {
      setError("Invalid or expired password reset link. Please request a new link.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsLoading(true);
    try {
      await authApi.resetPassword({ uid, token, password });
      setIsSuccess(true);
    } catch (err: any) {
      setError(err.message || "Failed to reset password. The link may have expired.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-slate-900">Set new password</h1>
        <p className="text-xs text-slate-500 mt-1">
          Choose a secure new password for your business account.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isSuccess ? (
        <div className="p-6 bg-emerald-50 border border-emerald-100 rounded-2xl text-center space-y-3">
          <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">Password Updated</h3>
          <p className="text-xs text-slate-600">
            Your password has been reset successfully.
          </p>
          <div className="pt-2">
            <Link href="/login">
              <Button size="sm" className="text-xs">
                Log In Now
              </Button>
            </Link>
          </div>
        </div>
      ) : !uid || !token ? (
        <div className="p-6 bg-amber-50 border border-amber-200 rounded-2xl text-center space-y-3">
          <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">Missing Reset Token</h3>
          <p className="text-xs text-slate-600">
            This password reset link is invalid or incomplete. Please request a new link from the forgot password page.
          </p>
          <div className="pt-2">
            <Link href="/forgot-password">
              <Button size="sm" variant="outline" className="text-xs">
                Request Reset Link
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">New Password</label>
            <Input
              type="password"
              icon={<Lock className="h-4 w-4" />}
              eyeToggle
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Confirm New Password</label>
            <Input
              type="password"
              icon={<Lock className="h-4 w-4" />}
              eyeToggle
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>

          <Button type="submit" className="w-full h-11 text-xs font-bold" isLoading={isLoading}>
            Update Password
          </Button>
        </form>
      )}
    </div>
  );
}

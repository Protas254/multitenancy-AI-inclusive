import React, { useState } from "react";
import { useTenant } from "@/contexts/TenantContext";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Building2, Check, ChevronsUpDown, Plus, Store, GitBranch } from "lucide-react";

export const TenantSwitcher: React.FC<{ isCollapsed?: boolean }> = ({ isCollapsed = false }) => {
  const { tenants, currentTenant, currentBranch, allBranches, switchTenant, switchBranch, addBranch, isLoading } = useTenant();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [branchName, setBranchName] = useState("");
  const [branchLocation, setBranchLocation] = useState("Nairobi, Kenya");
  const [branchPhone, setBranchPhone] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchName.trim()) return;
    setIsCreating(true);
    setErrorMsg("");
    try {
      await addBranch({
        name: branchName.trim(),
        location: branchLocation.trim(),
        address: branchLocation.trim(),
        phone: branchPhone.trim(),
      });
      setIsAddModalOpen(false);
      setBranchName("");
      setBranchPhone("");
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to add branch. Check your plan branch limit.");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className={`w-full flex items-center justify-between rounded-xl p-2 transition-all hover:bg-slate-800/80 text-left ${
              isCollapsed ? "justify-center px-0" : ""
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 font-bold text-white shadow-xs">
                <Store className="h-5 w-5" />
              </div>
              {!isCollapsed && (
                <div className="min-w-0 flex-1">
                  {isLoading ? (
                    <div className="space-y-1.5">
                      <div className="h-2.5 w-28 rounded bg-slate-700 animate-pulse" />
                      <div className="h-2 w-16 rounded bg-slate-800 animate-pulse" />
                    </div>
                  ) : (
                    <>
                      <p className="truncate text-xs font-bold text-white tracking-tight leading-tight">
                        {currentTenant.name}
                      </p>
                      <p className="truncate text-[11px] text-slate-400">
                        {currentTenant.businessType}
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>
            {!isCollapsed && <ChevronsUpDown className="h-4 w-4 shrink-0 text-slate-400" />}
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent className="w-64 bg-slate-900 text-slate-100 border-slate-800 p-1.5 shadow-2xl" align="start">
          <DropdownMenuLabel className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-2 py-1">
            Branches ({currentTenant.name})
          </DropdownMenuLabel>
          <DropdownMenuSeparator className="bg-slate-800" />

          {allBranches.map((br) => (
            <DropdownMenuItem
              key={br.id}
              onClick={() => switchBranch(br.id)}
              className={`flex items-center justify-between px-2.5 py-2 rounded-lg cursor-pointer transition-colors ${
                br.id === currentBranch.id
                  ? "bg-blue-600/20 text-blue-400 font-semibold"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <div className="flex items-center gap-2.5 truncate">
                <div className="h-7 w-7 rounded-md bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-300">
                  <GitBranch className="h-3.5 w-3.5" />
                </div>
                <div className="truncate">
                  <p className="text-xs font-medium leading-none">{br.name}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">{br.location || "Main Location"}</p>
                </div>
              </div>
              {br.id === currentBranch.id && <Check className="h-4 w-4 text-blue-400 shrink-0" />}
            </DropdownMenuItem>
          ))}

          <DropdownMenuSeparator className="bg-slate-800" />
          <DropdownMenuItem
            onClick={() => {
              setErrorMsg("");
              setIsAddModalOpen(true);
            }}
            className="flex items-center gap-2 px-2.5 py-2 text-xs font-semibold text-blue-400 hover:bg-slate-800 hover:text-blue-300 cursor-pointer rounded-lg"
          >
            <Plus className="h-4 w-4" />
            <span>Add Branch</span>
          </DropdownMenuItem>

          {tenants.length > 1 && (
            <>
              <DropdownMenuSeparator className="bg-slate-800" />
              <DropdownMenuLabel className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-2 py-1">
                Switch Business
              </DropdownMenuLabel>
              {tenants.map((t) => (
                <DropdownMenuItem
                  key={t.id}
                  onClick={() => switchTenant(t.id)}
                  className={`flex items-center justify-between px-2.5 py-2 rounded-lg cursor-pointer transition-colors ${
                    t.id === currentTenant.id
                      ? "bg-blue-600/20 text-blue-400 font-semibold"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <div className="h-7 w-7 rounded-md bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-300">
                      <Building2 className="h-3.5 w-3.5" />
                    </div>
                    <div className="truncate">
                      <p className="text-xs font-medium leading-none">{t.name}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">{t.location}</p>
                    </div>
                  </div>
                  {t.id === currentTenant.id && <Check className="h-4 w-4 text-blue-400 shrink-0" />}
                </DropdownMenuItem>
              ))}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Add Branch Modal */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Add Branch under {currentTenant.name}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateBranch} className="space-y-4 py-2">
            {errorMsg && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 font-medium">
                {errorMsg}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Branch Name</label>
              <Input
                placeholder="e.g. Westlands Branch or Kilimani Outlet"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Location / City</label>
              <Input
                placeholder="e.g. Westlands, Nairobi"
                value={branchLocation}
                onChange={(e) => setBranchLocation(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Branch Phone (Optional)</label>
              <Input
                placeholder="e.g. +254 712 345 678"
                value={branchPhone}
                onChange={(e) => setBranchPhone(e.target.value)}
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsAddModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={isCreating}>
                Create Branch
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
};

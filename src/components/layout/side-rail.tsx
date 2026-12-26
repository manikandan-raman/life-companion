"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ArrowUpDown,
  Receipt,
  Wallet,
  PieChart,
  TrendingUp,
  TrendingDown,
  Tag,
  Settings,
  LogOut,
  ChevronRight,
  BarChart3,
  FileText,
  Search,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

const navItems = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/transactions", label: "Transactions", icon: ArrowUpDown },
  { href: "/budgets", label: "Budgets", icon: Receipt },
  { href: "/spending", label: "Spending", icon: BarChart3 },
  { href: "/reports", label: "Reports", icon: FileText },
  { href: "/accounts", label: "Accounts", icon: Wallet },
  { href: "/networth", label: "Net Worth", icon: PieChart },
  { href: "/assets", label: "Assets", icon: TrendingUp },
  { href: "/liabilities", label: "Liabilities", icon: TrendingDown },
  { href: "/categories", label: "Categories", icon: Tag },
  { href: "/settings", label: "Settings", icon: Settings },
];

interface SideRailProps {
  onOpenCommand?: () => void;
  onQuickAdd?: () => void;
}

export function SideRail({ onOpenCommand, onQuickAdd }: SideRailProps) {
  const pathname = usePathname();
  const { user, logout, isLoggingOut } = useAuth();

  const initials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "?";

  return (
    <aside className="hidden md:flex fixed left-0 top-0 bottom-0 w-64 flex-col bg-sidebar border-r border-sidebar-border">
      {/* Logo */}
      <div className="flex items-center gap-3 px-6 py-5">
        <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/10">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="w-5 h-5 text-primary"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M12 6v2" />
            <path d="M12 16v2" />
            <path d="M14.5 8H11a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9.5" />
          </svg>
        </div>
        <div>
          <h1 className="font-semibold text-sidebar-foreground">MK Digi</h1>
          <p className="text-xs text-muted-foreground">Personal Finance</p>
        </div>
      </div>

      {/* Quick actions */}
      {(onQuickAdd || onOpenCommand) && (
        <div className="px-3 pb-3 space-y-2">
          {onQuickAdd && (
            <Button
              type="button"
              size="sm"
              className="w-full justify-start gap-2"
              onClick={onQuickAdd}
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              Quick Add
            </Button>
          )}
          {onOpenCommand && (
            <button
              type="button"
              onClick={onOpenCommand}
              className="w-full flex items-center gap-2 rounded-lg border border-sidebar-border bg-sidebar-accent/40 px-2.5 py-1.5 text-xs text-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent/70 transition-colors"
            >
              <Search aria-hidden="true" className="h-3.5 w-3.5" />
              <span className="flex-1 text-left">Jump to...</span>
              <kbd className="rounded border border-sidebar-border bg-sidebar px-1 py-0.5 text-[10px] font-medium">
                ⌘K
              </kbd>
            </button>
          )}
        </div>
      )}

      <Separator className="bg-sidebar-border" />

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== "/" && pathname.startsWith(item.href));

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-150 active:scale-[0.98] group",
                isActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-primary transition-all duration-200 ease-out origin-center",
                  isActive ? "opacity-100 scale-y-100" : "opacity-0 scale-y-0"
                )}
              />
              <item.icon
                className={cn(
                  "h-5 w-5 transition-colors duration-150",
                  isActive ? "text-primary" : "text-sidebar-foreground/50 group-hover:text-sidebar-foreground/80"
                )}
              />
              <span className="font-medium text-sm">{item.label}</span>
              {isActive && (
                <ChevronRight className="h-4 w-4 ml-auto text-primary animate-drill-in" />
              )}
            </Link>
          );
        })}
      </nav>

      <Separator className="bg-sidebar-border" />

      {/* User section */}
      <div className="p-4">
        <div className="flex items-center gap-3 px-2 py-2">
          <Avatar className="h-9 w-9">
            <AvatarFallback className="bg-primary/10 text-primary text-sm">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate text-sidebar-foreground">
              {user?.name || "User"}
            </p>
            <p className="text-xs text-muted-foreground truncate">
              {user?.email || ""}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Sign out"
            title="Sign out"
            className="h-8 w-8 text-muted-foreground hover:text-destructive"
            onClick={() => logout()}
            disabled={isLoggingOut}
          >
            <LogOut aria-hidden="true" className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </aside>
  );
}

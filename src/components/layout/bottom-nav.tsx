"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Home,
  History,
  ReceiptIndianRupee,
  Wallet,
  Settings,
  Plus,
  MoreHorizontal,
  Scale,
  TrendingUp,
  TrendingDown,
  Tags,
  PieChart,
  FileChartColumn,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const moreLinks = [
  { href: "/accounts", label: "Accounts", icon: Wallet },
  { href: "/networth", label: "Net Worth", icon: Scale },
  { href: "/assets", label: "Assets", icon: TrendingUp },
  { href: "/liabilities", label: "Liabilities", icon: TrendingDown },
  { href: "/spending", label: "Spending", icon: PieChart },
  { href: "/reports", label: "Reports", icon: FileChartColumn },
  { href: "/categories", label: "Categories", icon: Tags },
  { href: "/settings", label: "Settings", icon: Settings },
];

interface BottomNavProps {
  onQuickAdd?: () => void;
  quickAddOpen?: boolean;
}

export function BottomNav({ onQuickAdd, quickAddOpen = false }: BottomNavProps) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  const isRouteActive = (href: string) =>
    pathname === href || (href !== "/" && pathname.startsWith(href));

  const isMoreActive = moreLinks.some((item) => isRouteActive(item.href));

  return (
    <>
      <div
        className="fixed left-0 right-0 z-50 md:hidden px-3 pointer-events-none bottom-2"
        style={{ marginBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <nav className="floating-glass-pill pointer-events-auto mx-auto max-w-[420px]">
          <div className="relative flex items-center justify-between py-1.5 px-1.5 gap-1">
            {/* Home */}
            <Link
              href="/"
              className={cn(
                "relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-2 rounded-xl transition-all duration-200 active:scale-95 flex-1 min-w-0",
                isRouteActive("/") ? "nav-item-active" : "hover:bg-foreground/5"
              )}
            >
              <Home
                key={isRouteActive("/") ? "home-active" : "home-idle"}
                className={cn(
                  "h-5 w-5",
                  isRouteActive("/")
                    ? "text-primary animate-nav-pop"
                    : "text-muted-foreground"
                )}
                strokeWidth={isRouteActive("/") ? 2.5 : 1.5}
              />
              <span
                className={cn(
                  "text-[9px] font-medium truncate",
                  isRouteActive("/") ? "text-primary" : "text-muted-foreground"
                )}
              >
                Home
              </span>
            </Link>

            {/* Transactions */}
            <Link
              href="/transactions"
              className={cn(
                "relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-2 rounded-xl transition-all duration-200 active:scale-95 flex-1 min-w-0",
                isRouteActive("/transactions")
                  ? "nav-item-active"
                  : "hover:bg-foreground/5"
              )}
            >
              <History
                key={isRouteActive("/transactions") ? "hist-active" : "hist-idle"}
                className={cn(
                  "h-5 w-5",
                  isRouteActive("/transactions")
                    ? "text-primary animate-nav-pop"
                    : "text-muted-foreground"
                )}
                strokeWidth={isRouteActive("/transactions") ? 2.5 : 1.5}
              />
              <span
                className={cn(
                  "text-[9px] font-medium truncate",
                  isRouteActive("/transactions")
                    ? "text-primary"
                    : "text-muted-foreground"
                )}
              >
                History
              </span>
            </Link>

            {/* Center Quick Add button */}
            <button
              type="button"
              aria-label="Quick add transaction"
              aria-expanded={quickAddOpen}
              onClick={onQuickAdd}
              className="fab-modern relative -mt-3 flex items-center justify-center h-12 w-12 rounded-full text-primary-foreground shrink-0 transition-transform duration-200 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Plus
                aria-hidden="true"
                className={cn(
                  "h-6 w-6 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
                  quickAddOpen && "rotate-45"
                )}
                strokeWidth={2.5}
              />
            </button>

            {/* Budgets */}
            <Link
              href="/budgets"
              className={cn(
                "relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-2 rounded-xl transition-all duration-200 active:scale-95 flex-1 min-w-0",
                isRouteActive("/budgets")
                  ? "nav-item-active"
                  : "hover:bg-foreground/5"
              )}
            >
              <ReceiptIndianRupee
                key={isRouteActive("/budgets") ? "bud-active" : "bud-idle"}
                className={cn(
                  "h-5 w-5",
                  isRouteActive("/budgets")
                    ? "text-primary animate-nav-pop"
                    : "text-muted-foreground"
                )}
                strokeWidth={isRouteActive("/budgets") ? 2.5 : 1.5}
              />
              <span
                className={cn(
                  "text-[9px] font-medium truncate",
                  isRouteActive("/budgets")
                    ? "text-primary"
                    : "text-muted-foreground"
                )}
              >
                Budgets
              </span>
            </Link>

            {/* More */}
            <button
              type="button"
              aria-label="More pages"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen(true)}
              className={cn(
                "relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-2 rounded-xl transition-all duration-200 active:scale-95 flex-1 min-w-0",
                isMoreActive ? "nav-item-active" : "hover:bg-foreground/5"
              )}
            >
              <MoreHorizontal
                key={isMoreActive ? "more-active" : "more-idle"}
                className={cn(
                  "h-5 w-5",
                  isMoreActive
                    ? "text-primary animate-nav-pop"
                    : "text-muted-foreground"
                )}
                strokeWidth={isMoreActive ? 2.5 : 1.5}
              />
              <span
                className={cn(
                  "text-[9px] font-medium truncate",
                  isMoreActive ? "text-primary" : "text-muted-foreground"
                )}
              >
                More
              </span>
            </button>
          </div>
        </nav>
      </div>

      {/* More Pages Sheet */}
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="rounded-t-3xl px-4 pb-6 pt-2"
          style={{
            paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 1.5rem)",
          }}
        >
          <div
            aria-hidden="true"
            className="mx-auto mt-1 mb-1 h-1.5 w-10 rounded-full bg-muted"
          />
          <SheetHeader className="px-0 pt-2 pb-3 text-left">
            <SheetTitle>More</SheetTitle>
            <SheetDescription className="sr-only">
              Navigate to additional MK Digi sections.
            </SheetDescription>
          </SheetHeader>
          <div className="grid grid-cols-2 gap-2.5 animate-list-stagger">
            {moreLinks.map((item) => {
              const active = isRouteActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl border p-3.5 transition-colors active:scale-[0.98]",
                    active
                      ? "border-primary/30 bg-primary/15 text-primary"
                      : "border-border bg-card hover:bg-secondary/60 text-foreground"
                  )}
                >
                  <item.icon className="h-5 w-5 shrink-0" />
                  <span className="text-sm font-medium">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

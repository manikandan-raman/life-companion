"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  LayoutDashboard,
  History,
  ReceiptIndianRupee,
  Wallet,
  Scale,
  TrendingUp,
  TrendingDown,
  Tags,
  Settings,
  FileChartColumn,
  PieChart,
  Plus,
  Sun,
  Moon,
  Eye,
  EyeOff,
  Search,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { usePrivacy } from "@/components/privacy-provider";
import { cn } from "@/lib/utils";

interface CommandItem {
  id: string;
  label: string;
  group: "Actions" | "Pages";
  keywords?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onQuickAdd: () => void;
}

export function CommandPalette({
  open,
  onOpenChange,
  onQuickAdd,
}: CommandPaletteProps) {
  const router = useRouter();
  const { setTheme, resolvedTheme } = useTheme();
  const { isHidden, togglePrivacy } = usePrivacy();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setQuery("");
      setActiveIndex(0);
    }
    onOpenChange(next);
  };

  const items = useMemo<CommandItem[]>(() => {
    const go = (href: string) => () => {
      handleOpenChange(false);
      router.push(href);
    };
    return [
      {
        id: "new-transaction",
        label: "New Transaction",
        group: "Actions",
        keywords: "add create log expense income",
        icon: Plus,
        onSelect: () => {
          handleOpenChange(false);
          onQuickAdd();
        },
      },
      {
        id: "toggle-privacy",
        label: isHidden ? "Show Amounts" : "Hide Amounts (Privacy Mode)",
        group: "Actions",
        keywords: "blur mask eye privacy secret",
        icon: isHidden ? Eye : EyeOff,
        onSelect: () => {
          togglePrivacy();
          handleOpenChange(false);
        },
      },
      {
        id: "toggle-theme",
        label:
          resolvedTheme === "dark"
            ? "Switch to Light Mode"
            : "Switch to Dark Mode",
        group: "Actions",
        keywords: "theme dark light appearance",
        icon: resolvedTheme === "dark" ? Sun : Moon,
        onSelect: () => {
          setTheme(resolvedTheme === "dark" ? "light" : "dark");
          handleOpenChange(false);
        },
      },
      { id: "dashboard", label: "Dashboard", group: "Pages", keywords: "home overview", icon: LayoutDashboard, onSelect: go("/") },
      { id: "transactions", label: "Transactions", group: "Pages", keywords: "history list", icon: History, onSelect: go("/transactions") },
      { id: "budgets", label: "Budgets", group: "Pages", keywords: "bills payments limits", icon: ReceiptIndianRupee, onSelect: go("/budgets") },
      { id: "spending", label: "Spending Breakdown", group: "Pages", keywords: "charts analytics", icon: PieChart, onSelect: go("/spending") },
      { id: "reports", label: "Reports", group: "Pages", keywords: "pdf export statement", icon: FileChartColumn, onSelect: go("/reports") },
      { id: "accounts", label: "Accounts", group: "Pages", keywords: "bank cash card wallet", icon: Wallet, onSelect: go("/accounts") },
      { id: "networth", label: "Net Worth", group: "Pages", keywords: "wealth", icon: Scale, onSelect: go("/networth") },
      { id: "assets", label: "Assets", group: "Pages", keywords: "investments fd mutual fund", icon: TrendingUp, onSelect: go("/assets") },
      { id: "liabilities", label: "Liabilities", group: "Pages", keywords: "loans emi debt", icon: TrendingDown, onSelect: go("/liabilities") },
      { id: "categories", label: "Categories", group: "Pages", keywords: "tags subcategories", icon: Tags, onSelect: go("/categories") },
      { id: "settings", label: "Settings", group: "Pages", keywords: "profile goals preferences", icon: Settings, onSelect: go("/settings") },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHidden, resolvedTheme, router, onQuickAdd, togglePrivacy, setTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.keywords?.toLowerCase().includes(q)
    );
  }, [items, query]);

  const safeIndex = Math.min(activeIndex, Math.max(0, filtered.length - 1));

  const handleListKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (filtered.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      filtered[safeIndex]?.onSelect();
    }
  };

  const groups: Array<"Actions" | "Pages"> = ["Actions", "Pages"];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="p-0 gap-0 overflow-hidden sm:max-w-md top-[22%] translate-y-0">
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <DialogDescription className="sr-only">
          Search pages or run quick actions.
        </DialogDescription>
        <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2.5">
          <Search aria-hidden="true" className="h-4 w-4 text-muted-foreground shrink-0" />
          <Input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleListKeyDown}
            placeholder="Jump to page or action..."
            className="border-0 shadow-none focus-visible:ring-0 px-0 h-8 bg-transparent"
          />
          <kbd className="hidden sm:inline-flex items-center rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
            ESC
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto p-2 space-y-2">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No matching pages or actions
            </p>
          ) : (
            groups.map((group) => {
              const groupItems = filtered.filter((i) => i.group === group);
              if (groupItems.length === 0) return null;
              return (
                <div key={group} className="space-y-0.5">
                  <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {group}
                  </p>
                  {groupItems.map((item) => {
                    const idx = filtered.indexOf(item);
                    const isActive = idx === safeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={item.onSelect}
                        className={cn(
                          "w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-left transition-colors",
                          isActive
                            ? "bg-accent text-accent-foreground"
                            : "text-foreground/80 hover:bg-accent/50"
                        )}
                      >
                        <item.icon className="h-4 w-4 text-muted-foreground shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useState, type ReactNode } from "react";
import { SideRail } from "@/components/layout/side-rail";
import { BottomNav } from "@/components/layout/bottom-nav";
import { QuickAddSheet } from "@/components/layout/quick-add-sheet";
import { CommandPalette } from "@/components/layout/command-palette";

interface DashboardChromeProps {
  children: ReactNode;
}

export function DashboardChrome({ children }: DashboardChromeProps) {
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop side rail */}
      <SideRail
        onOpenCommand={() => setCommandOpen(true)}
        onQuickAdd={() => setQuickAddOpen(true)}
      />

      {/* Main content */}
      <main className="md:pl-64 pb-28 md:pb-0">{children}</main>

      {/* Mobile bottom nav */}
      <BottomNav
        onQuickAdd={() => setQuickAddOpen(true)}
        quickAddOpen={quickAddOpen}
      />

      {/* Global Quick Add sheet */}
      <QuickAddSheet open={quickAddOpen} onOpenChange={setQuickAddOpen} />

      {/* Command Palette (⌘K / Ctrl+K) */}
      <CommandPalette
        open={commandOpen}
        onOpenChange={setCommandOpen}
        onQuickAdd={() => setQuickAddOpen(true)}
      />
    </div>
  );
}

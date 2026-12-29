import { Suspense } from "react";
import { BudgetsClient } from "@/components/budgets/budgets-client";
import { Skeleton } from "@/components/ui/skeleton";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Budgets | MK Digi",
  description: "Manage your monthly budget limits and payments",
};

function BudgetsSkeleton() {
  return (
    <div className="min-h-screen bg-background">
      <div className="h-16 border-b border-border" />
      <div className="px-4 py-5 md:px-6 space-y-5 max-w-6xl mx-auto">
        <Skeleton className="h-10 w-48 mx-auto lg:mx-0" />
        <Skeleton className="h-28 rounded-2xl" />
        <div className="flex gap-2 lg:hidden">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-8 w-24 rounded-full" />
          ))}
        </div>
        <div className="lg:grid lg:grid-cols-12 lg:gap-6 space-y-5 lg:space-y-0">
          <Skeleton className="h-64 rounded-2xl lg:col-span-7" />
          <Skeleton className="h-64 rounded-2xl lg:col-span-5" />
        </div>
      </div>
    </div>
  );
}

export default function BudgetsPage() {
  return (
    <Suspense fallback={<BudgetsSkeleton />}>
      <BudgetsClient />
    </Suspense>
  );
}

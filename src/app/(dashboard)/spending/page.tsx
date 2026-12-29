import { Suspense } from "react";
import type { Metadata } from "next";
import { SpendingClient } from "@/components/spending/spending-client";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Spending | MK Digi",
  description: "Detailed spending breakdown by category and subcategory",
};

function SpendingSkeleton() {
  return (
    <div className="min-h-screen bg-background">
      <div className="h-16 border-b border-border" />
      <div className="px-4 py-5 md:px-6 space-y-5 max-w-6xl mx-auto">
        <Skeleton className="h-10 w-48 mx-auto lg:mx-0" />
        <div className="lg:grid lg:grid-cols-12 lg:gap-6 space-y-5 lg:space-y-0">
          <Skeleton className="h-80 rounded-2xl lg:col-span-5" />
          <div className="space-y-2.5 lg:col-span-7">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-16 rounded-2xl" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SpendingPage() {
  return (
    <Suspense fallback={<SpendingSkeleton />}>
      <SpendingClient />
    </Suspense>
  );
}

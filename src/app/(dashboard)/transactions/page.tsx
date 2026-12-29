import { Suspense } from "react";
import { TransactionsClient } from "@/components/transactions/transactions-client";
import { Skeleton } from "@/components/ui/skeleton";

function TransactionsSkeleton() {
  return (
    <div className="min-h-screen bg-background">
      <div className="h-16 border-b border-border" />
      <div className="px-4 py-5 md:px-6 max-w-6xl mx-auto">
        <div className="lg:grid lg:grid-cols-12 lg:gap-6 space-y-4 lg:space-y-0">
          {/* Main Ledger Column */}
          <div className="lg:col-span-8 space-y-4">
            <Skeleton className="h-10 w-48 mx-auto lg:hidden" />
            <div className="flex gap-2">
              <Skeleton className="h-10 flex-1 rounded-xl" />
              <Skeleton className="h-10 w-10 rounded-xl lg:hidden" />
            </div>
            <div className="flex gap-2 overflow-hidden">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-8 w-20 rounded-full shrink-0" />
              ))}
            </div>
            <Skeleton className="h-12 rounded-xl lg:hidden" />
            <div className="space-y-5 pt-1">
              {[1, 2].map((i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-36 rounded-2xl" />
                </div>
              ))}
            </div>
          </div>

          {/* Desktop Right Rail */}
          <div className="hidden lg:block lg:col-span-4 space-y-4">
            <Skeleton className="h-48 rounded-2xl" />
            <Skeleton className="h-80 rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TransactionsPage() {
  return (
    <Suspense fallback={<TransactionsSkeleton />}>
      <TransactionsClient />
    </Suspense>
  );
}

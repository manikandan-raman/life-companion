"use client";

import { cn, formatCurrency } from "@/lib/utils";
import { DEFAULT_COLORS } from "@/lib/colors";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Home, CreditCard, Wallet, MoreVertical } from "lucide-react";
import type { Liability, LiabilityType } from "@/types";

const typeLabels: Record<LiabilityType, string> = {
  home_loan: "Home Loan",
  personal_loan: "Personal Loan",
  other: "Other Loan",
};

interface LiabilityCardProps {
  liability: Liability;
  onEdit?: () => void;
  onDelete?: () => void;
  onAddPayment?: () => void;
  className?: string;
}

export function LiabilityCard({
  liability,
  onEdit,
  onDelete,
  onAddPayment,
  className,
}: LiabilityCardProps) {
  const formatAmount = formatCurrency;

  const principalAmount = parseFloat(String(liability.principalAmount));
  const outstandingBalance = parseFloat(String(liability.outstandingBalance));
  const amountPaid = principalAmount - outstandingBalance;
  const progressPercentage = principalAmount > 0 
    ? Math.round((amountPaid / principalAmount) * 100) 
    : 0;

  const getIcon = () => {
    const iconColor = liability.color || DEFAULT_COLORS.liability;
    switch (liability.type as LiabilityType) {
      case "home_loan":
        return (
          <Home
            className="h-5 w-5"
            style={{ color: iconColor }}
          />
        );
      case "personal_loan":
        return (
          <Wallet
            className="h-5 w-5"
            style={{ color: iconColor }}
          />
        );
      default:
        return (
          <CreditCard
            className="h-5 w-5"
            style={{ color: iconColor }}
          />
        );
    }
  };

  return (
    <Card className={cn("border-border/50", className)}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div
              className="flex items-center justify-center w-10 h-10 rounded-xl"
              style={{ backgroundColor: `${liability.color}20` }}
            >
              {getIcon()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-medium">{liability.name}</h3>
                <Badge variant="secondary" className="text-xs py-0 h-5">
                  {liability.interestRate}% p.a.
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {typeLabels[liability.type as LiabilityType]}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-right">
              <p className="font-semibold text-lg text-red-500 privacy-blur tabular-nums">
                {formatAmount(outstandingBalance)}
              </p>
              {liability.emiAmount && (
                <p className="text-xs text-muted-foreground">
                  EMI:{" "}
                  <span className="privacy-blur tabular-nums">
                    {formatAmount(liability.emiAmount)}
                  </span>
                </p>
              )}
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={onAddPayment}>
                  Add Payment
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onEdit}>Edit</DropdownMenuItem>
                <DropdownMenuItem
                  onClick={onDelete}
                  className="text-destructive focus:text-destructive"
                >
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        
        {/* Progress Bar */}
        <div className="mt-4 space-y-2">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>
              Paid:{" "}
              <span className="privacy-blur tabular-nums">{formatAmount(amountPaid)}</span>
            </span>
            <span>
              Principal:{" "}
              <span className="privacy-blur tabular-nums">{formatAmount(principalAmount)}</span>
            </span>
          </div>
          <Progress value={progressPercentage} className="h-2" />
          <p className="text-xs text-center text-muted-foreground">
            {progressPercentage}% completed
          </p>
        </div>
      </CardContent>
    </Card>
  );
}


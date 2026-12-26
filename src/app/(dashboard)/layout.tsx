import { type ReactNode } from "react";
import { DashboardChrome } from "@/components/layout/dashboard-chrome";

interface DashboardLayoutProps {
  children: ReactNode;
}

export default function DashboardLayout({ children }: DashboardLayoutProps) {
  return <DashboardChrome>{children}</DashboardChrome>;
}

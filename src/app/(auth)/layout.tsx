import Image from "next/image";
import { type ReactNode } from "react";

interface AuthLayoutProps {
  children: ReactNode;
}

export default function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background px-4 py-8">
      {/* Background gradient effect */}
      <div className="fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-1/2 -right-1/4 w-96 h-96 bg-primary/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-1/2 -left-1/4 w-96 h-96 bg-primary/5 rounded-full blur-3xl" />
      </div>
      
      <div className="w-full max-w-md space-y-8">
        {/* Logo/Brand */}
        <div className="text-center space-y-2">
          <Image
            src="/icons/icon-192x192.png"
            alt="MK Digi"
            width={64}
            height={64}
            className="mx-auto mb-4 h-16 w-16 rounded-2xl"
          />
          <h1 className="font-display text-2xl font-bold tracking-tight">MK Digi</h1>
          <p className="text-muted-foreground text-sm">
            Take control of your finances
          </p>
        </div>

        {children}
      </div>
    </div>
  );
}


"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Moon,
  Sun,
  LogOut,
  User,
  Bell,
  Shield,
  HelpCircle,
  Info,
  Target,
  ChevronRight,
} from "lucide-react";
import { useTheme } from "next-themes";
import { Header } from "@/components/layout/header";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

export default function SettingsPage() {
  const { user, logout, isLoggingOut } = useAuth();
  const { setTheme, resolvedTheme } = useTheme();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const currentTheme = mounted ? resolvedTheme : "dark";

  const initials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "?";

  const menuItems = [
    {
      icon: Target,
      label: "Budget Goals",
      description: "Customize your 50/30/20 allocation",
      href: "/settings/budget-goals",
      active: true,
    },
    {
      icon: User,
      label: "Profile",
      description: "Manage your account details",
      href: null,
      active: false,
    },
    {
      icon: Bell,
      label: "Notifications",
      description: "Configure notification preferences",
      href: null,
      active: false,
    },
    {
      icon: Shield,
      label: "Privacy & Security",
      description: "Manage your privacy settings",
      href: null,
      active: false,
    },
    {
      icon: HelpCircle,
      label: "Help & Support",
      description: "Get help or send feedback",
      href: null,
      active: false,
    },
    {
      icon: Info,
      label: "About",
      description: "App version and information",
      href: null,
      active: false,
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Header title="Settings" />

      <div className="px-4 py-5 md:px-6 max-w-5xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Profile, Appearance & Sign Out */}
          <div className="lg:col-span-5 space-y-4">
            {/* Profile Card */}
            <section className="rounded-2xl bg-card border border-border p-5">
              <div className="flex items-center gap-4 min-w-0">
                <Avatar className="h-14 w-14 shrink-0 border border-border">
                  <AvatarFallback className="bg-primary/15 text-primary font-display text-lg font-bold">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold truncate">
                    {user?.name || "User"}
                  </h2>
                  <p className="text-sm text-muted-foreground truncate">
                    {user?.email || ""}
                  </p>
                </div>
              </div>
            </section>

            {/* Appearance Card */}
            <section className="rounded-2xl bg-card border border-border p-5 space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Appearance
              </h3>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-secondary shrink-0">
                    {currentTheme === "dark" ? (
                      <Moon className="h-4 w-4 text-primary" />
                    ) : (
                      <Sun className="h-4 w-4 text-warning" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-sm">Theme</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {currentTheme === "dark" ? "OLED Dark" : "Light"} mode
                    </p>
                  </div>
                </div>

                {/* D08 Segmented Theme Switch */}
                <div className="flex items-center rounded-full bg-secondary border border-border p-0.5 shrink-0">
                  <button
                    type="button"
                    aria-label="Light theme"
                    aria-pressed={currentTheme === "light"}
                    onClick={() => setTheme("light")}
                    className={cn(
                      "h-8 w-8 rounded-full flex items-center justify-center transition-colors",
                      currentTheme === "light"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Sun className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Dark theme"
                    aria-pressed={currentTheme === "dark"}
                    onClick={() => setTheme("dark")}
                    className={cn(
                      "h-8 w-8 rounded-full flex items-center justify-center transition-colors",
                      currentTheme === "dark"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Moon className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </section>

            {/* Sign Out */}
            <section className="rounded-2xl bg-card border border-destructive/25 p-4">
              <Button
                variant="destructive"
                className="w-full"
                onClick={() => logout()}
                disabled={isLoggingOut}
              >
                <LogOut className="h-4 w-4 mr-2" />
                {isLoggingOut ? "Signing out..." : "Sign Out"}
              </Button>
            </section>

            <p className="hidden lg:block text-center text-xs text-muted-foreground font-mono">
              MK Digi v1.0.0
            </p>
          </div>

          {/* RIGHT: Preferences List */}
          <section className="lg:col-span-7 rounded-2xl bg-card border border-border overflow-hidden divide-y divide-border">
            {menuItems.map((item) => {
              const inner = (
                <div
                  className={cn(
                    "w-full flex items-center gap-3.5 p-4 text-left transition-colors",
                    item.active
                      ? "hover:bg-secondary/60"
                      : "opacity-65 cursor-default"
                  )}
                >
                  <div
                    className={cn(
                      "flex items-center justify-center w-9 h-9 rounded-lg shrink-0",
                      item.active
                        ? "bg-primary/15 text-primary"
                        : "bg-secondary text-muted-foreground"
                    )}
                  >
                    <item.icon className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p
                      className={cn(
                        "font-medium text-sm truncate",
                        item.active && "text-foreground"
                      )}
                    >
                      {item.label}
                    </p>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">
                      {item.description}
                    </p>
                  </div>
                  {item.active ? (
                    <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                  ) : (
                    <Badge
                      variant="secondary"
                      className="text-[10px] px-1.5 py-0 h-4 shrink-0"
                    >
                      Soon
                    </Badge>
                  )}
                </div>
              );

              return item.href ? (
                <Link key={item.label} href={item.href} className="block">
                  {inner}
                </Link>
              ) : (
                <div key={item.label}>{inner}</div>
              );
            })}
          </section>

          <p className="lg:hidden text-center text-xs text-muted-foreground font-mono pt-1">
            MK Digi v1.0.0
          </p>
        </div>
      </div>
    </div>
  );
}

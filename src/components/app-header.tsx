"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Target } from "lucide-react";
import { signOut } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { cn, initials } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Company Pulse" },
  { href: "/my-objectives", label: "My objectives" },
];

export function AppHeader({ name, email }: { name: string | null; email: string }) {
  const pathname = usePathname();
  return (
    <header className="bg-background/80 sticky top-0 z-20 border-b backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 text-sm font-semibold">
          <span className="bg-primary text-primary-foreground grid size-7 place-items-center rounded-md">
            <Target className="size-4" />
          </span>
          <span className="hidden sm:inline">KPI Tracker</span>
        </Link>
        <nav className="flex items-center gap-1">
          {NAV.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm transition-colors",
                  active ? "bg-secondary font-medium" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <div className="hidden text-right text-xs leading-tight sm:block">
            <div className="font-medium">{name ?? email.split("@")[0]}</div>
            <div className="text-muted-foreground">{email}</div>
          </div>
          <span className="bg-secondary grid size-8 place-items-center rounded-full text-xs font-semibold">
            {initials(name ?? email)}
          </span>
          <form action={signOut}>
            <Button type="submit" variant="ghost" size="icon-sm" aria-label="Sign out" title="Sign out">
              <LogOut />
            </Button>
          </form>
        </div>
      </div>
    </header>
  );
}

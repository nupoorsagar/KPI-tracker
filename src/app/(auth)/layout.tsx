import { Target } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-svh items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center justify-center gap-2 text-sm font-semibold">
          <span className="bg-primary text-primary-foreground grid size-7 place-items-center rounded-md">
            <Target className="size-4" />
          </span>
          KPI Tracker
        </div>
        {children}
      </div>
    </main>
  );
}

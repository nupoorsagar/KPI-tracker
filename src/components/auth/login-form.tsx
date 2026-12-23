"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { signIn, type AuthState } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type LoginStatus = "confirmed" | "link_expired" | "confirm_failed";

const STATUS_STATE: Record<LoginStatus, NonNullable<AuthState>> = {
  confirmed: { message: "Your email is confirmed. Sign in to continue." },
  link_expired: {
    error: "That link has expired or was already used. If you've confirmed your email, just sign in.",
  },
  confirm_failed: { error: "We couldn't confirm your email from that link. Try signing in." },
};

export function LoginForm({ next, status }: { next: string; status?: LoginStatus }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(
    signIn,
    status ? STATUS_STATE[status] : undefined,
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Sign in</CardTitle>
        <CardDescription>Use your company email.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="grid gap-4">
          <input type="hidden" name="next" value={next} />
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
          </div>
          {state?.message && !state.error && (
            <p role="status" className="flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              <CheckCircle2 className="size-4 shrink-0" />
              {state.message}
            </p>
          )}
          {state?.error && (
            <p role="alert" className="text-destructive text-sm">
              {state.error}
            </p>
          )}
          <Button type="submit" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Sign in
          </Button>
          <p className="text-muted-foreground text-center text-sm">
            New here?{" "}
            <Link href="/signup" className="text-foreground underline underline-offset-4">
              Create an account
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}

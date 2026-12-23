"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { signUp, type AuthState } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ALLOWED_EMAIL_DOMAINS, isAllowedEmail } from "@/lib/constants";

export function SignupForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(signUp, undefined);
  const [email, setEmail] = useState("");

  const domainTyped = email.includes("@") && email.split("@")[1].includes(".");
  const domainBlocked = domainTyped && !isAllowedEmail(email);

  if (state?.message) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-6 text-center">
          <CheckCircle2 className="size-8 text-emerald-600" />
          <p className="text-sm">{state.message}</p>
          <Button asChild variant="outline" size="sm">
            <Link href="/login">Back to sign in</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Create your account</CardTitle>
        <CardDescription>
          Only {ALLOWED_EMAIL_DOMAINS.map((d) => `@${d}`).join(" and ")} addresses can sign up.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="fullName">Full name</Label>
            <Input id="fullName" name="fullName" autoComplete="name" required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="department">
              Department <span className="text-muted-foreground font-normal">(optional)</span>
            </Label>
            <Input id="department" name="department" placeholder="e.g. Engineering" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="email">Company email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={domainBlocked || undefined}
              aria-describedby="email-hint"
            />
            {domainBlocked && (
              <p id="email-hint" className="text-destructive text-xs">
                That domain isn&apos;t allowed. Use your company email.
              </p>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
          </div>
          {state?.error && (
            <p role="alert" className="text-destructive text-sm">
              {state.error}
            </p>
          )}
          <Button type="submit" disabled={pending || domainBlocked}>
            {pending && <Loader2 className="animate-spin" />}
            Create account
          </Button>
          <p className="text-muted-foreground text-center text-sm">
            Already have an account?{" "}
            <Link href="/login" className="text-foreground underline underline-offset-4">
              Sign in
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}

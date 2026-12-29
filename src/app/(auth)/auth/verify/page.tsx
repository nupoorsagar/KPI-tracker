import { MailCheck } from "lucide-react";
import { confirmEmail } from "@/actions/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmButton } from "./confirm-button";

export const metadata = { title: "Confirm your email · KPI Tracker" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string }>;
}) {
  const { token_hash: tokenHash, type } = await searchParams;

  return (
    <Card>
      <CardHeader className="items-center text-center">
        <span className="bg-secondary mb-2 grid size-10 place-items-center rounded-full">
          <MailCheck className="size-5" />
        </span>
        <CardTitle className="text-lg">Confirm your email</CardTitle>
        <CardDescription>
          One last step: confirm your address to finish setting up your KPI Tracker account.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {tokenHash ? (
          <form action={confirmEmail} className="grid">
            <input type="hidden" name="token_hash" value={tokenHash} />
            <input type="hidden" name="type" value={type ?? "email"} />
            <ConfirmButton />
          </form>
        ) : (
          <p className="text-muted-foreground text-center text-sm">
            This link is incomplete. Open the link from your email again, or sign in if you&apos;ve
            already confirmed.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

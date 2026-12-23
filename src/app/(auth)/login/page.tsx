import { LoginForm, type LoginStatus } from "@/components/auth/login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; status?: string }>;
}) {
  const { next, status } = await searchParams;
  return <LoginForm next={next ?? "/"} status={status as LoginStatus | undefined} />;
}

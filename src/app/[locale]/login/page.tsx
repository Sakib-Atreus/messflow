import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AuthShell } from "@/components/auth-shell";
import { btn, Card, Field } from "@/components/ui";
import { IconInput, PasswordInput } from "@/components/auth-inputs";
import { signIn } from "@/lib/actions/auth";
import { getSession } from "@/lib/mess";

export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { user } = await getSession();
  if (user) redirect({ href: "/dashboard", locale });
  const t = await getTranslations("auth");

  return (
    <AuthShell welcome>
      <Card title={t("login")} className="auth-card">
        <ActionForm action={signIn} reset={false}>
          <Field label={t("emailOrUsername")}>
            <IconInput icon="user" name="email" required autoComplete="username" autoCapitalize="none" />
          </Field>
          <Field label={t("password")}>
            <PasswordInput name="password" required autoComplete="current-password" />
          </Field>
          <SubmitButton className={`${btn.primary} w-full py-2.5`}>{t("login")}</SubmitButton>
        </ActionForm>
      </Card>
      <p className="text-center text-sm">
        {t("noAccount")}{" "}
        <Link href="/signup" className="inline-flex min-h-9 items-center rounded-lg px-1.5 font-semibold text-brand-700 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-950/50">
          {t("signup")}
        </Link>
      </p>
    </AuthShell>
  );
}

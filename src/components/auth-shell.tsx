import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { CheckCircle2 } from "lucide-react";
import { LangSwitch } from "./nav";
import { ThemeButton } from "./theme-toggle";
import { MealGreeting } from "./meal-greeting";
import { cn, Logo } from "./ui";

/**
 * Layout for login, sign-up, joining a mess and changing the password: a kitchen-themed background
 * (food doodles, green and turmeric glows). With `welcome` (login and sign-up) it also greets people by the
 * time of day, and on wide screens shows a welcome panel next to the form.
 */
export async function AuthShell({ children, welcome = false }: { children: ReactNode; welcome?: boolean }) {
  const t = await getTranslations();
  const header = (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-3">
        <Logo className="size-12" />
        <div>
          <div className="text-2xl font-bold tracking-tight text-brand-700 dark:text-brand-400">{t("app.name")}</div>
          <p className="text-sm text-slate-500">{t("app.tagline")}</p>
        </div>
      </div>
      <div className="flex items-center gap-1">
        <ThemeButton />
        <LangSwitch />
      </div>
    </div>
  );
  return (
    <div className="relative min-h-dvh overflow-hidden">
      {/* kitchen feel: slowly drifting food doodles (faded behind the form), a green glow on top, a warm turmeric glow below */}
      <div aria-hidden className="food-pattern pointer-events-none absolute inset-0" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-40 h-96 bg-gradient-to-b from-brand-200/60 to-transparent blur-3xl dark:from-brand-900/40" />
      <div aria-hidden className="pointer-events-none absolute -bottom-32 -right-24 size-96 rounded-full bg-amber-200/50 blur-3xl dark:bg-amber-500/10" />

      <main
        className={cn(
          "relative mx-auto flex min-h-dvh flex-col justify-center px-4 py-10",
          welcome ? "max-w-md lg:grid lg:max-w-6xl lg:grid-cols-[1.1fr_minmax(0,28rem)] lg:items-center lg:gap-20 lg:px-8" : "max-w-md",
        )}
      >
        {welcome && (
          // wide screens: a friendly welcome next to the form
          <section className="mf-rise hidden lg:block">
            <MealGreeting size="lg" />
            <h1 className="mt-10 text-5xl font-bold leading-[1.2] tracking-tight text-slate-900 dark:text-white">
              <span className="block">{t("welcome.headline1")}</span>
              <span className="block bg-gradient-to-r from-brand-600 to-brand-500 bg-clip-text text-transparent dark:from-brand-400 dark:to-brand-300">
                {t("welcome.headline2")}
              </span>
            </h1>
            <ul className="mt-8 space-y-3.5">
              {(["p1", "p2", "p3"] as const).map((k) => (
                <li key={k} className="flex items-center gap-3 text-lg text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className="size-5 shrink-0 text-brand-600 dark:text-brand-400" />
                  {t(`welcome.${k}`)}
                </li>
              ))}
            </ul>
            <div aria-hidden className="mt-10 flex gap-3 text-3xl">
              {["🍚", "🐟", "🥚", "🌶️", "🧅", "☕"].map((e, i) => (
                <span key={e} className="mf-bob grid size-14 place-items-center rounded-2xl bg-white/70 shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-900/60 dark:ring-slate-800" style={{ animationDelay: `${i * 0.35}s` }}>
                  {e}
                </span>
              ))}
            </div>
          </section>
        )}
        <div className="flex flex-col gap-6">
          {header}
          {welcome && (
            <div className="mf-rise lg:hidden">
              <MealGreeting />
            </div>
          )}
          <div className="mf-rise flex flex-col gap-6" style={{ animationDelay: "80ms" }}>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}

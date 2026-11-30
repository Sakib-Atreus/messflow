import { getLocale, getTranslations } from "next-intl/server";
import { UtensilsCrossed } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { fmtMoney } from "@/lib/format";
import { btn, cn } from "./ui";

/** Shown to a member whose meals were stopped because their meal money ran out: why, and how to get them back. */
export async function MealStopBanner({ owe }: { owe?: number | null }) {
  const t = await getTranslations("mealStop");
  const locale = await getLocale();
  return (
    <section
      data-meal-stop
      role="alert"
      className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-900 sm:flex-row sm:items-center dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
    >
      <div className="flex flex-1 items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-red-600 text-white">
          <UtensilsCrossed className="size-5" />
        </span>
        <div>
          <h2 className="font-semibold">{t("bannerTitle")}</h2>
          <p className="text-sm">{owe && owe > 0 ? t("bannerBody", { owe: fmtMoney(locale, owe) }) : t("bannerBodyNoAmount")}</p>
        </div>
      </div>
      <Link href="/deposits" className={cn(btn.primary, "bg-red-600 hover:bg-red-700 sm:shrink-0")}>
        {t("pay")}
      </Link>
    </section>
  );
}

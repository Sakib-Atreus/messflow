import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { FillAllTargets } from "@/components/fill-all-targets";
import { twMerge } from "tailwind-merge";
import { Avatar, inputClass } from "@/components/ui";
import { saveMealTargets } from "@/lib/actions/people";
import { fmtMoney, fmtNumber } from "@/lib/format";
import type { Member } from "@/lib/types";

/**
 * Members → "Meal targets": everyone's monthly meal target on one screen (fill all with the same amount in one tap,
 * then change anyone different), plus the "don't stop" tick. Empty = not on the payment schedule.
 */
export async function MealTargetsForm({ members, ruleOn, owes }: {
  members: Member[];
  /** is "stop meals when payments are late" on for this mess? */
  ruleOn: boolean;
  /** what each member still needs for the next deadline (member id → amount), when the rule is on */
  owes: Map<string, { amount: number; day: number }>;
}) {
  const t = await getTranslations("mealStop");
  const locale = await getLocale();
  return (
    <ActionForm action={saveMealTargets} reset={false}>
      {!ruleOn && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {t("targetsRuleOff")}{" "}
          <Link href="/settings" className="font-semibold underline underline-offset-2">{t("targetsTurnOn")}</Link>
        </p>
      )}
      <p className="text-sm text-slate-600 dark:text-slate-400">{t("targetsHelp")}</p>
      <FillAllTargets />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="py-2 pr-2 font-medium">{t("targetsMember")}</th>
              <th className="px-2 py-2 font-medium">{t("targetsAmount")}</th>
              <th className="py-2 pl-2 text-center font-medium">{t("targetsExempt")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {members.map((m) => {
              const owe = owes.get(m.id);
              return (
                <tr key={m.id} data-target-row={m.display_name}>
                  <td className="py-2 pr-2">
                    <div className="flex items-center gap-2">
                      <Avatar name={m.display_name} className="size-7" />
                      <div className="min-w-0">
                        <div className="truncate font-medium">{m.display_name}</div>
                        {owe && owe.amount > 0.5 && (
                          <div className="text-xs text-amber-700 dark:text-amber-400">{t("nextPay", { amount: fmtMoney(locale, owe.amount), day: fmtNumber(locale, owe.day) })}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-2">
                    <input
                      name={`target_${m.id}`}
                      type="number"
                      min={0}
                      step={50}
                      inputMode="numeric"
                      defaultValue={m.meal_target ?? ""}
                      placeholder={t("targetsNone")}
                      aria-label={`${t("targetsAmount")} - ${m.display_name}`}
                      className={twMerge(inputClass, "min-h-10 w-32 tabular-nums")}
                    />
                  </td>
                  <td className="py-2 pl-2 text-center">
                    <input
                      type="checkbox"
                      name={`exempt_${m.id}`}
                      defaultChecked={m.meal_stop_exempt}
                      aria-label={`${t("targetsExempt")} - ${m.display_name}`}
                      className="size-5 accent-brand-600"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <SubmitButton>{t("targetsSave")}</SubmitButton>
    </ActionForm>
  );
}

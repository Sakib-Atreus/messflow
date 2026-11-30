"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { fmtMoney } from "@/lib/format";
import { twMerge } from "tailwind-merge";
import { inputClass } from "./ui";

const QUICK = [3000, 3500, 4000];

/** "Same amount for everyone": fills every target box in the form, so only the different ones need changing. */
export function FillAllTargets() {
  const t = useTranslations("mealStop");
  const locale = useLocale();
  const box = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState("");
  const fill = (v: string) => {
    const form = box.current?.closest("form");
    form?.querySelectorAll<HTMLInputElement>('input[name^="target_"]').forEach((input) => {
      input.value = v;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  return (
    <div ref={box} className="flex flex-wrap items-end gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
      <label className="block space-y-1">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{t("targetsSameForAll")}</span>
        <input
          type="number"
          min={0}
          step={50}
          inputMode="numeric"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="3000"
          aria-label={t("targetsSameForAll")}
          className={twMerge(inputClass, "min-h-10 w-28 tabular-nums")}
        />
      </label>
      <button type="button" disabled={!value} onClick={() => fill(value)} className="min-h-10 rounded-xl bg-brand-600 px-4 text-sm font-medium text-white transition hover:bg-brand-700 disabled:opacity-50">
        {t("targetsApplyAll")}
      </button>
      <div className="flex flex-wrap gap-1.5">
        {QUICK.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => {
              setValue(String(q));
              fill(String(q));
            }}
            className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium tabular-nums transition hover:border-brand-500 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:hover:text-brand-400"
          >
            {fmtMoney(locale, q)}
          </button>
        ))}
      </div>
    </div>
  );
}

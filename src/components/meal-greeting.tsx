"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { cn } from "./ui";

/** Parts of the day by the hour in Bangladesh, each with its own food. */
const SLOTS = [
  { key: "night", from: 0, emoji: "🌙" },
  { key: "morning", from: 5, emoji: "🍳" },
  { key: "lunch", from: 11, emoji: "🍛" },
  { key: "afternoon", from: 15, emoji: "☕" },
  { key: "dinner", from: 18, emoji: "🍲" },
  { key: "night", from: 22, emoji: "🌙" },
] as const;

const hourInBangladesh = () => Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Dhaka" }).format(new Date()));

// re-check once a minute, so a page left open moves from "lunch" to "afternoon" by itself
const subscribe = (onChange: () => void) => {
  const id = setInterval(onChange, 60_000);
  return () => clearInterval(id);
};

/**
 * "Good morning! Had breakfast?" / "Lunch time" / "Evening tea" / "Dinner time" / "Good night", by the time in
 * Bangladesh, with steam rising over the dish. The login page is built ahead of time, so the greeting is chosen
 * in the browser; until then the same space is kept empty so nothing jumps.
 */
export function MealGreeting({ size = "sm" }: { size?: "sm" | "lg" }) {
  const t = useTranslations("welcome");
  const hour = useSyncExternalStore(subscribe, hourInBangladesh, () => -1);
  const slot = hour < 0 ? null : [...SLOTS].reverse().find((s) => hour >= s.from)!;
  const steam = slot && slot.key !== "night";
  const lg = size === "lg";
  return (
    <div data-greeting={slot?.key ?? ""} className={cn("flex items-center gap-3", lg && "gap-4", !slot && "invisible")} aria-live="polite">
      <span className={cn("auth-tile relative grid shrink-0 place-items-center rounded-2xl bg-white/80 shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-900/70 dark:ring-slate-800", lg ? "size-16 text-4xl" : "size-12 text-2xl")}>
        {steam && (
          <span aria-hidden className="mf-steam absolute -top-3 left-1/2 flex -translate-x-1/2 gap-1">
            <span /> <span /> <span />
          </span>
        )}
        <span aria-hidden>{slot?.emoji ?? "🍛"}</span>
      </span>
      <div className="min-w-0">
        <p className={cn("font-bold tracking-tight text-slate-900 dark:text-white", lg ? "text-3xl" : "text-lg")}>{t(`${slot?.key ?? "lunch"}.title`)}</p>
        <p className={cn("text-slate-600 dark:text-slate-400", lg ? "text-base" : "text-sm")}>{t(`${slot?.key ?? "lunch"}.sub`)}</p>
      </div>
    </div>
  );
}

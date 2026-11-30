"use client";

import { useState, type InputHTMLAttributes } from "react";
import { useTranslations } from "next-intl";
import { Eye, EyeOff, KeyRound, LockKeyhole, Mail, Phone, UserRound } from "lucide-react";
import { cn, inputClass } from "./ui";

const ICONS = { user: UserRound, mail: Mail, phone: Phone, lock: LockKeyhole, key: KeyRound } as const;

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { icon: keyof typeof ICONS; type?: string };

/** A text box with a small icon on the left (login and sign-up forms). */
export function IconInput({ icon, className, ...props }: InputProps) {
  const Icon = ICONS[icon];
  return (
    <span className="relative block">
      <Icon aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-slate-400" />
      <input {...props} className={cn(inputClass, "pl-10", className)} />
    </span>
  );
}

/** Password box with a lock icon and a button to show or hide what was typed (easy to mistype on a small phone). */
export function PasswordInput({ className, icon = "lock", ...props }: Omit<InputProps, "icon"> & { icon?: keyof typeof ICONS }) {
  const t = useTranslations("auth");
  const [shown, setShown] = useState(false);
  const Icon = ICONS[icon];
  return (
    <span className="relative block">
      <Icon aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-slate-400" />
      <input {...props} type={shown ? "text" : "password"} className={cn(inputClass, "px-10", className)} />
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? t("hidePassword") : t("showPassword")}
        aria-pressed={shown}
        title={shown ? t("hidePassword") : t("showPassword")}
        className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
      >
        {shown ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
      </button>
    </span>
  );
}

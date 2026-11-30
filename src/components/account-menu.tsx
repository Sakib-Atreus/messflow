"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, KeyRound, LogOut, ReceiptText, Settings, ShieldCheck, UserRound } from "lucide-react";
import { twMerge } from "tailwind-merge";
import { Link } from "@/i18n/navigation";
import { signOut } from "@/lib/actions/auth";
import { Avatar, cn } from "./ui";

/**
 * The avatar in the header opens this menu (phones and computers): who you are (name, role, mess, login),
 * quick links (profile, your bill, password, settings, admin) and a clear "Sign out". On phones it opens as
 * a full-width panel under the header. Closes on a tap outside, Esc, or choosing an item.
 */
export function AccountMenu({ name, avatar, role, messName, login, billHref, showSettings, showAdmin }: {
  name: string;
  avatar: string | null;
  role: string;
  messName: string;
  /** what they type to log in (username or email) */
  login: string | null;
  /** their own bill page, when they're a real member of this mess */
  billHref: string | null;
  showSettings: boolean;
  showAdmin: boolean;
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800";
  const close = () => setOpen(false);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={t("account.menu")}
        className={cn(
          "flex items-center gap-2 rounded-full p-0.5 transition hover:bg-slate-100 md:rounded-xl md:py-1 md:pl-1 md:pr-2 dark:hover:bg-slate-800",
          open && "bg-slate-100 dark:bg-slate-800",
        )}
      >
        <Avatar name={name} src={avatar} className="size-8" />
        <span className="hidden text-left leading-tight md:block">
          <span className="block max-w-32 truncate text-sm font-medium">{name}</span>
          <span className="block text-xs text-slate-500">{role}</span>
        </span>
        <ChevronDown className={cn("hidden size-4 text-slate-400 transition md:block", open && "rotate-180")} />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={t("account.menu")}
          className="fixed inset-x-2 top-[4.25rem] z-30 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-72 dark:border-slate-700 dark:bg-slate-900"
        >
          {/* who you are */}
          <div className="flex items-center gap-3 px-2 pb-3 pt-2">
            <Avatar name={name} src={avatar} className="size-12 text-base" />
            <div className="min-w-0">
              <div className="truncate font-semibold">{name}</div>
              <div className="truncate text-xs text-slate-500">{role} · {messName}</div>
              {login && <div className="truncate font-mono text-xs text-slate-500">{t("account.login", { login })}</div>}
            </div>
          </div>
          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
          <Link href="/profile" role="menuitem" className={item} onClick={close}>
            <UserRound className="size-[18px] text-slate-400" /> {t("nav.profile")}
          </Link>
          {billHref && (
            <Link href={billHref} role="menuitem" className={item} onClick={close}>
              <ReceiptText className="size-[18px] text-slate-400" /> {t("account.myBill")}
            </Link>
          )}
          <Link href="/change-password" role="menuitem" className={item} onClick={close}>
            <KeyRound className="size-[18px] text-slate-400" /> {t("profile.changePassword")}
          </Link>
          {showSettings && (
            <Link href="/settings" role="menuitem" className={item} onClick={close}>
              <Settings className="size-[18px] text-slate-400" /> {t("nav.settings")}
            </Link>
          )}
          {showAdmin && (
            <Link href="/admin" role="menuitem" className={item} onClick={close}>
              <ShieldCheck className="size-[18px] text-slate-400" /> {t("nav.admin")}
            </Link>
          )}
          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
          <form action={signOut}>
            <button type="submit" role="menuitem" className={twMerge(item, "text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40")}>
              <LogOut className="size-[18px]" /> {t("nav.signOut")}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

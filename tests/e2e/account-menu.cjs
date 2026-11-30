// Account menu (tap your avatar): who you are, quick links and Sign out, on phones and computers; the Profile
// page's Account card also signs out. Members don't see Settings; the manager does.
const { chromium } = require("playwright");
const { createClient } = require("@supabase/supabase-js");
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const BASE = process.env.E2E_BASE_URL || "http://localhost:3300", tag = Date.now() % 100000;
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n}${x ? "  - " + x : ""}`); };

(async () => {
  const month = new Date(Date.now() + 6 * 36e5).toISOString().slice(0, 8) + "01";
  const users = [];
  const mk = async (n) => { const id = (await admin.auth.admin.createUser({ email: `zz.${n}.${tag}@users.messflow.app`, password: "verify-123", email_confirm: true, user_metadata: { full_name: n } })).data.user.id; users.push(id); return id; };
  const R = await mk("rahim"), K = await mk("karim");
  const { data: mess } = await admin.from("messes").insert({ name: `ZZ Acct ${tag}`, created_by: R }).select("id").single();
  await admin.from("mess_members").insert({ mess_id: mess.id, joined_on: month, claim_code: null, user_id: R, display_name: "Rahim", role: "manager" });
  const { data: km } = await admin.from("mess_members").insert({ mess_id: mess.id, joined_on: month, claim_code: null, user_id: K, display_name: "Karim", role: "member" }).select("id").single();
  const b = await chromium.launch();
  const errs = [];
  const login = async (who, width, lang = "en") => {
    const ctx = await b.newContext({ viewport: { width, height: 844 } }); const p = await ctx.newPage();
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(`${BASE}/${lang}/login`, { waitUntil: "networkidle" });
    await p.fill('input[name="email"]', `zz.${who}.${tag}`); await p.fill('input[name="password"]', "verify-123");
    await p.click('button[type="submit"]'); await p.waitForURL((x) => !x.pathname.endsWith("/login"));
    await ctx.addCookies([{ name: "mf_mess", value: mess.id, url: BASE }]);
    await p.goto(`${BASE}/${lang}/dashboard`, { waitUntil: "networkidle" });
    return p;
  };
  try {
    // 1. phone: the avatar opens the menu
    const k = await login("karim", 390);
    const trigger = k.getByRole("button", { name: "Account menu" });
    ok("phone: avatar button in the header", (await trigger.count()) === 1 && (await trigger.isVisible()));
    await trigger.click();
    const menu = k.getByRole("menu");
    const mt = await menu.innerText();
    ok("menu shows name, role · mess and the login", mt.includes("Karim") && mt.includes(`Member · ZZ Acct ${tag}`) && mt.includes(`Login: zz.karim.${tag}`), mt.replace(/\n/g, " | ").slice(0, 160));
    const items = await menu.getByRole("menuitem").allInnerTexts();
    ok("items: My profile, My bill, Change password, Sign out (no Settings for a member)", JSON.stringify(items.map((x) => x.trim())) === JSON.stringify(["My profile", "My bill", "Change password", "Sign out"]), JSON.stringify(items));
    const box = await menu.boundingBox();
    ok("phone: opens full width under the header", box && box.width >= 370 && box.y > 55, JSON.stringify(box));
    await k.screenshot({ path: `${process.env.SP}/account-menu-phone.png` });
    await k.keyboard.press("Escape");
    ok("Esc closes it", (await k.getByRole("menu").count()) === 0);
    await trigger.click(); await k.mouse.click(200, 700);
    ok("tapping outside closes it", (await k.getByRole("menu").count()) === 0);
    await trigger.click(); await k.getByRole("menuitem", { name: "My bill" }).click();
    await k.waitForURL(`**/en/members/${km.id}`);
    ok("'My bill' opens their own bill", k.url().endsWith(`/en/members/${km.id}`));
    await trigger.click(); await k.getByRole("menuitem", { name: "Sign out" }).click();
    await k.waitForURL("**/en/login", { timeout: 15000 });
    ok("'Sign out' from the menu logs out", k.url().endsWith("/en/login"));
    await k.goto(BASE + "/en/dashboard", { waitUntil: "networkidle" });
    ok("…really signed out (dashboard sends to login)", k.url().includes("/en/login"));

    // 2. Profile page: Account card with the login and Sign out
    const k2 = await login("karim", 390);
    await k2.goto(BASE + "/en/profile", { waitUntil: "networkidle" });
    const card = k2.locator("section", { hasText: "You log in with" });
    ok("Profile: Account card shows the login and role", (await card.innerText()).includes(`zz.karim.${tag}`) && (await card.innerText()).includes("Member"));
    await card.getByRole("button", { name: "Sign out" }).click();
    await k2.waitForURL("**/en/login", { timeout: 15000 });
    ok("Profile → Sign out works", k2.url().endsWith("/en/login"));

    // 3. computer: name + role on the button; the manager also gets Settings; Bangla labels
    const r = await login("rahim", 1280);
    const rt = await r.getByRole("button", { name: "Account menu" }).innerText();
    ok("desktop: the button shows name and role", rt.includes("Rahim") && rt.includes("Manager"));
    await r.getByRole("button", { name: "Account menu" }).click();
    const ritems = (await r.getByRole("menu").getByRole("menuitem").allInnerTexts()).map((x) => x.trim());
    ok("manager menu includes Settings", ritems.includes("Settings") && ritems.at(-1) === "Sign out", JSON.stringify(ritems));
    await r.screenshot({ path: `${process.env.SP}/account-menu-desktop.png` });
    const bn = await login("rahim", 390, "bn");
    await bn.getByRole("button", { name: "অ্যাকাউন্ট মেনু" }).click();
    const bt = await bn.getByRole("menu").innerText();
    ok("Bangla: আমার বিল, লগইন:, ভূমিকা · মেস", bt.includes("আমার বিল") && bt.includes("লগইন:"), bt.replace(/\n/g, " | ").slice(0, 160));
    await bn.screenshot({ path: `${process.env.SP}/account-menu-phone-bn.png` });
    ok("no page errors", errs.length === 0, errs.join(" | "));
  } catch (e) { fail++; console.log("ERROR", e.message.split("\n")[0]); }
  finally {
    await b.close();
    await admin.from("messes").delete().eq("id", mess.id);
    for (const id of users) await admin.auth.admin.deleteUser(id);
    console.log(`cleaned up\n\n${pass} passed, ${fail} failed`);
  }
})();

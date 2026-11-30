// Login page: the time-of-day greeting (Bangladesh time), show/hide password, the desktop welcome panel,
// no motion for people who turn animations off, and logging in still works.
const { chromium } = require("playwright");
const { createClient } = require("@supabase/supabase-js");
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const BASE = process.env.E2E_BASE_URL || "http://localhost:3300", tag = Date.now() % 100000;
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n}${x ? "  - " + x : ""}`); };

(async () => {
  const U = (await admin.auth.admin.createUser({ email: `zz.karim.${tag}@users.messflow.app`, password: "verify-123", email_confirm: true, user_metadata: { full_name: "Karim" } })).data.user.id;
  const b = await chromium.launch();
  const errs = [];
  try {
    // 1. greeting by the hour in Bangladesh (UTC+6)
    const slots = [["08:00", "morning", "শুভ সকাল!"], ["13:00", "lunch", "দুপুরের খাবারের সময়"], ["16:30", "afternoon", "বিকেলের চা হয়ে যাক"], ["20:00", "dinner", "রাতের খাবারের সময়"], ["00:30", "night", "শুভ রাত্রি"]];
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errs.push(e.message));
    for (const [time, key, text] of slots) {
      await p.clock.setFixedTime(new Date(`2026-12-01T${time}:00+06:00`));
      await p.goto(BASE + "/bn/login", { waitUntil: "networkidle" });
      const g = p.locator("[data-greeting]:visible").first();
      await p.waitForFunction(() => [...document.querySelectorAll("[data-greeting]")].some((e) => e.getAttribute("data-greeting")));
      ok(`${time} in Bangladesh → ${key}: '${text}'`, (await g.getAttribute("data-greeting")) === key && (await g.innerText()).includes(text), await g.innerText());
    }
    await p.clock.setFixedTime(new Date("2026-12-01T13:00:00+06:00"));
    await p.goto(BASE + "/en/login", { waitUntil: "networkidle" });
    ok("English greeting at lunch: 'Lunch time'", (await p.locator("[data-greeting]:visible").first().innerText()).includes("Lunch time"));

    // 2. show / hide password
    await p.fill('input[name="password"]', "secret-123");
    ok("password is hidden at first", (await p.locator('input[name="password"]').getAttribute("type")) === "password");
    await p.getByRole("button", { name: "Show password" }).click();
    ok("👁 shows it", (await p.locator('input[name="password"]').getAttribute("type")) === "text" && (await p.locator('input[name="password"]').inputValue()) === "secret-123");
    await p.getByRole("button", { name: "Hide password" }).click();
    ok("…and hides it again", (await p.locator('input[name="password"]').getAttribute("type")) === "password");

    // 3. desktop: welcome panel next to the form; phones: no panel
    const d = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await d.goto(BASE + "/bn/login", { waitUntil: "networkidle" });
    ok("desktop shows the welcome panel with 3 points", (await d.locator("h1").innerText()).replace(/\s+/g, " ").includes("মিল, বাজার, বিল সব এক অ্যাপে") && (await d.getByText("খালার জন্য আলাদা সহজ পেজ").isVisible()));
    ok("phones don't show the panel", !(await p.getByText("all in one app").isVisible()));

    // 4. people who turn animations off: nothing moves
    const r = await (await b.newContext({ reducedMotion: "reduce" })).newPage();
    await r.goto(BASE + "/bn/login", { waitUntil: "networkidle" });
    const anim = await r.evaluate(() => ["food-pattern", "mf-rise"].map((c) => getComputedStyle(document.querySelector("." + c)).animationName));
    ok("reduced motion: doodles and the form don't animate", anim.every((a) => a === "none"), anim.join(","));
    const anim2 = await d.evaluate(() => getComputedStyle(document.querySelector(".food-pattern")).animationName);
    ok("normal motion: the doodles drift slowly", anim2.startsWith("mf-drift"), anim2);

    // 5. logging in still works (eye button doesn't get in the way)
    const l = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await l.goto(BASE + "/en/login", { waitUntil: "networkidle" });
    await l.fill('input[name="email"]', `zz.karim.${tag}`); await l.fill('input[name="password"]', "verify-123");
    await l.getByRole("button", { name: "Show password" }).click();
    await l.locator('button[type="submit"]').click();
    await l.waitForURL((x) => !x.pathname.endsWith("/login"), { timeout: 30000 });
    ok("login works (with the password shown)", !l.url().endsWith("/login"), l.url());
    ok("no page errors", errs.length === 0, errs.join(" | "));
  } catch (e) { fail++; console.log("ERROR", e.message.split("\n")[0]); }
  finally {
    await b.close();
    await admin.auth.admin.deleteUser(U);
    console.log(`cleaned up\n\n${pass} passed, ${fail} failed`);
  }
})();

// Payment schedule → meals stop. The real 7 AM check (through the scheduled job) stops a member who hasn't paid
// what the last deadline asks (dues + their meal target), but not someone who paid, has no target, or is exempt.
// The member sees why; a partial payment isn't enough; paying the rest (approved) turns meals back on. Also:
// the manager's "Turn meals back on", the Settings schedule (with a clear error for wrong days) and the target.
const { chromium } = require("playwright");
const { createClient } = require("@supabase/supabase-js");
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const admin = createClient(URL_, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const BASE = process.env.E2E_BASE_URL || "http://localhost:3300", tag = Date.now() % 100000;
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n}${x ? "  - " + x : ""}`); };
const tk = (n) => "৳" + Number(n).toLocaleString("en-US");

(async () => {
  const now = new Date(Date.now() + 6 * 36e5);
  const today = now.toISOString().slice(0, 10), month = today.slice(0, 8) + "01", dom = now.getUTCDate();
  const tomorrow = new Date(Date.parse(today) + 864e5).toISOString().slice(0, 10);
  const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  // a schedule whose last deadline passed yesterday (or the default 20th late in the month)
  const full = dom >= 5 && dom <= 29 ? Math.min(dom - 1, 28) : 20;
  const plan = { pay_due_day: full - 3, pay_step1_day: full - 2, pay_step1_amount: 1000, pay_step2_day: full - 1, pay_step2_amount: 2000, pay_full_day: full };
  const users = [];
  const mk = async (n) => { const id = (await admin.auth.admin.createUser({ email: `zz.${n}.${tag}@users.messflow.app`, password: "verify-123", email_confirm: true, user_metadata: { full_name: n } })).data.user.id; users.push(id); return id; };
  const R = await mk("rahim"), K = await mk("karim");
  const { data: mess } = await admin.from("messes").insert({ name: `ZZ Pay ${tag}`, created_by: R, auto_stop_meals: true, ...plan }).select("id").single();
  const base = { mess_id: mess.id, joined_on: month, claim_code: null, default_lunch: true, default_dinner: true };
  const ins = async (row) => (await admin.from("mess_members").insert({ ...base, ...row }).select("id").single()).data.id;
  await ins({ user_id: R, display_name: "Rahim", role: "manager" });
  const mK = await ins({ user_id: K, display_name: "Karim", role: "member", meal_target: 3000 });
  const mP = await ins({ display_name: "Paid Polash", role: "member", meal_target: 3000 });
  const mN = await ins({ display_name: "No-target Nur", role: "member" });
  const mX = await ins({ display_name: "Exempt Xavier", role: "member", meal_target: 3000, meal_stop_exempt: true });
  // rent 4,000 → 800 each; Karim paid only his rent, Polash paid rent + his full target
  const mgr = createClient(URL_, KEY, { auth: { persistSession: false } });
  await mgr.auth.signInWithPassword({ email: `zz.rahim.${tag}@users.messflow.app`, password: "verify-123" });
  await mgr.rpc("add_fixed_cost", { p_mess: mess.id, p_month: today, p_category: "rent", p_title: "Rent", p_amount: 4000 });
  const dep = (member_id, amount, status = "approved", by = R) => ({ mess_id: mess.id, member_id, date: today, amount, method: "cash", status, created_by: by });
  await admin.from("deposits").insert([dep(mK, 800), dep(mP, 3800)]);
  await mgr.rpc("ensure_meals", { p_mess: mess.id });

  const b = await chromium.launch();
  const errs = [];
  const login = async (who, width = 1280) => {
    const ctx = await b.newContext({ viewport: { width, height: 900 } }); const p = await ctx.newPage();
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/en/login", { waitUntil: "networkidle" });
    await p.fill('input[name="email"]', `zz.${who}.${tag}`); await p.fill('input[name="password"]', "verify-123");
    await p.click('button[type="submit"]'); await p.waitForURL((x) => !x.pathname.endsWith("/login"));
    await ctx.addCookies([{ name: "mf_mess", value: mess.id, url: BASE }]);
    return p;
  };
  const stopped = async (id) => !!(await admin.from("mess_members").select("meals_stopped_at").eq("id", id).single()).data.meals_stopped_at;
  try {
    // 1. the 7 AM check through the real scheduled job
    if (minutes < 7 * 60 || dom < 5) {
      console.log("(before 7 AM or in the first days: stopping Karim directly instead of through the check)");
      await admin.rpc("stop_member_meals", { p_member: mK });
    } else {
      const res = await fetch(BASE + "/api/cron/notify", { method: "POST", headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
      ok("the scheduled job runs", res.status === 200, String(res.status));
      const { data: inbox } = await admin.from("notifications").select("user_id, title, body").in("user_id", [K, R]);
      const kMsg = (inbox ?? []).find((n) => n.user_id === K && /meals/i.test(n.title + n.body) || n.user_id === K && /মিল/.test(n.title));
      ok(`Karim is told, with the deadline (day ${full}) and the amount short`, !!kMsg && (kMsg.body.includes(String(full)) || kMsg.body.includes(String(full).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[d]))) && /3,000|৩,০০০/.test(kMsg.body), JSON.stringify(inbox?.filter((n) => n.user_id === K).map((n) => n.title + ": " + n.body)));
      ok("the manager is told too", (inbox ?? []).some((n) => n.user_id === R && /Karim/.test(n.title)));
    }
    ok("Karim (paid only rent, not his meal target) → meals stopped", await stopped(mK));
    ok("Polash (paid everything) → not stopped", !(await stopped(mP)));
    ok("Nur (no target) → never stopped", !(await stopped(mN)));
    ok("Xavier (exempt) → not stopped", !(await stopped(mX)));

    // 2. Karim sees why and how much; meal buttons locked; the server refuses
    const k = await login("karim", 390);
    await k.goto(BASE + "/en/dashboard", { waitUntil: "networkidle" });
    const banner = k.locator("[data-meal-stop]");
    const bt = await banner.innerText().catch(() => "");
    ok(`banner: 'Your meals are stopped - payment due', ${tk(3000)} due, Pay now`, bt.includes("payment due") && bt.includes(tk(3000)) && (await banner.getByRole("link", { name: "Pay now" }).count()) === 1, bt.replace(/\n/g, " | "));
    await k.screenshot({ path: `${process.env.SP}/pay-stop-member.png` });
    await k.goto(BASE + "/en/meals", { waitUntil: "networkidle" });
    const enabled = await k.locator("main button[aria-pressed]").evaluateAll((bs) => bs.filter((x) => !x.disabled).length);
    ok("his meal buttons are locked", enabled === 0, `${enabled} enabled`);
    const kc = createClient(URL_, KEY, { auth: { persistSession: false } });
    await kc.auth.signInWithPassword({ email: `zz.karim.${tag}@users.messflow.app`, password: "verify-123" });
    const { error: onErr } = await kc.rpc("set_meal", { p_member: mK, p_date: tomorrow, p_lunch: true });
    ok("…and the server refuses if he tries", /MEALS_STOPPED/.test(onErr?.message ?? ""), onErr?.message);

    // 3. pays 1,000 → approved → still short → stays stopped; pays the rest → meals back on
    const r = await login("rahim");
    const approveNewest = async () => {
      await r.goto(BASE + "/en/deposits", { waitUntil: "networkidle" });
      await r.getByRole("button", { name: "Approve" }).first().click();
      await r.waitForTimeout(2500);
    };
    await admin.from("deposits").insert(dep(mK, 1000, "pending", K));
    await approveNewest();
    ok(`a partial payment (${tk(1000)}) isn't enough → still stopped`, await stopped(mK));
    await k.goto(BASE + "/en/dashboard", { waitUntil: "networkidle" });
    ok(`…and the banner now says ${tk(2000)} due`, (await k.locator("[data-meal-stop]").innerText().catch(() => "")).includes(tk(2000)));
    await admin.from("deposits").insert(dep(mK, 2000, "pending", K));
    await approveNewest();
    ok("paying the rest (approved) → meals back on automatically", !(await stopped(mK)));
    const { data: tm } = await kc.rpc("set_meal", { p_member: mK, p_date: tomorrow, p_lunch: true });
    ok("…he can turn meals on again", tm?.lunch === true);
    const { data: back } = await admin.from("notifications").select("title").eq("user_id", K);
    ok("…and he's told his meals are back on", (back ?? []).some((n) => /back on|আবার চালু/.test(n.title)), JSON.stringify(back?.map((n) => n.title)));

    // 4. Members page: badge, manual turn-on, target line, target in Edit
    await admin.rpc("stop_member_meals", { p_member: mK });
    await r.goto(BASE + "/en/members", { waitUntil: "networkidle" });
    const row = r.locator("main li", { hasText: "Karim" }).first();
    const rowText = await row.innerText();
    ok(`badge 'Meals stopped (payment due)' and 'Meal target ${tk(3000)}'`, rowText.includes("Meals stopped (payment due)") && rowText.includes(`Meal target ${tk(3000)}`), rowText.replace(/\n/g, " | ").slice(0, 200));
    await row.getByRole("button", { name: "Turn meals back on" }).click();
    await r.locator("dialog[open]").getByRole("button", { name: "Turn meals back on" }).click();
    await r.getByText("Meals are back on").first().waitFor({ timeout: 15000 });
    ok("'Turn meals back on' works without a payment", !(await stopped(mK)));
    await r.screenshot({ path: `${process.env.SP}/pay-stop-members.png` });
    const nur = r.locator("main li", { hasText: "No-target Nur" }).first();
    await nur.getByRole("button", { name: "Edit" }).click();
    await nur.locator('input[name="meal_target"]').fill("3500");
    await nur.locator('form button[type="submit"]:visible').first().click();
    await r.waitForTimeout(2500);
    ok(`manager sets Nur's meal target to ${tk(3500)} in Edit`, Number((await admin.from("mess_members").select("meal_target").eq("id", mN).single()).data.meal_target) === 3500);

    // 5. Settings: the schedule is editable; days out of order give a clear message
    await r.goto(BASE + "/en/settings", { waitUntil: "networkidle" });
    const planBox = r.locator("[data-pay-plan]");
    ok("Settings shows the payment schedule", (await planBox.count()) === 1 && (await planBox.innerText()).includes("All dues (rent, bills, old dues) by day"));
    const submit = () => r.locator("form:has([data-pay-plan])").locator('button[type="submit"]').last().click();
    await planBox.locator('select[name="pay_step1_day"]').selectOption(String(plan.pay_due_day));
    await submit();
    await r.getByText("The days must be in order").first().waitFor({ timeout: 15000 }).catch(() => {});
    ok("days out of order → clear error, nothing saved", (await r.getByText("The days must be in order").count()) >= 1 && Number((await admin.from("messes").select("pay_step1_day").eq("id", mess.id).single()).data.pay_step1_day) === plan.pay_step1_day);
    await r.reload({ waitUntil: "networkidle" });
    await r.locator('[data-pay-plan] input[name="pay_step1_amount"]').fill("1500");
    await submit();
    await r.waitForTimeout(2500);
    ok(`changing the first meal payment to ${tk(1500)} saves`, Number((await admin.from("messes").select("pay_step1_amount").eq("id", mess.id).single()).data.pay_step1_amount) === 1500);
    await r.locator("[data-pay-plan]").screenshot({ path: `${process.env.SP}/pay-settings.png` });

    // 6. "Meal targets": everyone on one screen, opened from the Settings link
    await r.getByRole("link", { name: "Set each member's meal target" }).click();
    await r.waitForURL("**/members?targets=1");
    const dlg = r.locator("dialog[open]"); await dlg.waitFor();
    ok("Settings link opens the Meal targets dialog with every active member", (await dlg.locator("[data-target-row]").count()) === 5);
    await dlg.getByRole("button", { name: "৳3,000" }).click();
    const values = await dlg.locator('input[name^="target_"]').evaluateAll((xs) => xs.map((x) => x.value));
    ok("quick fill ৳3,000 fills everyone", values.every((v) => v === "3000"), values.join(","));
    await dlg.locator('[data-target-row="Paid Polash"] input[name^="target_"]').fill("3500");
    await dlg.locator('[data-target-row="Rahim"] input[name^="target_"]').fill("");
    await dlg.locator('[data-target-row="No-target Nur"] input[type="checkbox"]').check();
    await dlg.screenshot({ path: `${process.env.SP}/meal-targets-dialog.png` });
    await dlg.getByRole("button", { name: "Save targets" }).click();
    await r.getByText("Meal targets saved").first().waitFor({ timeout: 15000 });
    const { data: tg } = await admin.from("mess_members").select("display_name, meal_target, meal_stop_exempt").eq("mess_id", mess.id);
    const by = Object.fromEntries((tg ?? []).map((x) => [x.display_name, x]));
    ok("saved: Polash ৳3,500, Karim ৳3,000, Rahim none, Nur 'never stop'",
      Number(by["Paid Polash"].meal_target) === 3500 && Number(by.Karim.meal_target) === 3000 && by.Rahim.meal_target === null && by["No-target Nur"].meal_stop_exempt === true,
      JSON.stringify(tg));
    const b2 = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await b2.goto(BASE + "/bn/login", { waitUntil: "networkidle" });
    await b2.fill('input[name="email"]', `zz.rahim.${tag}`); await b2.fill('input[name="password"]', "verify-123");
    await b2.click('button[type="submit"]'); await b2.waitForURL((x) => !x.pathname.endsWith("/login"));
    await b2.context().addCookies([{ name: "mf_mess", value: mess.id, url: BASE }]);
    await b2.goto(BASE + "/bn/members?targets=1", { waitUntil: "networkidle" });
    await b2.locator("dialog[open]").waitFor(); await b2.waitForTimeout(500);
    ok("Bangla: মাসিক মিলের টার্গেট, সবাইকে বসান, ৳৩,০০০", /মাসিক মিলের টার্গেট/.test(await b2.locator("dialog[open]").innerText()) && /সবাইকে বসান/.test(await b2.locator("dialog[open]").innerText()) && (await b2.locator("dialog[open]").getByRole("button", { name: "৳৩,০০০" }).count()) === 1);
    await b2.screenshot({ path: `${process.env.SP}/meal-targets-phone-bn.png` });
    ok("no page errors", errs.length === 0, errs.join(" | "));
  } catch (e) { fail++; console.log("ERROR", e.message.split("\n")[0]); }
  finally {
    await b.close();
    await admin.from("messes").delete().eq("id", mess.id);
    for (const id of users) await admin.auth.admin.deleteUser(id);
    console.log(`cleaned up\n\n${pass} passed, ${fail} failed`);
  }
})();

// "Seat rent (all bills included)": one bill for rent, service charge, electricity… (meals separate). Equal or
// per seat; shown with its name on Fixed costs and the member's bill; Bangla label and help.
const { chromium } = require("playwright");
const { createClient } = require("@supabase/supabase-js");
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const BASE = process.env.E2E_BASE_URL || "http://localhost:3300", tag = Date.now() % 100000;
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n}${x ? "  - " + x : ""}`); };

(async () => {
  const month = new Date(Date.now() + 6 * 36e5).toISOString().slice(0, 8) + "01";
  const R = (await admin.auth.admin.createUser({ email: `zz.rahim.${tag}@users.messflow.app`, password: "verify-123", email_confirm: true })).data.user.id;
  const { data: mess } = await admin.from("messes").insert({ name: `ZZ Seat ${tag}`, created_by: R }).select("id").single();
  const base = { mess_id: mess.id, joined_on: month, claim_code: null, role: "member" };
  const { data: mR } = await admin.from("mess_members").insert({ ...base, user_id: R, display_name: "Rahim", role: "manager" }).select("id").single();
  const { data: mK } = await admin.from("mess_members").insert({ ...base, display_name: "Karim" }).select("id").single();
  const { data: mJ } = await admin.from("mess_members").insert({ ...base, display_name: "Jamal" }).select("id").single();
  const b = await chromium.launch();
  const errs = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const p = await ctx.newPage();
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/en/login"); await p.fill('input[name="email"]', `zz.rahim.${tag}`); await p.fill('input[name="password"]', "verify-123");
    await p.click('button[type="submit"]'); await p.waitForURL((x) => !x.pathname.endsWith("/login"));
    await ctx.addCookies([{ name: "mf_mess", value: mess.id, url: BASE }]);
    await p.goto(BASE + "/en/costs", { waitUntil: "networkidle" });

    // 1. equal seat rent for everyone
    await p.getByRole("button", { name: "Add fixed cost" }).click();
    const dlg = p.locator("dialog[open]");
    const firstOption = await dlg.locator('select[name="category"] option').first().innerText();
    ok("'Seat rent (all bills included)' is the first choice", firstOption === "Seat rent (all bills included)", firstOption);
    await dlg.locator('select[name="category"]').selectOption("seat");
    ok("choosing it shows what it covers (meals separate)", (await dlg.locator("[data-seat-help]").innerText()).includes("Meal costs stay separate"));
    ok("the title hint follows the type", (await dlg.locator('input[name="title"]').getAttribute("placeholder")) === "Seat rent (all bills included)");
    await dlg.locator('input[name="title"]').fill("Seat rent - December");
    await dlg.locator('input[name="amount"]').fill("9000");
    await dlg.screenshot({ path: `${process.env.SP}/seat-rent-form.png` });
    await dlg.locator('button[type="submit"]').click();
    await p.waitForTimeout(2500);
    const { data: fc } = await admin.from("fixed_costs").select("id, category, amount, fixed_cost_shares(member_id, amount)").eq("mess_id", mess.id);
    const eq = (fc ?? []).find((x) => x.category === "seat");
    ok("saved as type 'seat', ৳9,000 split ৳3,000 each", !!eq && Number(eq.amount) === 9000 && eq.fixed_cost_shares.length === 3 && eq.fixed_cost_shares.every((s) => Number(s.amount) === 3000), JSON.stringify(eq));
    await p.reload({ waitUntil: "networkidle" });
    ok("Fixed costs page shows the name", (await p.locator("main").innerText()).includes("Seat rent (all bills included)"));

    // 2. per-seat amounts (bigger room pays more)
    await p.getByRole("button", { name: "Add fixed cost" }).click();
    const d2 = p.locator("dialog[open]");
    await d2.locator('select[name="category"]').selectOption("seat");
    await d2.locator('input[name="title"]').fill("Seat rent - per room");
    await d2.locator('select[name="split"]').selectOption("custom");
    await d2.locator(`input[name="share_${mR.id}"]`).fill("3500");
    await d2.locator(`input[name="share_${mK.id}"]`).fill("3000");
    await d2.locator(`input[name="share_${mJ.id}"]`).fill("2500");
    await d2.locator('button[type="submit"]').click();
    await p.waitForTimeout(2500);
    const { data: fc2 } = await admin.from("fixed_costs").select("title, category, amount, fixed_cost_shares(member_id, amount)").eq("mess_id", mess.id).eq("title", "Seat rent - per room");
    const c = fc2?.[0];
    ok("per-seat amounts saved (3,500 / 3,000 / 2,500)", c?.category === "seat" && Number(c.amount) === 9000 && Number(c.fixed_cost_shares.find((s) => s.member_id === mR.id)?.amount) === 3500, JSON.stringify(c));

    // 3. the member's bill lists it as a bill (rent & bills), not as meals
    await p.goto(BASE + `/en/members/${mK.id}`, { waitUntil: "networkidle" });
    const bill = await p.locator("main").innerText();
    ok("Karim's bill shows 'Seat rent' among his bills", /Seat rent/.test(bill), bill.replace(/\n/g, " | ").slice(0, 200));

    // 4. Bangla
    await p.goto(BASE + "/bn/costs", { waitUntil: "networkidle" });
    await p.getByRole("button", { name: /ফিক্সড|খরচ যোগ/ }).first().click();
    const d3 = p.locator("dialog[open]");
    await d3.locator('select[name="category"]').selectOption("seat");
    ok("Bangla: সিট ভাড়া (সব বিলসহ) and its note", (await d3.locator('select[name="category"] option:checked').innerText()) === "সিট ভাড়া (সব বিলসহ)" && (await d3.locator("[data-seat-help]").innerText()).includes("মিলের খরচ আলাদা থাকবে"));
    await d3.screenshot({ path: `${process.env.SP}/seat-rent-form-bn.png` });
    ok("no page errors", errs.length === 0, errs.join(" | "));
  } catch (e) { fail++; console.log("ERROR", e.message.split("\n")[0]); }
  finally {
    await b.close();
    await admin.from("messes").delete().eq("id", mess.id);
    await admin.auth.admin.deleteUser(R);
    console.log(`cleaned up\n\n${pass} passed, ${fail} failed`);
  }
})();

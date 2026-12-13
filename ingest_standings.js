import crypto from "crypto";
import { parse } from "csv-parse/sync";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";

const SUPABASE_URL = (process.env.SUPABASE_URL || "").trim();
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const LEAGUE_FILTER = process.env.LEAGUE_FILTER || "G5-Gold";

// Optional: set DEBUG_HEADED=1 to see the browser for debugging
const DEBUG_HEADED = process.env.DEBUG_HEADED === "1";

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars.");
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

function sha256(s) {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function normalizeRow(r) {
  const team = String(r["Team"] ?? "").trim();
  if (!team) throw new Error("Missing Team");

  const wins = Number(String(r["Wins"] ?? "").trim());
  const loss = Number(String(r["Loss"] ?? "").trim());
  const tie = Number(String(r["Tie"] ?? "").trim());
  const points = Number(String(r["Points"] ?? "").trim());
  const pf = Number(String(r["PF"] ?? "").trim());
  const pa = Number(String(r["PA"] ?? "").trim());

  for (const [k, v] of Object.entries({ wins, loss, tie, points, pf, pa })) {
    if (!Number.isFinite(v)) throw new Error(`Bad number for ${k} on team ${team}`);
  }

  const canonical = JSON.stringify({ team, wins, loss, tie, points, pf, pa });

  return {
    league_filter: LEAGUE_FILTER,
    team,
    wins,
    loss,
    tie,
    points,
    pf,
    pa,
    row_hash: sha256(canonical),
    ingested_at: new Date().toISOString(),
  };
}

async function downloadCsvFromSite() {
  const browser = await chromium.launch({
    headless: !DEBUG_HEADED,
    slowMo: DEBUG_HEADED ? 150 : 0,
  });

  const page = await browser.newPage();

  await page.goto("https://www.jbl-hoops.com/standings", {
    waitUntil: "domcontentloaded",
  });

  // Find the <select> that contains an EXACT option label matching LEAGUE_FILTER (e.g., "G5-Gold")
  const leagueSelectHandle = await page.evaluateHandle((leagueLabel) => {
    const selects = Array.from(document.querySelectorAll("select"));
    const match = selects.find((sel) =>
      Array.from(sel.options).some((o) => o.text.trim() === leagueLabel)
    );
    return match || null;
  }, LEAGUE_FILTER);

  const leagueSelect = leagueSelectHandle.asElement();
  if (!leagueSelect) {
    await browser.close();
    throw new Error(`Could not find a <select> containing option "${LEAGUE_FILTER}"`);
  }

  // Select the league
  await leagueSelect.selectOption({ label: LEAGUE_FILTER });

  // Verify selection stuck (helps catch cases where the page resets it)
  const selectedOk = await leagueSelect.evaluate(
    (sel, label) =>
      Array.from(sel.selectedOptions).some((o) => o.text.trim() === label),
    LEAGUE_FILTER
  );

  if (!selectedOk) {
    await browser.close();
    throw new Error(`League "${LEAGUE_FILTER}" did not remain selected after selectOption().`);
  }

  // Click Search and wait for either navigation (full reload) or AJAX update
  const searchButton = page
    .locator('button:has-text("Search"), input[type="submit"][value="Search"], input[type="button"][value="Search"]')
    .first();

  await searchButton.waitFor({ state: "visible", timeout: 30000 });

  // Some sites navigate; others fetch results via AJAX. Handle both.
  await Promise.allSettled([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }),
    searchButton.click(),
  ]);

  // If AJAX, let network settle; if navigation occurred, this still succeeds quickly.
  await page.waitForLoadState("networkidle", { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(600); // small settle buffer for DOM rendering

  // Locate Export to CSV robustly (could be <a>, <button>, or <input>)
const exportControl = page
  .locator(
    [
      'a:has-text("Export CSV")',
      'button:has-text("Export CSV")',
      'input[value="Export CSV"]',
      'a:has-text("Export to CSV")',
      'button:has-text("Export to CSV")',
      'input[value*="Export"][value*="CSV"]',
    ].join(", ")
  )
  .first();


  // Wait longer than 30s—standings queries sometimes take time
  await exportControl.waitFor({ state: "visible", timeout: 60000 });

  // Download CSV
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 60000 }),
    exportControl.click(),
  ]);

  const stream = await download.createReadStream();
  if (!stream) {
    await browser.close();
    throw new Error("No download stream available.");
  }

  const chunks = [];
  for await (const c of stream) chunks.push(c);
  const csvText = Buffer.concat(chunks).toString("utf-8");

  await browser.close();
  return csvText;
}

async function loadToSupabase(rows) {
  const { data: existing, error: existingErr } = await supabase
    .from("jbl_standings_current")
    .select("team,row_hash,wins,loss,tie,points,pf,pa")
    .eq("league_filter", LEAGUE_FILTER);

  if (existingErr) throw existingErr;

  const existingByTeam = new Map(existing.map((r) => [r.team, r]));
  const incomingByTeam = new Map(rows.map((r) => [r.team, r]));

  const inserts = [];
  const updates = [];
  const changelog = [];

  for (const r of rows) {
    const prev = existingByTeam.get(r.team);
    if (!prev) {
      inserts.push(r);
      changelog.push({
        league_filter: LEAGUE_FILTER,
        team: r.team,
        change_type: "insert",
        before: null,
        after: r,
      });
    } else if (prev.row_hash !== r.row_hash) {
      updates.push(r);
      changelog.push({
        league_filter: LEAGUE_FILTER,
        team: r.team,
        change_type: "update",
        before: prev,
        after: r,
      });
    }
  }

  const deletes = [];
  for (const prev of existing) {
    if (!incomingByTeam.has(prev.team)) {
      deletes.push(prev.team);
      changelog.push({
        league_filter: LEAGUE_FILTER,
        team: prev.team,
        change_type: "delete",
        before: prev,
        after: null,
      });
    }
  }

  if (inserts.length || updates.length) {
    const { error: upsertErr } = await supabase
      .from("jbl_standings_current")
      .upsert([...inserts, ...updates], { onConflict: "league_filter,team" });
    if (upsertErr) throw upsertErr;
  }

  if (deletes.length) {
    const { error: delErr } = await supabase
      .from("jbl_standings_current")
      .delete()
      .eq("league_filter", LEAGUE_FILTER)
      .in("team", deletes);
    if (delErr) throw delErr;
  }

  if (changelog.length) {
    const { error: logErr } = await supabase.from("jbl_standings_changelog").insert(changelog);
    if (logErr) throw logErr;
  }

  console.log({
    league: LEAGUE_FILTER,
    inserts: inserts.length,
    updates: updates.length,
    deletes: deletes.length,
  });
}

async function main() {
  const csvText = await downloadCsvFromSite();

  const records = parse(csvText, {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    trim: true,
  });

  const rows = records.map(normalizeRow);
  await loadToSupabase(rows);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});


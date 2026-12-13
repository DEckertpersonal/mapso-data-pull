import crypto from "crypto";
import { parse } from "csv-parse/sync";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";

const SUPABASE_URL = (process.env.SUPABASE_URL || "").trim();
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const LEAGUE_FILTER = process.env.LEAGUE_FILTER || "G5-Gold";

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
  const game_number = Number(String(r["Game Number"]).trim());
  if (!Number.isFinite(game_number)) throw new Error(`Bad game_number: ${r["Game Number"]}`);

  const dateStr = String(r["Date"]).trim(); // e.g. "12-05-2025"
  const [mm, dd, yyyy] = dateStr.split("-").map((x) => x.trim());
  const game_date = `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;

  const game_time = String(r["Time"] ?? "").trim();
  const league = String(r["League"] ?? "").trim();
  const home_team = String(r["Home Team"] ?? "").trim();
  const visiting_team = String(r["Visiting Team"] ?? "").trim();
  const location = String(r["Location"] ?? "").trim();

  const canonical = JSON.stringify({
    game_number, game_date, game_time, league, home_team, visiting_team, location
  });

  return {
    league_filter: LEAGUE_FILTER,
    game_number,
    game_date,
    game_time,
    league,
    home_team,
    visiting_team,
    location,
    row_hash: sha256(canonical),
    ingested_at: new Date().toISOString(),
  };
}

async function downloadCsvFromSite() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  await page.goto("https://www.jbl-hoops.com/schedule", { waitUntil: "domcontentloaded" });

  // select League dropdown
  let leagueSelect = page.locator('select[id*="league" i], select[name*="league" i]').first();
  if ((await leagueSelect.count()) === 0) {
    leagueSelect = page.locator("select").nth(0);
  }
  await leagueSelect.selectOption({ label: LEAGUE_FILTER });

  // click Search
  const searchButton = page.getByRole("button", { name: /search/i }).first();
  await searchButton.click();

  // wait for Export to CSV
  const exportButton = page.getByRole("button", { name: /export to csv/i }).first();
  await exportButton.waitFor({ timeout: 30000 });

  // download
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 30000 }),
    exportButton.click(),
  ]);

  const stream = await download.createReadStream();
  if (!stream) throw new Error("No download stream available.");

  const chunks = [];
  for await (const c of stream) chunks.push(c);
  const csvText = Buffer.concat(chunks).toString("utf-8");

  await browser.close();
  return csvText;
}

async function loadToSupabase(rows) {
  const { data: existing, error: existingErr } = await supabase
    .from("jbl_schedule_current")
    .select("game_number,row_hash,game_date,game_time,league,home_team,visiting_team,location")
    .eq("league_filter", LEAGUE_FILTER);

  if (existingErr) throw existingErr;

  const existingByGame = new Map(existing.map((r) => [r.game_number, r]));
  const incomingByGame = new Map(rows.map((r) => [r.game_number, r]));

  const inserts = [];
  const updates = [];
  const changelog = [];

  for (const r of rows) {
    const prev = existingByGame.get(r.game_number);
    if (!prev) {
      inserts.push(r);
      changelog.push({ league_filter: LEAGUE_FILTER, game_number: r.game_number, change_type: "insert", before: null, after: r });
    } else if (prev.row_hash !== r.row_hash) {
      updates.push(r);
      changelog.push({ league_filter: LEAGUE_FILTER, game_number: r.game_number, change_type: "update", before: prev, after: r });
    }
  }

  const deletes = [];
  for (const prev of existing) {
    if (!incomingByGame.has(prev.game_number)) {
      deletes.push(prev.game_number);
      changelog.push({ league_filter: LEAGUE_FILTER, game_number: prev.game_number, change_type: "delete", before: prev, after: null });
    }
  }

  if (inserts.length || updates.length) {
    const { error: upsertErr } = await supabase
      .from("jbl_schedule_current")
      .upsert([...inserts, ...updates], { onConflict: "league_filter,game_number" });
    if (upsertErr) throw upsertErr;
  }

  if (deletes.length) {
    const { error: delErr } = await supabase
      .from("jbl_schedule_current")
      .delete()
      .eq("league_filter", LEAGUE_FILTER)
      .in("game_number", deletes);
    if (delErr) throw delErr;
  }

  if (changelog.length) {
    const { error: logErr } = await supabase
      .from("jbl_schedule_changelog")
      .insert(changelog);
    if (logErr) throw logErr;
  }

  console.log({ league: LEAGUE_FILTER, inserts: inserts.length, updates: updates.length, deletes: deletes.length });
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

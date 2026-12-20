#!/usr/bin/env python3
"""Turn a GameChanger dataset (zip of CSVs) into an upload file for the private
"scorebook" tables. See DATA.md and supabase/16_scorebook.sql, 17_release_gate.sql.

    python3 -I scripts/import_scorebook.py <dataset.zip> <private output folder> [game-tags.json]

Uploads nothing. It checks the data, replaces every player name with jersey
number and initials, and writes two files to the output folder:
  upload.sql        safe to run in Supabase; replaces the same games if present
  player-names.csv  which number and initials belong to whom. Keep it private.
The output folder must be outside this repository, which is public.

Games the league has not posted yet are included: the database keeps them hidden
until it has. A game the league does not list at all is left out and reported,
unless game-tags.json (from the GameChanger Export) tags it "JBL playoffs": then
it comes in as a confirmed playoff game (see supabase/18_playoff_games.sql).
Games tagged "Tournament" come in as confirmed non-JBL games: with everything when
the dataset has them, otherwise with their score only (supabase/20_non_jbl_games.sql).
"""
import csv
import io
import json
import re
import sys
import urllib.parse
import urllib.request
import zipfile
from collections import defaultdict
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
REPO = APP.parent
US = 'Map-SO'
# GameChanger's opponent name (lower case) -> the league's, where the start of the name differs.
LEAGUE_NAMES = {
    'newark north star academy': 'Newark - N Star Acad',
    'scotch plains': 'SPF-PAL',
}
STATS = ['pts', 'fgm', 'fga', 'three_pm', 'three_pa', 'ftm', 'fta', 'oreb', 'dreb', 'reb',
         'ast', 'stl', 'blk', 'tov', 'pf']
EXTRA = ['mapso_points_off_turnovers', 'opponent_points_off_turnovers', 'mapso_second_chance_points',
         'opponent_second_chance_points']
TABLES = ['games_info', 'recap_summaries', 'full_game_insights', 'play_by_play', 'box_scores',
          'period_scores', 'mapso_score_flow']


def stop(message):
    sys.exit(f'STOPPED: {message}')


def check(ok, message):
    if not ok:
        stop(message)


def num(v):
    return None if v in (None, '') else int(v)


def load(path):
    out = {}
    with zipfile.ZipFile(path) as z:
        for t in TABLES:
            names = [n for n in z.namelist() if n.endswith(f'/{t}.csv') or n == f'{t}.csv']
            names = [n for n in names if not n.startswith('__MACOSX')]
            check(len(names) == 1, f'expected one {t}.csv in the zip, found {len(names)}')
            out[t] = list(csv.DictReader(io.StringIO(z.read(names[0]).decode('utf-8-sig'))))
    return out


def season_league(info):
    """2026-12-20, grade 6 -> ('2026-27', 'G6-Gold'). Exports before grades were added are 6th grade."""
    y, m = map(int, info['game_date'].split('-')[:2])
    start = y if m >= 7 else y - 1
    return f'{start}-{(start + 1) % 100:02d}', f"G{info.get('grade') or 6}-Gold"


def league_games(season, league):
    """One division's schedule, read with the app's public key."""
    src = (APP / 'src/lib/supabase.ts').read_text()
    url = re.search(r'https://[a-z]+\.supabase\.co', src)[0]
    key = re.search(r'sb_publishable_[\w-]+|eyJ[\w.-]+', src)[0]
    q = urllib.parse.urlencode({'select': '*', 'League': f'eq.{league}', 'Season': f'eq.{season}'})
    req = urllib.request.Request(f'{url}/rest/v1/v2_schedule?{q}',
                                 headers={'apikey': key, 'Authorization': f'Bearer {key}'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def round_name(note):
    """'JBL Playoffs - Round 2' -> 'Round 2'; a semifinal -> 'Semifinal'; the final or championship -> 'Final'."""
    if re.search(r'semi', note, re.I):
        return 'Semifinal'
    if re.search(r'\bfinals?\b|championship', note, re.I):
        return 'Final'
    m = re.search(r'round \d+', note, re.I)
    check(m, f'no playoff round in the note {note!r}')
    return m[0].title()


def load_playoffs(path):
    """Games tagged "JBL playoffs" in game-tags.json, by date. That file has no player names."""
    out = {}
    for g in json.loads(Path(path).read_text())['games']:
        gc = g.get('gamechanger')
        if 'JBL playoffs' not in g.get('tags', []) or not gc:
            continue
        check(gc['date'] not in out, f"two playoff games on {gc['date']}")
        ours, theirs = map(int, gc['score'].split('-'))
        out[gc['date']] = {'round': round_name(g.get('notes', '')), 'home_away': gc['home_away'], 'score': (ours, theirs)}
    return out


def number_tournaments(tags):
    """Give each tournament game its ID: 8, the date, then its place among that day's games (by GameChanger ID)."""
    out, seen = [], defaultdict(int)
    for t in sorted(tags, key=lambda t: (t['date'], t['gc_id'])):
        seen[t['date']] += 1
        check(seen[t['date']] < 10, f"more than 9 tournament games on {t['date']}")
        out.append({**t, 'id': int('8' + t['date'].replace('-', '') + str(seen[t['date']]))})
    return out


def load_tournaments(path):
    """Games tagged "Tournament" in game-tags.json, with their IDs. That file has no player names."""
    tags = []
    for g in json.loads(Path(path).read_text())['games']:
        gc = g.get('gamechanger')
        if 'Tournament' not in g.get('tags', []) or not gc or not gc.get('score'):
            continue
        ours, theirs = map(int, gc['score'].split('-'))
        tags.append({'date': gc['date'], 'gc_id': gc['game_id'], 'opponent': gc['opponent'],
                     'home_away': gc['home_away'], 'score': (ours, theirs)})
    return number_tournaments(tags)


def division_of(date):
    """A tag has no grade: Map-SO's girls were in 6th grade in 2026-27, 5th the year before."""
    start = int(date[:4]) - (int(date[5:7]) < 7)
    return season_league({'game_date': date, 'grade': 6 + start - 2026})


def plain(s):
    return re.sub(r'[^a-z ]', '', s.lower())


def league_team(opponent, schedule, tag):
    """The league's spelling of an opponent, from its team names, so the app can match the game to the team."""
    teams = {t for g in schedule for t in (g['Home Team'], g['Visiting Team'])} - {US}
    found = sorted(t for t in teams if plain(t).startswith(plain(opponent)))
    check(found, f'{tag}: {opponent!r} is not a team in this division. Add its league name to LEAGUE_NAMES.')
    check(len(found) == 1, f'{tag}: {opponent!r} matches more than one team ({", ".join(found)}). Add it to LEAGUE_NAMES.')
    return found[0]


def tournament_opponent(name, schedule):
    """The JBL team's name when the opponent is exactly one team in Map-SO's division (the owner confirmed
    Chatham, Morristown and Westfield Blue); otherwise GameChanger's name without grade or age."""
    teams = {t for g in schedule for t in (g['Home Team'], g['Visiting Team'])} - {US}
    found = [t for t in teams if plain(name).startswith(plain(t)) or plain(t).startswith(plain(name))]
    if len(found) == 1:
        return found[0]
    return re.sub(r'\s+(\d+(st|nd|rd|th) grade\b.*|\d+u)$', '', name, flags=re.I).strip()


def unused_tags(playoffs, summary):
    """Tagged playoff dates with no game in this dataset."""
    return sorted(set(playoffs or {}) - {s[3] for s in summary})


def find_game(info, schedule):
    y, m, d = info['game_date'].split('-')
    date = f'{int(m)}/{int(d)}/{y[2:]}'
    opponent = LEAGUE_NAMES.get(info['opponent'].lower(), info['opponent'])
    found = []
    for g in schedule:
        teams = [g['Home Team'], g['Visiting Team']]
        if g['Date'] == date and US in teams:
            them = teams[1 - teams.index(US)]
            if plain(them).startswith(plain(opponent)):
                ours, theirs = g['Home Score'], g['Visiting Score']
                if teams.index(US) == 1:
                    ours, theirs = theirs, ours
                found.append((g['Game ID'], them, ours, theirs, g['Game_Status'] == 'Final'))
    check(len(found) < 2, f"{info['game_date']} {info['opponent']}: {len(found)} matching league games")
    return found[0] if found else None


class Names:
    def __init__(self, box):
        jerseys = defaultdict(set)
        for r in box:
            if r['row_type'] == 'player':
                jerseys[r['player']].add(r['jersey'])
        self.players, self.rules = {}, []
        for name, js in jerseys.items():
            check(len(js) == 1, 'a player has two jersey numbers')
            first, *rest = name.split()
            ini = (first if first.isupper() else first[0]) + ''.join(w[0] for w in rest)
            self.players[name] = (num(next(iter(js))), ini.upper())
        labels = list(self.players.values())
        check(len({i for _, i in labels}) == len(labels), 'two players share initials')
        firsts = [n.split()[0] for n in self.players]
        check(len(set(firsts)) == len(firsts), 'two players share a first name; recaps would be ambiguous')
        lasts = [n.split(None, 1)[1] for n in self.players]
        check(len(set(lasts)) == len(lasts), 'two players share a last name')
        for name in self.players:
            self.rules.append((name, name))
        for name in self.players:
            first, last = name.split(None, 1)
            # First name, optionally followed by the last initial ("Jane D." or "Jane D")
            self.rules.append((re.escape(first) + rf'(?: {last[0]}\b\.?(?!\w))?', name))
            self.rules.append((re.escape(last), name))
        self.rules = [(re.compile(rf'(?<!\w){re.escape(p) if p == n else p}(?!\w)'), self.label(n))
                      for p, n in self.rules]
        self.parts = {w.lower() for n in self.players for w in re.split(r'[\s-]+', n) if len(w) > 2}
        self.parts |= {n.split()[0].lower() for n in self.players}

    def label(self, name):
        j, ini = self.players[name]
        return f'#{j} {ini}' if j is not None else ini

    def who(self, name):
        if not name:
            return None, None
        check(name in self.players, 'a play names someone who is not in the box scores')
        return self.players[name]

    def clean(self, text):
        for rx, label in self.rules:
            text = rx.sub(lambda _: label, text)
        return text or None

    def leaks(self, text):
        """Name parts still present: as a word, or inside a word that is not plain English."""
        english = {w for w in Path('/usr/share/dict/words').read_text().split() if w.islower()}
        words = set(re.findall(r'[^\W\d_]+', text.lower()))
        return [p for p in self.parts
                if p in words or (len(p) > 3 and any(p in w and w not in english for w in words))]


def leads(flow):
    ours = theirs = changes = ties = 0
    last = None
    for r in flow:
        a, b = num(r['mapso_score']), num(r['opponent_score'])
        ours, theirs = max(ours, a - b), max(theirs, b - a)
        if r['point_type'] == 'score':
            ties += a == b
            now = 'a' if a > b else 'b' if b > a else last
            changes += last is not None and now != last
            last = now
    return ours, theirs, changes, ties


def build(data, schedules, names, playoffs=None, tournaments=None):
    """schedules: (season, league) -> that division's games. playoffs: from load_playoffs.
    tournaments: from load_tournaments. A tagged tournament game not in the dataset is stored with its score only."""
    rows = defaultdict(list)
    summary, left_out = [], []
    used = set()
    for info in data['games_info']:
        gid = info['game_id']
        of = lambda t: [r for r in data[t] if r['game_id'] == gid]  # noqa: E731
        side = lambda t: None if not t else 'mapso' if t == info['team'] else 'opponent'  # noqa: E731
        tag = f"{info['game_date']} {info['opponent']}"
        season, league = season_league(info)
        final = (num(info['mapso_score']), num(info['opponent_score']))
        playoff = (playoffs or {}).get(info['game_date'])
        same_day = [t for t in tournaments or [] if t['date'] == info['game_date']]
        if len(same_day) > 1:
            same_day = [t for t in same_day if t['score'] == final]
            check(len(same_day) < 2, f'{tag}: two tournament games that day with this score')
        if same_day and not playoff:
            t = same_day[0]
            check(final == t['score'], f"{tag}: final {final} but the tag says {t['score']}")
            used.add(t['id'])
            game_id = t['id']
            opponent = tournament_opponent(info['opponent'], schedules[season, league])
            kind = ('tournament', None, t['home_away'], True)
            status = 'tournament, confirmed'
        elif playoff:
            # JBL never posts playoff games. The owner's tag stands in for the league's final.
            check(final == playoff['score'], f"{tag}: final {final} but the tag says {playoff['score']}")
            game_id = int('9' + info['game_date'].replace('-', ''))
            opponent = league_team(LEAGUE_NAMES.get(info['opponent'].lower(), info['opponent']), schedules[season, league], tag)
            kind = ('playoff', playoff['round'], playoff['home_away'], True)
            status = f"playoff {playoff['round']}, confirmed"
        else:
            match = find_game(info, schedules[season, league])
            if not match:
                left_out.append(f"{tag} {info['mapso_score']}-{info['opponent_score']}")
                continue
            game_id, opponent, ours, theirs, posted = match
            check(not posted or final == (ours, theirs), f'{tag}: final {final} but the league has {(ours, theirs)}')
            kind = ('league', None, None, False)
            status = 'posted' if posted else 'WAITING for the league'
        key = (season, league, game_id)

        periods = of('period_scores')
        check(len(periods) == num(info['period_count']), f'{tag}: wrong number of periods')
        check((sum(num(p['mapso_period_points']) for p in periods),
               sum(num(p['opponent_period_points']) for p in periods)) == final, f'{tag}: periods do not add up')
        for p in periods:
            rows['periods'].append(key + tuple(num(p[c]) for c in (
                'period_number', 'mapso_period_points', 'opponent_period_points', 'mapso_fouls', 'opponent_fouls',
                'mapso_30s_timeouts', 'opponent_30s_timeouts', 'mapso_full_timeouts', 'opponent_full_timeouts')))

        # Scorekeeper corrections change the score but not the shots. Rebounds logged without
        # "offensive" or "defensive" count in the total only.
        flow = sorted(of('mapso_score_flow'), key=lambda r: num(r['flow_sequence']))
        plays = of('play_by_play')
        adjusted = {s: sum(num(r['points_added']) for r in flow
                           if r['event_type'] == 'score_adjustment' and side(r['scoring_team']) == s)
                    for s in ('mapso', 'opponent')}
        plain_rebounds = {s: sum(r['event_type'] == 'rebound' and side(r['team']) == s for r in plays)
                          for s in ('mapso', 'opponent')}

        box = of('box_scores')
        for s, want in (('mapso', final[0]), ('opponent', final[1])):
            mine = [r for r in box if side(r['team']) == s]
            total = [r for r in mine if r['row_type'] == 'team_total']
            check(len(total) == 1 and num(total[0]['pts']) == want, f'{tag}: {s} box score total is not the final')
            t = {c: num(total[0][c]) for c in STATS}
            for c in STATS:
                if t[c] is not None:
                    got = sum(num(r[c]) or 0 for r in mine if r['row_type'] != 'team_total')
                    check(got == t[c], f'{tag}: {s} {c} rows add to {got}, total says {t[c]}')
            check(2 * t['fgm'] + t['three_pm'] + t['ftm'] + adjusted[s] == t['pts'],
                  f'{tag}: {s} shots do not make the points')
            check(t['oreb'] + t['dreb'] + plain_rebounds[s] == t['reb'], f'{tag}: {s} rebounds do not add up')
        for i, r in enumerate(box, 1):
            j, ini = names.who(r['player'] if r['row_type'] == 'player' else '')
            rows['box_scores'].append(key + (i, side(r['team']), r['row_type'], j, ini)
                                      + tuple(num(r[c]) for c in STATS) + (num(r['plus_minus']),))

        for s, want in (('mapso', final[0]), ('opponent', final[1])):
            got = sum(num(r['points_added']) for r in flow if side(r['scoring_team']) == s)
            check(got == want, f'{tag}: {s} scoring plays add to {got}, not {want}')
        check((num(flow[-1]['mapso_score']), num(flow[-1]['opponent_score'])) == final, f'{tag}: chart ends off the final')
        lead = leads(flow)
        said = tuple(num(info[c]) for c in ('largest_mapso_lead', 'largest_opponent_lead', 'lead_changes', 'ties_after_opening'))
        check(lead == said, f'{tag}: leads {lead} do not match the file {said}')
        for r in flow:
            j, ini = names.who(r['scorer'])
            rows['score_flow'].append(key + (
                num(r['flow_sequence']), r['point_type'], r['event_type'], num(r['period_number']),
                float(r['period_progress_x']), num(r['play_sequence']), side(r['scoring_team']), j, ini,
                num(r['points_added']), num(r['mapso_score']), num(r['opponent_score'])))

        check(sum(num(r['points_added']) for r in plays) == sum(final), f'{tag}: play-by-play points do not add up')
        for r in plays:
            j, ini = names.who(r['player'])
            rows['plays'].append(key + (
                num(r['play_sequence']), num(r['period_number']), r['phase'] or None, r['event_type'], side(r['team']),
                j, ini, num(r['pf_count']), names.clean(r['description']), num(r['points_added']),
                num(r['mapso_score']), num(r['opponent_score'])))

        for i, r in enumerate(of('full_game_insights'), 1):
            rows['insights'].append(key + (i, side(r['team']), r['scope'] or None, r['category'], names.clean(r['insight']),
                                           r.get('insight_source') or None))

        recap = (of('recap_summaries') or [defaultdict(str)])[0]
        rows['games'].append(key + (
            info['game_date'], opponent, *final, info['period_type'], num(info['period_count']),
            num(info['scoring_plays']), num(info['lead_changes']), num(info['ties_after_opening']),
            num(info['largest_mapso_lead']), num(info['largest_opponent_lead']), info['venue'] or None,
            f"{info['game_date']} {info['scheduled_start_local']}" if info['scheduled_start_local'] else None,
            names.clean(recap['source_headline']), names.clean(recap['recap_summary']),
            names.clean(recap['full_recap_text']), names.clean(recap['source_attribution']),
            sum(adjusted.values()), *(num(info.get(c)) for c in EXTRA), names.clean(info.get('coverage_note') or ''),
            *kind))
        summary.append((season, league, game_id, info['game_date'], opponent, f'{final[0]}-{final[1]}',
                        len(periods), len(box), len(flow), len(plays), len(of('full_game_insights')),
                        status))

    for t in tournaments or []:
        if t['id'] in used:
            continue
        season, league = division_of(t['date'])
        opponent = tournament_opponent(t['opponent'], schedules.get((season, league), []))
        rows['games'].append((season, league, t['id'], t['date'], opponent, *t['score'], *[None] * 13, 0,
                              *[None] * (len(EXTRA) + 1), 'tournament', None, t['home_away'], True))
        summary.append((season, league, t['id'], t['date'], opponent, f"{t['score'][0]}-{t['score'][1]}",
                        0, 0, 0, 0, 0, 'tournament, score only, confirmed'))
    return rows, summary, left_out


COLUMNS = {
    'games': 'game_date,opponent,mapso_score,opponent_score,period_type,period_count,scoring_plays,lead_changes,ties,'
             'largest_mapso_lead,largest_opponent_lead,venue,scheduled_start,recap_headline,recap_summary,recap_text,recap_source,'
             'score_adjustments,' + ','.join(EXTRA) + ',coverage_note,game_type,round,home_away,confirmed',
    'periods': 'period_number,mapso_points,opponent_points,mapso_fouls,opponent_fouls,mapso_timeouts_30,'
               'opponent_timeouts_30,mapso_timeouts_full,opponent_timeouts_full',
    'box_scores': 'row_number,side,row_type,jersey,initials,' + ','.join(STATS) + ',plus_minus',
    'score_flow': 'flow_sequence,point_type,event_type,period_number,progress,play_sequence,scoring_side,'
                  'scorer_jersey,scorer_initials,points_added,mapso_score,opponent_score',
    'plays': 'play_sequence,period_number,phase,event_type,side,jersey,initials,foul_count,description,'
             'points_added,mapso_score,opponent_score',
    'insights': 'row_number,side,scope,category,insight,insight_source',
}


def lit(v):
    if v is None:
        return 'null'
    if isinstance(v, bool):
        return 'true' if v else 'false'
    return str(v) if isinstance(v, (int, float)) else "'" + v.replace("'", "''") + "'"


def to_sql(rows, playoffs=None, tournaments=None):
    """playoffs, tournaments: every tagged game. With tags, a non-league game no longer tagged, in a division
    this upload covers, is removed."""
    keys = ','.join('(' + ','.join(lit(v) for v in r[:3]) + ')' for r in rows['games'])
    # The first query fails, and nothing is uploaded, if the release rule is not installed.
    out = ['begin;', 'select 1 from scorebook.release_status limit 0;',
           'select game_type from scorebook.games limit 0;',
           f'delete from scorebook.games where (season, league, game_id) in ({keys});']
    if playoffs is not None:
        divisions = ','.join(sorted({f'({lit(r[0])},{lit(r[1])})' for r in rows['games']}))
        ids = sorted([int('9' + d.replace('-', '')) for d in playoffs] + [t['id'] for t in tournaments or []])
        tagged = ','.join(map(str, ids))
        out.append(f"delete from scorebook.games where game_type <> 'league' and (season, league) in ({divisions})"
                   + (f' and game_id not in ({tagged});' if tagged else ';'))
    for t, cols in COLUMNS.items():
        if rows[t]:
            values = ',\n'.join('(' + ','.join(lit(v) for v in r) + ')' for r in rows[t])
            out.append(f'insert into scorebook.{t} (season,league,game_id,{cols}) values\n{values};')
    return '\n'.join(out + ['commit;', ''])


def main():
    if len(sys.argv) not in (3, 4):
        sys.exit(__doc__)
    out = Path(sys.argv[2]).expanduser().resolve()
    check(REPO != out and REPO not in out.parents, 'the output folder must be outside the repository')
    data = load(Path(sys.argv[1]).expanduser())
    names = Names(data['box_scores'])
    tags = Path(sys.argv[3]).expanduser() if len(sys.argv) == 4 else None
    playoffs = load_playoffs(tags) if tags else None
    tournaments = load_tournaments(tags) if tags else None
    divisions = {season_league(g) for g in data['games_info']} | {division_of(t['date']) for t in tournaments or []}
    schedules = {k: league_games(*k) for k in divisions}
    rows, summary, left_out = build(data, schedules, names, playoffs, tournaments)
    check(summary, 'none of these games is on the league schedule')
    sql = to_sql(rows, playoffs, tournaments)
    found = names.leaks(sql)
    check(not found, f'{len(found)} pieces of player names are still in the upload')
    scorer = {r['scored_by'].strip().lower() for r in data['games_info'] if r['scored_by'].strip()}
    check(not any(s in sql.lower() for s in scorer), "the scorekeeper's name is in the upload")

    out.mkdir(parents=True, exist_ok=True)
    out.chmod(0o700)
    (out / 'upload.sql').write_text(sql)
    with open(out / 'player-names.csv', 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['jersey', 'initials', 'player'])
        for n, (j, i) in sorted(names.players.items(), key=lambda x: (x[1][0] is None, x[1][0] or 0)):
            w.writerow(['' if j is None else j, i, n])

    print('Season | Division | Game ID | Date | Opponent | Final | periods | box rows | chart points | plays | insights | league score')
    for s in summary:
        print(' | '.join(map(str, s)))
    for d in unused_tags(playoffs, summary):
        print('TAGGED AS A PLAYOFF GAME, but not in this dataset:', d)
    for g in left_out:
        print('LEFT OUT, not on the league schedule:', g)
    print('Players stored as:', ', '.join(names.label(n) for n in names.players))
    print(f'All checks passed. No player names in upload.sql ({len(sql):,} characters). Nothing uploaded.')


if __name__ == '__main__':
    main()

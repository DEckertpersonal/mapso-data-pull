"""Checks import_scorebook.py on a made-up game. Run: python3 -I scripts/test_import_scorebook.py"""
import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('imp', Path(__file__).with_name('import_scorebook.py'))
imp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(imp)

KEY = ('2026-27', 'G6-Gold')


def dataset(adjust=0):
    """Map-SO 5, Testville 2 (plus an optional scorekeeper correction). Player names are invented."""
    gid, them = 'g1', 2 + adjust
    info = dict.fromkeys(['venue', 'scheduled_start_local', 'scored_by', 'coverage_note', *imp.EXTRA], '')
    info.update(game_id=gid, game_date='2026-12-20', team='MAPSO', opponent='Testville', mapso_score='5',
                opponent_score=str(them), period_type='half', period_count='1', scoring_plays='3', lead_changes='0',
                ties_after_opening='0', largest_mapso_lead=str(5 - them), largest_opponent_lead='0', grade='6')
    period = dict.fromkeys(['mapso_fouls', 'opponent_fouls', 'mapso_30s_timeouts', 'opponent_30s_timeouts',
                            'mapso_full_timeouts', 'opponent_full_timeouts'], '0')
    period.update(game_id=gid, period_number='1', mapso_period_points='5', opponent_period_points=str(them))

    def box(team, kind, player='', jersey='', **stats):
        return {'game_id': gid, 'team': team, 'row_type': kind, 'player': player, 'jersey': jersey, 'plus_minus': '',
                **dict.fromkeys(imp.STATS, '0'), **{k: str(v) for k, v in stats.items()}}
    ours = dict(pts=5, fgm=2, fga=4, three_pm=1, three_pa=1, dreb=1, reb=2)
    theirs = dict(pts=them, fgm=1, fga=3)
    flow, plays, a, b = [], [], 0, 0
    steps = [('MAPSO', 3, 'made_shot'), ('Testville', 2, 'made_shot'), ('MAPSO', 2, 'made_shot')]
    if adjust:
        steps.append(('Testville', adjust, 'score_adjustment'))
    for i, (team, pts, kind) in enumerate(steps, 1):
        a, b = (a + pts, b) if team == 'MAPSO' else (a, b + pts)
        who = 'Zelda Quimby' if team == 'MAPSO' else ''
        score = {'game_id': gid, 'play_sequence': str(i), 'period_number': '1', 'event_type': kind,
                 'points_added': str(pts), 'mapso_score': str(a), 'opponent_score': str(b)}
        flow.append({**score, 'flow_sequence': str(i), 'point_type': 'score_adjustment' if pts < 0 else 'score',
                     'period_progress_x': str(i / 10), 'scoring_team': team, 'scorer': who})
        plays.append({**score, 'phase': '', 'team': team, 'player': who, 'pf_count': '',
                      'description': 'Zelda Q. makes a layup' if who else 'Shot made'})
    plays.append({**plays[-1], 'play_sequence': '9', 'event_type': 'rebound', 'team': 'MAPSO', 'points_added': '0',
                  'description': 'Rebound by Quimby'})
    return {'games_info': [info], 'period_scores': [period], 'mapso_score_flow': flow, 'play_by_play': plays,
            'recap_summaries': [], 'full_game_insights': [],
            'box_scores': [box('MAPSO', 'player', 'Zelda Quimby', '7', **ours), box('MAPSO', 'team_total', **ours),
                           box('Testville', 'unassigned', **theirs), box('Testville', 'team_total', **theirs)]}


def league(status='Final', home=5, away=2, opponent='Testville Blue'):
    return {KEY: [{'Game ID': 1, 'Date': '12/20/26', 'Home Team': 'Map-SO', 'Visiting Team': opponent,
                   'Home Score': home, 'Visiting Score': away, 'Game_Status': status}]}


def run(data, schedules, playoffs=None, tournaments=None):
    names = imp.Names(data['box_scores'])
    rows, summary, left_out = imp.build(data, schedules, names, playoffs, tournaments)
    return names, imp.to_sql(rows, playoffs, tournaments) if rows['games'] else '', summary, left_out


def tournament(date, gc_id, opponent, score, home_away='home'):
    return {'date': date, 'gc_id': gc_id, 'opponent': opponent, 'home_away': home_away, 'score': score}


LAST = ('2025-26', 'G5-Gold')


def last_season(*teams):
    """Last season's league games, for the team names only."""
    return {LAST: [{'Game ID': 1, 'Date': '1/10/26', 'Home Team': US, 'Visiting Team': t, 'Home Score': 1,
                    'Visiting Score': 0, 'Game_Status': 'Final'} for t in teams]}


US = 'Map-SO'


def playoff_dataset():
    data = dataset()
    data['games_info'][0].update(game_date='2026-02-18', grade='5')
    return data


ROUND_1 = {'2026-02-18': {'round': 'Round 1', 'home_away': 'home', 'score': (5, 2)}}


class Importer(unittest.TestCase):
    def test_no_names_in_the_upload(self):
        names, sql, summary, _ = run(dataset(), league())
        self.assertNotRegex(sql, '(?i)zelda|quimby')
        self.assertEqual(names.leaks(sql), [])
        self.assertIn('#7 ZQ makes a layup', sql)
        self.assertEqual(summary[0][-1], 'posted')

    def test_waits_for_the_league(self):
        _, sql, summary, _ = run(dataset(), league('To Be Played', 0, 0))
        self.assertTrue(summary[0][-1].startswith('WAITING'))
        self.assertIn('scorebook.release_status', sql)

    def test_stops_when_the_league_score_differs(self):
        with self.assertRaisesRegex(SystemExit, 'but the league has'):
            run(dataset(), league(home=6))

    def test_stops_when_the_numbers_do_not_add_up(self):
        data = dataset()
        data['box_scores'][1]['ftm'] = '1'
        with self.assertRaises(SystemExit):
            run(data, league())

    def test_scorekeeper_correction(self):
        self.assertEqual(len(run(dataset(adjust=-1), league(away=1))[2]), 1)

    def test_game_the_league_does_not_list(self):
        _, sql, summary, left_out = run(dataset(), {KEY: []})
        self.assertEqual((sql, summary, len(left_out)), ('', [], 1))

    def test_playoff_game(self):
        names, sql, summary, left_out = run(playoff_dataset(), last_season('Testville Blue', 'Other'), ROUND_1)
        self.assertEqual((len(summary), left_out), (1, []))
        self.assertEqual(summary[0][:3], ('2025-26', 'G5-Gold', 920260218))
        self.assertEqual(summary[0][4], 'Testville Blue')  # the league's spelling
        for s in ("'playoff'", "'Round 1'", "'home'", 'true'):
            self.assertIn(s, sql)
        self.assertEqual(names.leaks(sql), [])
        self.assertIn('select game_type from scorebook.games limit 0;', sql)

    def test_playoff_score_must_match(self):
        playoffs = {'2026-02-18': {**ROUND_1['2026-02-18'], 'score': (6, 2)}}
        with self.assertRaisesRegex(SystemExit, 'tag says'):
            run(playoff_dataset(), last_season('Testville Blue'), playoffs)

    def test_playoff_opponent_must_be_a_league_team(self):
        with self.assertRaisesRegex(SystemExit, 'not a team'):
            run(playoff_dataset(), last_season('Other'), ROUND_1)

    def test_playoff_opponent_must_be_one_team(self):
        with self.assertRaisesRegex(SystemExit, 'more than one'):
            run(playoff_dataset(), last_season('Testville Blue', 'Testville White'), ROUND_1)

    def test_round_from_note(self):
        self.assertEqual(imp.round_name('JBL Playoffs - Round 4 (Finals / Championship)'), 'Final')
        self.assertEqual(imp.round_name('Championship game'), 'Final')
        self.assertEqual(imp.round_name('JBL Playoffs - Round 2'), 'Round 2')
        self.assertEqual(imp.round_name('JBL Playoffs - Round 3 (semifinal)'), 'Semifinal')
        self.assertEqual(imp.round_name('Semi-finals'), 'Semifinal')

    def test_untagged_playoff_games_are_removed(self):
        tags = {**ROUND_1, '2026-03-14': {'round': 'Final', 'home_away': 'away', 'score': (1, 2)}}
        _, sql, _, _ = run(playoff_dataset(), last_season('Testville Blue'), tags)
        self.assertIn("delete from scorebook.games where game_type <> 'league' and (season, league) in "
                      "(('2025-26','G5-Gold')) and game_id not in (920260218,920260314);", sql)

    def test_all_tags_removed(self):
        rows, _, _ = imp.build(dataset(), league(), imp.Names(dataset()['box_scores']), {})
        self.assertIn("delete from scorebook.games where game_type <> 'league' and (season, league) in "
                      "(('2026-27','G6-Gold'));", imp.to_sql(rows, {}))

    def test_no_tags_leaves_playoff_games_alone(self):
        _, sql, _, _ = run(dataset(), league())
        self.assertNotIn("game_type <> 'league'", sql)

    def test_unused_tags(self):
        _, _, summary, _ = run(playoff_dataset(), last_season('Testville Blue'), ROUND_1)
        self.assertEqual(imp.unused_tags({**ROUND_1, '2026-03-14': {}}, summary), ['2026-03-14'])

    def test_league_game_type(self):
        _, sql, _, _ = run(dataset(), league())
        self.assertIn("'league',null,null,false", sql)

    def test_tournament_ids(self):
        tags = imp.number_tournaments([tournament('2026-11-27', 'b', 'Chatham', (39, 40)),
                                       tournament('2026-11-27', 'a', 'Westfield Blue 12U', (23, 25))])
        self.assertEqual([(t['gc_id'], t['id']) for t in tags], [('a', 8202611271), ('b', 8202611272)])

    def test_tournament_opponent_names(self):
        jbl = league()[KEY] + [{'Home Team': US, 'Visiting Team': t} for t in ('Chatham Blue', 'Westfield Blue', 'Westfield White')]
        self.assertEqual(imp.tournament_opponent('Chatham', jbl), 'Chatham Blue')
        self.assertEqual(imp.tournament_opponent('Westfield Blue 12U', jbl), 'Westfield Blue')
        self.assertEqual(imp.tournament_opponent('Westfield', jbl), 'Westfield')  # two teams: keep the name
        self.assertEqual(imp.tournament_opponent('Tinton Falls 6th Grade Travel 11U', jbl), 'Tinton Falls')
        self.assertEqual(imp.tournament_opponent('Wall', jbl), 'Wall')

    def test_tournament_with_stats(self):
        tags = imp.number_tournaments([tournament('2026-12-20', 'x', 'Testville', (5, 2))])
        names, sql, summary, left_out = run(dataset(), league(status='To Be Played', home=0, away=0, opponent='Other'), {}, tags)
        self.assertEqual((summary[0][2], summary[0][4], left_out), (8202612201, 'Testville', []))
        self.assertIn("'tournament',null,'home',true", sql)
        self.assertIn('insert into scorebook.box_scores', sql)
        self.assertEqual(names.leaks(sql), [])

    def test_score_only_tournament(self):
        tags = imp.number_tournaments([tournament('2026-11-08', 'w', 'Wall', (21, 30)),
                                       tournament('2026-02-16', 'n', 'North Brunswick', (23, 29), 'away')])
        _, sql, summary, _ = run(dataset(), league(), {}, tags)
        only = {s[2]: s for s in summary if s[2] != 1}
        self.assertEqual(set(only), {8202611081, 8202602161})
        self.assertEqual(only[8202602161][:2], ('2025-26', 'G5-Gold'))
        self.assertIn("(2026-27','G6-Gold',8202611081,'2026-11-08','Wall',21,30,null,null,null,null,null,null,null"[1:], sql)
        self.assertIn("'tournament',null,'away',true", sql)

    def test_tournament_score_must_match_to_use_stats(self):
        tags = imp.number_tournaments([tournament('2026-12-20', 'x', 'Testville', (6, 2))])
        with self.assertRaisesRegex(SystemExit, 'tag says'):
            run(dataset(), league(status='To Be Played', home=0, away=0, opponent='Other'), {}, tags)

    def test_season_and_division(self):
        self.assertEqual(imp.season_league({'game_date': '2026-02-13', 'grade': '5'}), ('2025-26', 'G5-Gold'))
        self.assertEqual(imp.season_league({'game_date': '2027-01-10'}), KEY)


if __name__ == '__main__':
    unittest.main()

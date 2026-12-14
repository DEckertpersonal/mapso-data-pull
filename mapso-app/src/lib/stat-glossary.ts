// What every Standings column means. Used by the Standings "?" button and the Data Dictionary screen.
// Rating definitions follow ~/Desktop/HANDOFF_team-ratings.md.

export interface StatInfo {
  key: string;
  name: string;
  meaning: string;
  how?: string;
  links?: { label: string; url: string }[];
}

const BREF = { label: 'Basketball-Reference glossary', url: 'https://www.basketball-reference.com/about/glossary.html' };
const SRS_DETAILS = { label: 'How SRS is calculated', url: 'https://www.sports-reference.com/blog/2015/03/srs-calculation-details/' };

export const STAT_GROUPS: { title: string; stats: StatInfo[] }[] = [
  {
    title: 'Record',
    stats: [
      { key: '#', name: 'Rank', meaning: 'Official division place: most points first, then most wins, then best point differential. Sorting by another column does not change it.' },
      { key: 'G', name: 'Games', meaning: 'Games played (completed games, forfeits included).' },
      { key: 'W', name: 'Wins', meaning: 'Games won.' },
      { key: 'L', name: 'Losses', meaning: 'Games lost.' },
      { key: 'PTS', name: 'Standings points', meaning: '3 for a win, 2 for a tie, 1 for a loss, 0 for a forfeit loss.' },
      { key: '%PTS', name: 'Percent of possible points', meaning: 'Standings points earned out of the most a team could have (3 per game played).', how: 'PTS ÷ (3 × G)' },
    ],
  },
  {
    title: 'Scoring',
    stats: [
      { key: 'PF', name: 'Points for', meaning: 'Total points scored in completed games.' },
      { key: 'PA', name: 'Points against', meaning: 'Total points opponents scored.' },
      { key: 'DIF', name: 'Point differential', meaning: 'Points scored minus points allowed.', how: 'PF − PA' },
      { key: 'PF/G', name: 'Points per game', meaning: 'Average points scored per game.', how: 'PF ÷ G' },
      { key: 'PA/G', name: 'Points allowed per game', meaning: 'Average points allowed per game.', how: 'PA ÷ G' },
      { key: 'DIF/G', name: 'Differential per game', meaning: 'Average winning (+) or losing (−) margin.', how: 'DIF ÷ G' },
    ],
  },
  {
    title: 'Ratings',
    stats: [
      {
        key: 'SOS',
        name: 'Strength of schedule',
        meaning: 'How good a team’s opponents have been, in points per game compared with an average team. Plus means a tough schedule.',
        how: 'SRS − average margin',
        links: [BREF, { label: 'Wikipedia: Strength of schedule', url: 'https://en.wikipedia.org/wiki/Strength_of_schedule' }],
      },
      {
        key: 'SRS',
        name: 'Simple Rating System',
        meaning: 'How many points per game better (+) or worse (−) than an average team, after allowing for who a team played. 0 is average.',
        how: 'Average margin + SOS, solved for every team at once',
        links: [BREF, SRS_DETAILS],
      },
      {
        key: 'SR20',
        name: 'SRS, blowouts capped at 20',
        meaning: 'Same as SRS, but no game counts as more than a 20-point margin, so one lopsided game can’t swing a rating.',
        links: [SRS_DETAILS],
      },
      {
        key: 'xW%',
        name: 'Expected win %',
        meaning: 'The win % a team’s points scored and allowed “should” produce. Above its real win % suggests close losses; below suggests close wins. Doesn’t allow for schedule.',
        how: 'PF^3.5 ÷ (PF^3.5 + PA^3.5)',
        links: [{ label: 'Wikipedia: Pythagorean expectation', url: 'https://en.wikipedia.org/wiki/Pythagorean_expectation' }],
      },
      {
        key: 'RPI',
        name: 'Rating Percentage Index',
        meaning: 'A win % weighted for schedule, from wins and losses only. .500 is about average.',
        how: '25% own win % + 50% opponents’ win % + 25% opponents’ opponents’ win %',
        links: [{ label: 'Wikipedia: Rating percentage index', url: 'https://en.wikipedia.org/wiki/Rating_percentage_index' }],
      },
    ],
  },
];

export const RATINGS_NOTE = 'Ratings use final scores only (forfeits count for wins and losses, not points) and get more reliable after 6–8 games.';

export type SlangRole =
  | 'filler'
  | 'quality_praise_or_goal'
  | 'broken_or_bad'
  | 'emphasis'
  | 'conservative_modifier'
  | 'uncertainty'
  | 'urgency'
  | 'shorthand';

export interface ContextualSlangEntry {
  term: string;
  role: SlangRole;
  defaultMeaning: string;
  /** Meaning when paired with an imperative verb (e.g., "make this UI fire") */
  imperativeMeaning?: string;
  /** Meaning when paired with a copula/praise statement (e.g., "this UI is fire") */
  declarativePraiseMeaning?: string;
  /** Meaning when paired with bug/failure cues (e.g., "going crazy") */
  failureMeaning?: string;
  keepInNormalized?: boolean;
}

/**
 * Extensible contextual slang dictionary.
 * New expressions can be added here without modifying the slang recognizer engine.
 */
export const CONTEXTUAL_SLANG_DICTIONARY: Record<string, ContextualSlangEntry> = {
  bro: { term: 'bro', role: 'filler', defaultMeaning: '' },
  bruh: { term: 'bruh', role: 'filler', defaultMeaning: '' },
  tbh: { term: 'tbh', role: 'filler', defaultMeaning: '' },
  ngl: { term: 'ngl', role: 'filler', defaultMeaning: '' },
  fr: { term: 'fr', role: 'emphasis', defaultMeaning: 'seriously' },
  lowkey: {
    term: 'lowkey',
    role: 'conservative_modifier',
    defaultMeaning: 'subtly',
  },
  highkey: {
    term: 'highkey',
    role: 'emphasis',
    defaultMeaning: 'strongly',
  },
  fire: {
    term: 'fire',
    role: 'quality_praise_or_goal',
    defaultMeaning: 'high-craft and visually impressive',
    imperativeMeaning: 'visually impressive and high quality',
    declarativePraiseMeaning: 'performing or looking great',
  },
  sick: {
    term: 'sick',
    role: 'quality_praise_or_goal',
    defaultMeaning: 'impressive and polished',
    imperativeMeaning: 'impressive and well-crafted',
    declarativePraiseMeaning: 'working or looking impressive',
  },
  insane: {
    term: 'insane',
    role: 'quality_praise_or_goal',
    defaultMeaning: 'exceptionally high quality',
    imperativeMeaning: 'exceptionally polished and impressive',
    declarativePraiseMeaning: 'exceptionally impressive',
    failureMeaning: 'erratic or broken',
  },
  goated: {
    term: 'goated',
    role: 'quality_praise_or_goal',
    defaultMeaning: 'top-tier and reliable',
    imperativeMeaning: 'top-tier in quality and ergonomics',
    declarativePraiseMeaning: 'working exceptionally well',
  },
  cracked: {
    term: 'cracked',
    role: 'quality_praise_or_goal',
    defaultMeaning: 'extremely capable and fast',
    imperativeMeaning: 'highly capable and performant',
    declarativePraiseMeaning: 'performing exceptionally well',
  },
  wild: {
    term: 'wild',
    role: 'quality_praise_or_goal',
    defaultMeaning: 'ambitious and distinctive',
    imperativeMeaning: 'ambitious and distinctive',
    failureMeaning: 'unpredictable or unstable',
  },
  crazy: {
    term: 'crazy',
    role: 'quality_praise_or_goal',
    defaultMeaning: 'ambitious and standout',
    imperativeMeaning: 'ambitious and high-impact',
    failureMeaning: 'erratic or out of control',
  },
  cooked: {
    term: 'cooked',
    role: 'broken_or_bad',
    defaultMeaning: 'severely broken or failing',
  },
  busted: {
    term: 'busted',
    role: 'broken_or_bad',
    defaultMeaning: 'broken or malfunctioning',
  },
  borked: {
    term: 'borked',
    role: 'broken_or_bad',
    defaultMeaning: 'broken or misconfigured',
  },
  bricked: {
    term: 'bricked',
    role: 'broken_or_bad',
    defaultMeaning: 'completely non-functional',
  },
  scuffed: {
    term: 'scuffed',
    role: 'broken_or_bad',
    defaultMeaning: 'poorly implemented or rough',
  },
  janky: {
    term: 'janky',
    role: 'broken_or_bad',
    defaultMeaning: 'unstable or rough',
  },
  mid: {
    term: 'mid',
    role: 'broken_or_bad',
    defaultMeaning: 'visually or functionally underwhelming',
  },
  trash: {
    term: 'trash',
    role: 'broken_or_bad',
    defaultMeaning: 'poor quality or broken',
  },
  garbage: {
    term: 'garbage',
    role: 'broken_or_bad',
    defaultMeaning: 'poor quality or broken',
  },
  ass: {
    term: 'ass',
    role: 'broken_or_bad',
    defaultMeaning: 'performing poorly',
  },
  clunky: {
    term: 'clunky',
    role: 'broken_or_bad',
    defaultMeaning: 'unergonomic or sluggish',
  },
  laggy: {
    term: 'laggy',
    role: 'broken_or_bad',
    defaultMeaning: 'experiencing latency or frame drops',
  },
  snappy: {
    term: 'snappy',
    role: 'quality_praise_or_goal',
    defaultMeaning: 'fast and responsive',
  },
  spaghetti: {
    term: 'spaghetti',
    role: 'broken_or_bad',
    defaultMeaning: 'poorly structured and tightly coupled',
  },
  idk: {
    term: 'idk',
    role: 'uncertainty',
    defaultMeaning: 'with an unknown root cause',
  },
  wtf: {
    term: 'wtf',
    role: 'uncertainty',
    defaultMeaning: 'unexpected broken behaviour',
  },
  rn: {
    term: 'rn',
    role: 'shorthand',
    defaultMeaning: 'currently',
  },
  asap: {
    term: 'asap',
    role: 'urgency',
    defaultMeaning: 'as a high priority',
  },
  af: {
    term: 'af',
    role: 'emphasis',
    defaultMeaning: 'significantly',
  },
  fe: { term: 'fe', role: 'shorthand', defaultMeaning: 'frontend' },
  be: { term: 'be', role: 'shorthand', defaultMeaning: 'backend' },
  db: { term: 'db', role: 'shorthand', defaultMeaning: 'database' },
  ui: {
    term: 'ui',
    role: 'shorthand',
    defaultMeaning: 'UI',
    keepInNormalized: true,
  },
  ux: {
    term: 'ux',
    role: 'shorthand',
    defaultMeaning: 'UX',
    keepInNormalized: true,
  },
  auth: { term: 'auth', role: 'shorthand', defaultMeaning: 'authentication' },
  perf: { term: 'perf', role: 'shorthand', defaultMeaning: 'performance' },
  deps: { term: 'deps', role: 'shorthand', defaultMeaning: 'dependencies' },
  repo: { term: 'repo', role: 'shorthand', defaultMeaning: 'repository' },
  prod: { term: 'prod', role: 'shorthand', defaultMeaning: 'production' },
  env: { term: 'env', role: 'shorthand', defaultMeaning: 'environment' },
  config: { term: 'config', role: 'shorthand', defaultMeaning: 'configuration' },
  docs: { term: 'docs', role: 'shorthand', defaultMeaning: 'documentation' },
  wrecking: {
    term: 'wrecking',
    role: 'broken_or_bad',
    defaultMeaning: 'breaking',
  },
  sucks: {
    term: 'sucks',
    role: 'broken_or_bad',
    defaultMeaning: 'performs poorly',
  },
};

export const SAFE_TYPO_MAP: Record<string, string> = {
  teh: 'the',
  websit: 'website',
  webiste: 'website',
  wepsite: 'website',
  animatons: 'animations',
  animtions: 'animations',
  responsiv: 'responsive',
  respnsive: 'responsive',
  databse: 'database',
  datbase: 'database',
  authentcation: 'authentication',
  authntication: 'authentication',
  compnent: 'component',
  componnt: 'component',
  javascrpt: 'javascript',
  typescrpt: 'typescript',
  performnce: 'performance',
  perfomance: 'performance',
  refactr: 'refactor',
  refacor: 'refactor',
  documntation: 'documentation',
  archtecture: 'architecture',
  profesional: 'professional',
  profeshonal: 'professional',
  dashbord: 'dashboard',
  dashbaord: 'dashboard',
  brokn: 'broken',
  borken: 'broken',
  wont: "won't",
  doesnt: "doesn't",
  dont: "don't",
  cant: "can't",
  isnt: "isn't",
  arent: "aren't",
  somthing: 'something',
  everythng: 'everything',
  funtion: 'function',
  functon: 'function',
  buton: 'button',
  buttn: 'button',
  navgation: 'navigation',
  setings: 'settings',
  deploymnt: 'deployment',
  optmize: 'optimize',
  optimze: 'optimize',
  improv: 'improve',
  imprv: 'improve',
  integraton: 'integration',
  serach: 'search',
  filtre: 'filter',
  paginaton: 'pagination',
  validaton: 'validation',
  midleware: 'middleware',
  endpont: 'endpoint',
  servr: 'server',
  clinet: 'client',
  controllr: 'controller',
  robtics: 'robotics',
  firmwre: 'firmware',
  microcontroler: 'microcontroller',
  portfolo: 'portfolio',
  protfolio: 'portfolio',
  buidl: 'build',
  buld: 'build',
  mke: 'make',
  plz: 'please',
  pls: 'please',
};

export interface SlangEntry {
  meaning: string;
  keepInNormalized?: boolean;
}

export const SLANG_EXPANSIONS: Record<string, SlangEntry> = Object.fromEntries(
  Object.entries(CONTEXTUAL_SLANG_DICTIONARY).map(([key, entry]) => [
    key,
    {
      meaning: entry.defaultMeaning,
      keepInNormalized: entry.keepInNormalized,
    },
  ])
);

export const PROFANITY_WORDS = new Set([
  'fuck',
  'fucking',
  'fucked',
  'fucker',
  'shit',
  'shitty',
  'bullshit',
  'bs',
  'damn',
  'dammit',
  'hell',
  'crap',
  'crappy',
  'ass',
  'asshole',
  'wtf',
  'stfu',
  'bitch',
  'bastard',
  'badass',
]);

export const VAGUE_TOKENS = new Set([
  'thing',
  'things',
  'stuff',
  'something',
  'anything',
  'everything',
  'it',
  'this',
  'that',
  'better',
  'good',
  'nice',
  'cool',
  'bad',
  'weird',
  'broken',
  'fix',
  'make',
  'do',
  'help',
  'pls',
  'please',
  'idk',
  'whatever',
  'bro',
  'bruh',
]);

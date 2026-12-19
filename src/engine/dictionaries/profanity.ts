export type ProfanityPolarity = 'negative' | 'positive' | 'emphatic' | 'neutral';

export interface ProfanityLexiconEntry {
  term: string;
  baseWeight: number; // 0.1 - 1.0 intensity contribution
  defaultPolarity: ProfanityPolarity;
  canBePositive: boolean;
}

export const PROFANITY_LEXICON: Record<string, ProfanityLexiconEntry> = {
  fuck: { term: 'fuck', baseWeight: 0.75, defaultPolarity: 'emphatic', canBePositive: true },
  fucking: { term: 'fucking', baseWeight: 0.75, defaultPolarity: 'emphatic', canBePositive: true },
  fucked: { term: 'fucked', baseWeight: 0.85, defaultPolarity: 'negative', canBePositive: false },
  fucker: { term: 'fucker', baseWeight: 0.8, defaultPolarity: 'negative', canBePositive: false },
  wtf: { term: 'wtf', baseWeight: 0.65, defaultPolarity: 'negative', canBePositive: false },
  shit: { term: 'shit', baseWeight: 0.6, defaultPolarity: 'neutral', canBePositive: true },
  shitty: { term: 'shitty', baseWeight: 0.75, defaultPolarity: 'negative', canBePositive: false },
  bullshit: { term: 'bullshit', baseWeight: 0.8, defaultPolarity: 'negative', canBePositive: false },
  bs: { term: 'bs', baseWeight: 0.6, defaultPolarity: 'negative', canBePositive: false },
  damn: { term: 'damn', baseWeight: 0.4, defaultPolarity: 'emphatic', canBePositive: true },
  dammit: { term: 'dammit', baseWeight: 0.65, defaultPolarity: 'negative', canBePositive: false },
  hell: { term: 'hell', baseWeight: 0.35, defaultPolarity: 'emphatic', canBePositive: true },
  crap: { term: 'crap', baseWeight: 0.5, defaultPolarity: 'negative', canBePositive: false },
  crappy: { term: 'crappy', baseWeight: 0.6, defaultPolarity: 'negative', canBePositive: false },
  ass: { term: 'ass', baseWeight: 0.45, defaultPolarity: 'emphatic', canBePositive: true },
  asshole: { term: 'asshole', baseWeight: 0.8, defaultPolarity: 'negative', canBePositive: false },
  stfu: { term: 'stfu', baseWeight: 0.9, defaultPolarity: 'negative', canBePositive: false },
  bitch: { term: 'bitch', baseWeight: 0.7, defaultPolarity: 'negative', canBePositive: false },
  bastard: { term: 'bastard', baseWeight: 0.7, defaultPolarity: 'negative', canBePositive: false },
  badass: { term: 'badass', baseWeight: 0.4, defaultPolarity: 'positive', canBePositive: true },
  af: { term: 'af', baseWeight: 0.35, defaultPolarity: 'emphatic', canBePositive: true },
};

export const POSITIVE_PROFANITY_PHRASES: RegExp[] = [
  /\b(?:cool|sick|clean|fast|good|great|awesome|insane|fire|dope|nice|solid)\s+as\s+(?:fuck|hell|shit)\b/i,
  /\bfuck\s+yeah\b/i,
  /\bhell\s+yeah\b/i,
  /\b(?:this|that)\s+shit\s+is\s+(?:fire|sick|clean|insane|goated|awesome|great|good|fast|working|solid)\b/i,
  /\bbadass\b/i,
];

export const SARCASM_PATTERNS: RegExp[] = [
  /\b(?:oh\s+great|yeah\s+great|super\s+helpful|awesome|fantastic|love\s+that|wonderful)\b[^.!?\n]{0,40}\b(?:crash|crashed|broken|broke|error|failed|failing|again|shit|fuck|bug|500|404)\b/i,
  /\b(?:thanks|nice\s+job)\b[^.!?\n]{0,30}\b(?:breaking|broke|crashing|ruining)\b/i,
];

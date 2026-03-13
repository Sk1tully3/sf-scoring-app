export const SCORING_THEME_MAX = {
  legacyCodebase: 40,
  engineeringOrgSize: 35,
  aiToolUsage: 25,
} as const

export type ScoreImpact = 'Strong' | 'Moderate' | 'Watch'

export type ScoreableAccount = {
  id: string
  companyName: string
  sourceLabel: string
  industry?: string
  website?: string
  linkedInUrl?: string
  employeeCount?: number
  engineeringHeadcount?: number
  country?: string
  accountOwner?: string
  notes?: string
}

export type AccountScoreTheme = {
  key: 'legacyCodebase' | 'engineeringOrgSize' | 'aiToolUsage'
  label: string
  score: number
  maxScore: number
  impact: ScoreImpact
  detail: string
  evidence: string[]
}

export type AccountScoreExplanation = {
  score: number
  summary: string
  nextStep: string
  themes: AccountScoreTheme[]
  missingSignals: string[]
}

const legacyKeywords = ['legacy', 'monolith', 'brownfield', 'technical debt', 'mainframe', 'older systems']
const modernizationKeywords = ['migration', 'modernization', 'rewrite', 'decomposition', 'upgrade', 'replatform']
const platformKeywords = ['platform', 'integration', 'multi-product', 'workflow', 'erp', 'internal systems']
const regulatedIndustries = ['fin', 'bank', 'insur', 'health', 'logistics', 'manufactur', 'telecom', 'government']
const aiToolKeywords = ['augment', 'github copilot', 'copilot', 'cursor', 'windsurf', 'codeium', 'tabnine']
const aiInterestKeywords = ['ai pilot', 'pilot', 'evaluating', 'evaluation', 'genai', 'llm', 'code assistant']
const devProductivityKeywords = ['developer productivity', 'devex', 'platform team', 'engineering leadership']

function normalizeText(value: string | undefined) {
  return value?.trim().toLowerCase() ?? ''
}

function hasKeyword(text: string, keywords: string[]) {
  return keywords.some((keyword) => text.includes(keyword))
}

function toImpact(score: number, maxScore: number): ScoreImpact {
  const ratio = score / maxScore

  if (ratio >= 0.68) {
    return 'Strong'
  }

  if (ratio >= 0.4) {
    return 'Moderate'
  }

  return 'Watch'
}

function buildLegacyTheme(account: ScoreableAccount): AccountScoreTheme {
  const notes = normalizeText(account.notes)
  const industry = normalizeText(account.industry)
  const evidence: string[] = []
  let score = 0

  if (notes && hasKeyword(notes, legacyKeywords)) {
    score += 16
    evidence.push('Notes reference legacy systems, monoliths, or technical debt.')
  }

  if (notes && hasKeyword(notes, modernizationKeywords)) {
    score += 12
    evidence.push('Notes point to migration, modernization, or rewrite work.')
  }

  if (notes && hasKeyword(notes, platformKeywords)) {
    score += 6
    evidence.push('Notes suggest a broad platform or integration surface area.')
  }

  if (industry && regulatedIndustries.some((keyword) => industry.includes(keyword))) {
    score += 4
    evidence.push(`Industry (${account.industry}) often comes with older interconnected systems.`)
  }

  if (account.engineeringHeadcount !== undefined || account.employeeCount !== undefined) {
    const sizeSignal = account.engineeringHeadcount ?? account.employeeCount ?? 0

    if (sizeSignal >= 500) {
      score += 6
      evidence.push('Company scale suggests a meaningful codebase footprint.')
    } else if (sizeSignal >= 150) {
      score += 3
      evidence.push('Team size hints at enough surface area for modernization pain to matter.')
    }
  }

  if (score === 0) {
    score = notes ? 8 : 6
    evidence.push(
      notes
        ? 'The record has context, but it lacks direct legacy-code language so this theme stays cautious.'
        : 'No direct modernization context was imported yet, so this theme uses weak default evidence.',
    )
  }

  score = Math.min(score, SCORING_THEME_MAX.legacyCodebase)

  return {
    key: 'legacyCodebase',
    label: 'Likely large legacy codebase',
    score,
    maxScore: SCORING_THEME_MAX.legacyCodebase,
    impact: toImpact(score, SCORING_THEME_MAX.legacyCodebase),
    detail:
      score >= 28
        ? 'Signals suggest meaningful modernization pressure and a large-enough software estate.'
        : score >= 16
          ? 'There are some legacy-code indicators, though the evidence is mixed.'
          : 'Legacy-code pressure is still weakly supported by the imported signal set.',
    evidence,
  }
}

function buildEngineeringTheme(account: ScoreableAccount): AccountScoreTheme {
  const evidence: string[] = []
  let score = 0

  if (account.engineeringHeadcount !== undefined) {
    if (account.engineeringHeadcount >= 1000) {
      score = 35
    } else if (account.engineeringHeadcount >= 500) {
      score = 31
    } else if (account.engineeringHeadcount >= 250) {
      score = 25
    } else if (account.engineeringHeadcount >= 100) {
      score = 18
    } else if (account.engineeringHeadcount >= 40) {
      score = 12
    } else {
      score = 8
    }

    evidence.push(`${account.engineeringHeadcount.toLocaleString('en-US')} engineers were imported directly.`)
  } else if (account.employeeCount !== undefined) {
    if (account.employeeCount >= 10000) {
      score = 26
    } else if (account.employeeCount >= 3000) {
      score = 21
    } else if (account.employeeCount >= 1000) {
      score = 15
    } else if (account.employeeCount >= 300) {
      score = 10
    } else {
      score = 7
    }

    evidence.push(
      `${account.employeeCount.toLocaleString('en-US')} total employees provide an indirect proxy because engineering headcount is missing.`,
    )
  } else {
    score = 6
    evidence.push('No headcount fields were imported, so rollout size is difficult to estimate.')
  }

  return {
    key: 'engineeringOrgSize',
    label: 'Engineering headcount / technical org size',
    score,
    maxScore: SCORING_THEME_MAX.engineeringOrgSize,
    impact: toImpact(score, SCORING_THEME_MAX.engineeringOrgSize),
    detail:
      score >= 24
        ? 'Org size looks large enough to support an initial rollout plus expansion motion.'
        : score >= 14
          ? 'Team size looks viable, though expansion may begin with a narrower pilot.'
          : 'Team size evidence is limited or points to a smaller rollout opportunity.',
    evidence,
  }
}

function buildAiTheme(account: ScoreableAccount): AccountScoreTheme {
  const context = normalizeText([account.notes, account.sourceLabel].filter(Boolean).join(' '))
  const evidence: string[] = []
  let score = 0

  if (context && hasKeyword(context, aiToolKeywords)) {
    score += 15
    evidence.push('Direct AI coding tool or vendor language was captured in the record.')
  }

  if (context && hasKeyword(context, aiInterestKeywords)) {
    score += 7
    evidence.push('The record suggests active evaluation, piloting, or experimentation with AI coding tools.')
  }

  if (context && hasKeyword(context, devProductivityKeywords)) {
    score += 3
    evidence.push('Developer productivity / platform leadership language strengthens the adoption case.')
  }

  if (score === 0 && (account.engineeringHeadcount ?? 0) >= 300) {
    score = 6
    evidence.push('Large engineering teams often trial copilots, but this record lacks direct proof so the score stays cautious.')
  }

  if (score === 0) {
    score = 4
    evidence.push('No direct AI coding tool signal was imported yet.')
  }

  score = Math.min(score, SCORING_THEME_MAX.aiToolUsage)

  return {
    key: 'aiToolUsage',
    label: 'Signs of AI coding tool usage',
    score,
    maxScore: SCORING_THEME_MAX.aiToolUsage,
    impact: toImpact(score, SCORING_THEME_MAX.aiToolUsage),
    detail:
      score >= 18
        ? 'There is good evidence that engineering teams are already using or piloting AI coding tools.'
        : score >= 10
          ? 'Interest is visible, but the record still reads as early-stage evaluation.'
          : 'AI-tool adoption is weakly supported and needs better evidence before prioritization.',
    evidence,
  }
}

function buildMissingSignals(account: ScoreableAccount) {
  const missingSignals: string[] = []

  if (!account.notes) {
    missingSignals.push('Notes / qualitative context')
  }

  if (account.engineeringHeadcount === undefined && account.employeeCount === undefined) {
    missingSignals.push('Headcount data')
  } else if (account.engineeringHeadcount === undefined) {
    missingSignals.push('Engineering headcount')
  }

  if (!account.industry) {
    missingSignals.push('Industry')
  }

  if (!account.website && !account.linkedInUrl) {
    missingSignals.push('Company links')
  }

  return missingSignals
}

function buildSummary(score: number, themes: AccountScoreTheme[], missingSignals: string[]) {
  const strongThemes = themes.filter((theme) => theme.impact === 'Strong').map((theme) => theme.label)

  if (score >= 80) {
    return strongThemes.length >= 2
      ? `High-fit account with clear strength in ${strongThemes.slice(0, 2).join(' and ')}.`
      : 'High-fit account with enough signal across all three themes to prioritize now.'
  }

  if (score >= 60) {
    return missingSignals.length > 0
      ? `Promising account, but missing ${missingSignals[0].toLowerCase()} keeps the ranking less certain.`
      : 'Promising account with a believable fit thesis, though one theme still needs more proof.'
  }

  return missingSignals.length > 0
    ? `Lower-confidence account today because ${missingSignals[0].toLowerCase()} is still missing and the visible signals are mixed.`
    : 'Lower-confidence account today because the visible signals are still mixed.'
}

function buildNextStep(themes: AccountScoreTheme[], missingSignals: string[]) {
  const weakestTheme = [...themes].sort((left, right) => left.score - right.score)[0]

  if (missingSignals.length > 0) {
    return `Enrich ${missingSignals[0].toLowerCase()} and then re-check the ${weakestTheme.label.toLowerCase()} theme.`
  }

  if (weakestTheme.key === 'aiToolUsage') {
    return 'Confirm whether engineering teams already have a copilot or AI coding evaluation underway.'
  }

  if (weakestTheme.key === 'legacyCodebase') {
    return 'Look for modernization, migration, or technical-debt programs to sharpen the legacy-code thesis.'
  }

  return 'Confirm engineering org size and the likely rollout footprint before prioritizing outreach.'
}

export function scoreAccount(account: ScoreableAccount): AccountScoreExplanation {
  const themes = [buildLegacyTheme(account), buildEngineeringTheme(account), buildAiTheme(account)]
  const score = themes.reduce((sum, theme) => sum + theme.score, 0)
  const missingSignals = buildMissingSignals(account)

  return {
    score,
    summary: buildSummary(score, themes, missingSignals),
    nextStep: buildNextStep(themes, missingSignals),
    themes,
    missingSignals,
  }
}
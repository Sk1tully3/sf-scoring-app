import type { OutreachContext } from './ingestion/types.js'
import type { AccountScoreTheme } from './scoring.js'

export type OutboundMessagingAccount = {
  id: string
  name: string
  summary: string
  nextStep: string
  factors: AccountScoreTheme[]
}

export type EmailDraftGuidance = {
  recipientLabel: string
  recipientTitle?: string
  subject: string
  body: string
  personalizationPoints: string[]
  reviewChecklist: string[]
}

function trimTrailingPunctuation(value: string) {
  return value.trim().replace(/[.!?]+$/g, '')
}

function firstNameOf(fullName: string) {
  return fullName.trim().split(/\s+/)[0] ?? fullName
}

function focusAreaForTheme(theme: AccountScoreTheme) {
  switch (theme.key) {
    case 'legacyCodebase':
      return 'modernization priorities'
    case 'engineeringOrgSize':
      return 'engineering leverage'
    case 'aiToolUsage':
      return 'AI coding rollout'
  }
}

export function buildOutboundEmailDraft(
  account: OutboundMessagingAccount,
  outreachContext: OutreachContext,
): EmailDraftGuidance {
  const sortedThemes = [...account.factors].sort((left, right) => right.score - left.score)
  const leadingTheme = sortedThemes[0]
  const supportingTheme = sortedThemes[1]
  const primaryContact = outreachContext.keyPeople.find((person) => person.isPrimaryContact) ?? outreachContext.keyPeople[0]
  const recipientLabel = primaryContact?.fullName ?? 'No primary contact captured'
  const recipientTitle = primaryContact?.title
  const greeting = primaryContact ? `Hi ${firstNameOf(primaryContact.fullName)},` : 'Hi there,'
  const subject = `Idea for ${account.name}: ${focusAreaForTheme(leadingTheme)}`
  const primaryReason = primaryContact?.reasonRelevant
    ? `${primaryContact.fullName}${primaryContact.title ? ` (${primaryContact.title})` : ''} looks especially relevant because ${trimTrailingPunctuation(primaryContact.reasonRelevant)}.`
    : primaryContact
      ? `${primaryContact.fullName}${primaryContact.title ? ` (${primaryContact.title})` : ''} looks like a sensible contact for this conversation.`
      : 'No primary contact was captured yet, so this draft stays generic until a specific owner is confirmed.'
  const noteLine = outreachContext.accountContextNote
    ? `Captured context suggests ${trimTrailingPunctuation(outreachContext.accountContextNote)}.`
    : `The visible account signals point to ${focusAreaForTheme(leadingTheme)} as a timely angle.`
  const body = [
    greeting,
    `I’m reaching out because ${account.name} appears to have active ${focusAreaForTheme(leadingTheme)}. ${primaryReason}`,
    `From the visible account signals, ${trimTrailingPunctuation(leadingTheme.detail)}. ${supportingTheme ? `There is also signal around ${supportingTheme.label.toLowerCase()}.` : ''}`.trim(),
    `${noteLine} Augment can help engineering teams move faster in large codebases while keeping modernization and AI-tool adoption work practical for the people doing the work.`,
    `Would it be unreasonable to compare notes for 15 minutes on how ${account.name} is approaching this today?`,
  ].join('\n\n')

  return {
    recipientLabel,
    recipientTitle,
    subject,
    body,
    personalizationPoints: [
      primaryContact?.reasonRelevant ? `${primaryContact.fullName}: ${trimTrailingPunctuation(primaryContact.reasonRelevant)}.` : undefined,
      outreachContext.accountContextNote ? `Captured note: ${trimTrailingPunctuation(outreachContext.accountContextNote)}.` : undefined,
      `Review angle: ${account.nextStep}`,
    ].filter((point): point is string => point !== undefined),
    reviewChecklist: [
      primaryContact
        ? `Confirm that ${primaryContact.fullName}${primaryContact.title ? ` is still the right ${primaryContact.title} contact` : ' is still the right contact'} before sending.`
        : 'Choose or capture a real owner before sending this draft.',
      'Replace any generic value-prop language with the exact initiative you can verify in the account context.',
      'Human review only: copy/edit the draft manually if you want to use it; this app does not send email.',
    ],
  }
}
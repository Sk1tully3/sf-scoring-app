import assert from 'node:assert/strict'
import test from 'node:test'

import { importSalesNavigatorCapture } from '../src/ingestion/index.js'
import { buildOutboundEmailDraft } from '../src/outboundMessaging.js'
import { scoreAccount } from '../src/scoring.js'

test('buildOutboundEmailDraft uses captured primary contact and outreach context', () => {
  const result = importSalesNavigatorCapture({
    salesNavigatorAccountUrl: 'linkedin.com/sales/company/24680',
    companyName: 'Northstar Health',
    industry: 'Healthtech',
    website: 'northstarhealth.com',
    employeeCountEstimate: '1200',
    accountContextNote: 'Platform modernization is active and AI tooling pilots are visible.',
    keyPeople: [
      {
        fullName: 'Taylor Platform VP',
        title: 'VP, Platform Engineering',
        reasonRelevant: 'Owns modernization and developer productivity work.',
        isPrimaryContact: true,
      },
    ],
  })
  const record = result.records[0]!
  const explanation = scoreAccount(record)
  const draft = buildOutboundEmailDraft(
    {
      id: record.id,
      name: record.companyName,
      summary: explanation.summary,
      nextStep: explanation.nextStep,
      factors: explanation.themes,
    },
    result.outreachContexts[0]!,
  )

  assert.match(draft.subject, /Northstar Health/)
  assert.equal(draft.recipientLabel, 'Taylor Platform VP')
  assert.equal(draft.recipientTitle, 'VP, Platform Engineering')
  assert.match(draft.body, /^Hi Taylor,/)
  assert.match(draft.body, /Platform modernization is active and AI tooling pilots are visible/)
  assert.ok(draft.personalizationPoints.some((point) => point.includes('Taylor Platform VP')))
  assert.ok(draft.reviewChecklist.some((item) => item.includes('does not send email')))
})

test('buildOutboundEmailDraft falls back to a generic recipient when no key people are captured', () => {
  const result = importSalesNavigatorCapture({
    salesNavigatorAccountUrl: 'linkedin.com/sales/company/55555',
    companyName: 'Fallback Labs',
  })
  const record = result.records[0]!
  const explanation = scoreAccount(record)
  const draft = buildOutboundEmailDraft(
    {
      id: record.id,
      name: record.companyName,
      summary: explanation.summary,
      nextStep: explanation.nextStep,
      factors: explanation.themes,
    },
    result.outreachContexts[0]!,
  )

  assert.equal(draft.recipientLabel, 'No primary contact captured')
  assert.match(draft.body, /^Hi there,/)
  assert.ok(draft.reviewChecklist.some((item) => item.includes('Choose or capture a real owner')))
})
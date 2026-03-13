import assert from 'node:assert/strict'
import test from 'node:test'

import { scoreAccount } from '../src/scoring.js'

test('scoreAccount produces a high score when all three themes have direct evidence', () => {
  const result = scoreAccount({
    id: 'acme',
    companyName: 'Acme Financial',
    sourceLabel: 'Sales Nav export',
    industry: 'Fintech',
    engineeringHeadcount: 1200,
    website: 'https://acme.example',
    notes:
      'Legacy modernization and migration work span a large platform. Engineering leadership is piloting GitHub Copilot and Augment.',
  })

  assert.ok(result.score >= 80)
  assert.equal(result.themes[0]?.impact, 'Strong')
  assert.equal(result.themes[1]?.impact, 'Strong')
  assert.notEqual(result.themes[2]?.impact, 'Watch')
})

test('scoreAccount stays usable when the record is incomplete', () => {
  const result = scoreAccount({
    id: 'sparse',
    companyName: 'Sparse Co',
    sourceLabel: 'Manual entry',
  })

  assert.ok(result.score > 0)
  assert.ok(result.missingSignals.includes('Notes / qualitative context'))
  assert.ok(result.nextStep.toLowerCase().includes('enrich'))
  assert.equal(result.themes.length, 3)
})
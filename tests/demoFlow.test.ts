import assert from 'node:assert/strict'
import test from 'node:test'

import { demoImportCsvText } from '../src/demoData.js'
import { importAccountsFromCsv } from '../src/ingestion/index.js'
import { scoreAccount } from '../src/scoring.js'

function rankImportedAccounts() {
  return importAccountsFromCsv(demoImportCsvText).records
    .map((record) => ({
      companyName: record.companyName,
      explanation: scoreAccount(record),
    }))
    .sort((left, right) => right.explanation.score - left.explanation.score)
}

test('demo import dataset loads cleanly through the CSV path', () => {
  const result = importAccountsFromCsv(demoImportCsvText)

  assert.equal(result.stats.imported, 5)
  assert.equal(result.stats.rejected, 0)
  assert.equal(result.stats.warnings, 0)
  assert.equal(result.records[0]?.sourceLabel, 'Reviewer demo import')
})

test('demo import dataset produces a stable high-priority ranking for review', () => {
  const ranked = rankImportedAccounts()

  assert.deepEqual(ranked.slice(0, 2).map((account) => account.companyName), [
    'Acme Financial',
    'Northstar Health',
  ])
  assert.ok(ranked[0]!.explanation.score > ranked[2]!.explanation.score)
  assert.ok(ranked[0]!.explanation.themes.every((theme) => theme.impact !== 'Watch'))
  assert.ok(
    ranked.some((account) => account.explanation.missingSignals.includes('Engineering headcount')),
  )
})
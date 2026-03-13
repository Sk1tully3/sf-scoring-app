import assert from 'node:assert/strict'
import test from 'node:test'

import {
  importAccountsFromCsv,
  importManualAccount,
  importSalesNavigatorCapture,
  parseCsvText,
  parseSalesNavigatorAccountUrls,
} from '../src/ingestion/index.js'

test('parseCsvText handles quoted commas and escaped quotes', () => {
  const parsed = parseCsvText('Company,Notes\n"Acme, Inc.","Quoted ""pilot"" note"')

  assert.deepEqual(parsed.headers, ['Company', 'Notes'])
  assert.deepEqual(parsed.rows, [['Acme, Inc.', 'Quoted "pilot" note']])
})

test('importAccountsFromCsv normalizes supported fields and reports warnings', () => {
  const result = importAccountsFromCsv([
    'Company,Employees,Engineering Headcount,Website,Notes,Unexpected',
    'Northstar Health,"1,200",150,northstarhealth.com,"Multi-product platform",ignored',
    'Acme Financial,900,1200,https://acme.example,Migration program,ignored',
  ].join('\n'))

  assert.equal(result.stats.imported, 2)
  assert.equal(result.stats.rejected, 0)
  assert.equal(result.records[0]?.employeeCount, 1200)
  assert.equal(result.records[0]?.engineeringHeadcount, 150)
  assert.equal(result.records[0]?.website, 'https://northstarhealth.com')
  assert.match(result.issues[0]?.message ?? '', /Ignored unsupported headers/)
  assert.ok(result.issues.some((issue) => issue.message.includes('greater than employee count')))
})

test('importAccountsFromCsv rejects rows missing the required company field', () => {
  const result = importAccountsFromCsv('Company,Industry\n,Fintech\nValid Co,Healthtech')

  assert.equal(result.stats.imported, 1)
  assert.equal(result.stats.rejected, 1)
  assert.ok(result.issues.some((issue) => issue.severity === 'error' && issue.rowNumber === 2))
})

test('importManualAccount keeps optional fields truly optional', () => {
  const result = importManualAccount({ companyName: 'Manual Prospect', sourceLabel: 'Manual shortlist' })

  assert.equal(result.stats.imported, 1)
  assert.deepEqual(result.records[0]?.missingOptionalFields.sort(), [
    'accountOwner',
    'country',
    'employeeCount',
    'engineeringHeadcount',
    'industry',
    'linkedInUrl',
    'notes',
    'website',
  ].sort())
  assert.equal(result.records[0]?.sourceLabel, 'Manual shortlist')
})

test('parseSalesNavigatorAccountUrls keeps only supported account URLs', () => {
  const result = parseSalesNavigatorAccountUrls([
    'https://www.linkedin.com/sales/company/123456',
    'linkedin.com/sales/lists/987654',
    'https://www.linkedin.com/sales/company/123456',
    'https://www.linkedin.com/sales/lead/abc',
    'https://www.linkedin.com/sales/account/7890',
  ].join('\n'))

  assert.deepEqual(result.validUrls.map((entry) => entry.normalizedUrl), [
    'https://www.linkedin.com/sales/company/123456',
    'https://www.linkedin.com/sales/account/7890',
  ])
  assert.ok(result.issues.some((issue) => issue.message.includes('Duplicate Sales Navigator account URL')))
  assert.ok(result.issues.some((issue) => issue.message.includes('Search, list, and person URLs are rejected')))
})

test('importSalesNavigatorCapture normalizes outreach context separately from scoring inputs', () => {
  const result = importSalesNavigatorCapture({
    salesNavigatorAccountUrl: 'linkedin.com/sales/company/24680',
    companyName: 'Northstar Health',
    industry: 'Healthtech',
    website: 'northstarhealth.com',
    employeeRangeText: '1,001-5,000 employees',
    employeeCountEstimate: '1200',
    hqLocationText: 'New York, United States',
    country: 'United States',
    accountContextNote: 'Platform modernization is active and AI tooling pilots are visible.',
    keyPeople: [
      {
        fullName: 'Taylor Platform VP',
        title: 'VP, Platform Engineering',
        profileUrl: 'linkedin.com/in/taylor-platform',
        reasonRelevant: 'Owns modernization and developer productivity work.',
        isPrimaryContact: true,
      },
      {
        fullName: 'Robin Engineering Director',
        title: 'Director, Engineering',
      },
    ],
  })

  assert.equal(result.stats.imported, 1)
  assert.equal(result.records[0]?.sourceLabel, 'Sales Navigator • manual capture')
  assert.equal(result.records[0]?.linkedInUrl, 'https://linkedin.com/sales/company/24680')
  assert.equal(result.records[0]?.employeeCount, 1200)
  assert.match(result.records[0]?.notes ?? '', /Sales Navigator employee range: 1,001-5,000 employees/)
  assert.equal(result.outreachContexts[0]?.companyName, 'Northstar Health')
  assert.equal(result.outreachContexts[0]?.channel, 'email')
  assert.equal(result.outreachContexts[0]?.keyPeople.length, 2)
  assert.equal(result.outreachContexts[0]?.keyPeople[0]?.isPrimaryContact, true)
})
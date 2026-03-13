import { parseCsvText } from './csv.js'
import {
  accountFieldDefinitions,
  optionalAccountFields,
  requiredAccountFields,
  resolveAccountField,
} from './schema.js'
import type {
  AccountFieldKey,
  AccountImportInput,
  ImportIssue,
  ImportResult,
  KeyPerson,
  KeyPersonInput,
  ImportSourceKind,
  NormalizedAccountRecord,
  OutreachContext,
  SalesNavigatorCaptureInput,
  SalesNavigatorImportResult,
  SalesNavigatorQueueResult,
} from './types.js'

export { parseCsvText } from './csv.js'
export { accountFieldDefinitions, optionalAccountFields, requiredAccountFields } from './schema.js'
export type {
  AccountFieldKey,
  AccountImportInput,
  ImportIssue,
  ImportResult,
  KeyPerson,
  KeyPersonInput,
  ImportSourceKind,
  NormalizedAccountRecord,
  OutreachContext,
  SalesNavigatorCaptureInput,
  SalesNavigatorImportResult,
  SalesNavigatorQueueResult,
} from './types.js'

type ImportAccountInputsOptions = {
  rowOffset?: number
}

function finalizeImportResult(
  received: number,
  records: NormalizedAccountRecord[],
  issues: ImportIssue[],
): ImportResult {
  const warningCount = issues.filter((issue) => issue.severity === 'warning').length

  return {
    records,
    issues,
    stats: {
      received,
      imported: records.length,
      rejected: Math.max(received - records.length, 0),
      warnings: warningCount,
    },
  }
}

function finalizeSalesNavigatorImportResult(
  received: number,
  records: NormalizedAccountRecord[],
  outreachContexts: OutreachContext[],
  issues: ImportIssue[],
): SalesNavigatorImportResult {
  return {
    ...finalizeImportResult(received, records, issues),
    outreachContexts,
  }
}

function normalizeText(value: string | number | undefined) {
  if (value === undefined) {
    return undefined
  }

  const normalized = String(value).trim().replace(/\s+/g, ' ')
  return normalized.length > 0 ? normalized : undefined
}

function normalizeLongText(value: string | number | undefined) {
  if (value === undefined) {
    return undefined
  }

  const normalized = String(value).trim().replace(/\s+/g, ' ')
  return normalized.length > 0 ? normalized : undefined
}

function normalizeUrl(value: string | number | undefined, label: string, rowNumber: number, issues: ImportIssue[]) {
  const normalized = normalizeText(value)

  if (!normalized) {
    return undefined
  }

  const withProtocol = /^https?:\/\//i.test(normalized) ? normalized : `https://${normalized}`

  try {
    const parsed = new URL(withProtocol)
    return parsed.toString().replace(/\/$/, '')
  } catch {
    issues.push({
      rowNumber,
      severity: 'warning',
      message: `${label} could not be fully normalized and was kept as entered.`,
    })

    return normalized
  }
}

function normalizeSalesNavigatorAccountUrl(
  value: string | number | undefined,
  rowNumber: number,
  issues: ImportIssue[],
) {
  const normalized = normalizeText(value)

  if (!normalized) {
    issues.push({
      rowNumber,
      severity: 'error',
      message: 'Sales Navigator account URL is required.',
    })
    return undefined
  }

  const withProtocol = /^https?:\/\//i.test(normalized) ? normalized : `https://${normalized}`

  try {
    const parsed = new URL(withProtocol)
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '')
    const pathname = parsed.pathname.replace(/\/+$/, '').toLowerCase()

    if (hostname !== 'linkedin.com') {
      issues.push({
        rowNumber,
        severity: 'error',
        message: 'Sales Navigator intake only accepts linkedin.com account URLs.',
      })
      return undefined
    }

    if (/^\/sales\/(search|saved-searches|lists?|lead|people)\b/.test(pathname)) {
      issues.push({
        rowNumber,
        severity: 'error',
        message: 'Only Sales Navigator account URLs are supported. Search, list, and person URLs are rejected.',
      })
      return undefined
    }

    if (!/^\/sales\/(company|account)\//.test(pathname)) {
      issues.push({
        rowNumber,
        severity: 'error',
        message: 'The URL must point to a single Sales Navigator account/company page.',
      })
      return undefined
    }

    parsed.hash = ''
    return parsed.toString().replace(/\/$/, '')
  } catch {
    issues.push({
      rowNumber,
      severity: 'error',
      message: 'Sales Navigator account URL must be a valid URL.',
    })
    return undefined
  }
}

function normalizeCount(
  value: string | number | undefined,
  label: string,
  rowNumber: number,
  issues: ImportIssue[],
) {
  if (value === undefined) {
    return undefined
  }

  const normalized = normalizeText(value)

  if (!normalized) {
    return undefined
  }

  const lower = normalized.toLowerCase().replace(/employees?|engineers?|developers?|devs?/g, '').trim()
  const shorthandMatch = lower.match(/^([0-9]+(?:\.[0-9]+)?)\s*k$/)
  const numericText = shorthandMatch ? shorthandMatch[1] : lower.replace(/[^0-9.]/g, '')
  const multiplier = shorthandMatch ? 1000 : 1

  if (!numericText) {
    issues.push({
      rowNumber,
      severity: 'warning',
      message: `${label} must be numeric to normalize. Received “${normalized}”.`,
    })
    return undefined
  }

  const parsed = Number(numericText)

  if (!Number.isFinite(parsed) || parsed < 0) {
    issues.push({
      rowNumber,
      severity: 'warning',
      message: `${label} must be numeric to normalize. Received “${normalized}”.`,
    })
    return undefined
  }

  return Math.round(parsed * multiplier)
}

function buildSalesNavigatorNotes(input: SalesNavigatorCaptureInput) {
  const accountContextNote = normalizeLongText(input.accountContextNote)
  const employeeRangeText = normalizeText(input.employeeRangeText)
  const hqLocationText = normalizeText(input.hqLocationText)
  const noteParts = [
    accountContextNote,
    employeeRangeText ? `Sales Navigator employee range: ${employeeRangeText}` : undefined,
    hqLocationText ? `Sales Navigator HQ/location: ${hqLocationText}` : undefined,
  ].filter((part): part is string => part !== undefined)

  return {
    accountContextNote,
    notes: noteParts.length > 0 ? noteParts.join(' • ') : undefined,
  }
}

function normalizeKeyPeople(inputs: KeyPersonInput[] | undefined, rowNumber: number, issues: ImportIssue[]) {
  const normalizedPeople: KeyPerson[] = []

  inputs?.forEach((input, index) => {
    const fullName = normalizeText(input.fullName)
    const title = normalizeText(input.title)
    const reasonRelevant = normalizeLongText(input.reasonRelevant)
    const profileUrl = normalizeUrl(input.profileUrl, `Key person ${index + 1} profile URL`, rowNumber, issues)
    const hasAnyValue = Boolean(fullName || title || reasonRelevant || profileUrl || input.isPrimaryContact)

    if (!hasAnyValue) {
      return
    }

    if (!fullName) {
      issues.push({
        rowNumber,
        severity: 'warning',
        message: `Key person ${index + 1} was ignored because full name is required when adding a person.`,
      })
      return
    }

    if (normalizedPeople.length >= 3) {
      issues.push({
        rowNumber,
        severity: 'warning',
        message: 'Only the first 3 key people are kept for Wave 1 outreach context.',
      })
      return
    }

    normalizedPeople.push({
      fullName,
      title,
      profileUrl,
      reasonRelevant,
      isPrimaryContact: input.isPrimaryContact === true,
    })
  })

  const primaryContactIndexes = normalizedPeople
    .map((person, index) => (person.isPrimaryContact ? index : -1))
    .filter((index) => index >= 0)

  if (primaryContactIndexes.length > 1) {
    issues.push({
      rowNumber,
      severity: 'warning',
      message: 'Only the first selected primary contact was kept.',
    })

    normalizedPeople.forEach((person, index) => {
      person.isPrimaryContact = index === primaryContactIndexes[0]
    })
  }

  return normalizedPeople
}

function toRecordId(name: string, existingIds: Set<string>) {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'account'

  let candidate = base
  let suffix = 2

  while (existingIds.has(candidate)) {
    candidate = `${base}-${suffix}`
    suffix += 1
  }

  existingIds.add(candidate)
  return candidate
}

function defaultSourceLabel(sourceType: ImportSourceKind) {
  switch (sourceType) {
    case 'csv':
      return 'CSV import'
    case 'manual':
    default:
      return 'Manual entry'
  }
}

function normalizeAccountRecord(
  input: AccountImportInput,
  sourceType: ImportSourceKind,
  rowNumber: number,
  existingIds: Set<string>,
) {
  const issues: ImportIssue[] = []
  const companyName = normalizeText(input.companyName)

  if (!companyName) {
    issues.push({
      rowNumber,
      severity: 'error',
      message: `${requiredAccountFields[0].label} is required.`,
    })

    return { issues }
  }

  const employeeCount = normalizeCount(input.employeeCount, 'Employee count', rowNumber, issues)
  const engineeringHeadcount = normalizeCount(
    input.engineeringHeadcount,
    'Engineering headcount',
    rowNumber,
    issues,
  )

  if (
    employeeCount !== undefined &&
    engineeringHeadcount !== undefined &&
    engineeringHeadcount > employeeCount
  ) {
    issues.push({
      rowNumber,
      severity: 'warning',
      message: 'Engineering headcount is greater than employee count. Verify the imported numbers.',
    })
  }

  const sourceRecordId = normalizeText(input.sourceRecordId)
  const record: NormalizedAccountRecord = {
    id: toRecordId(sourceRecordId ?? companyName, existingIds),
    sourceRecordId,
    companyName,
    sourceType,
    sourceLabel: normalizeText(input.sourceLabel) ?? defaultSourceLabel(sourceType),
    industry: normalizeText(input.industry),
    website: normalizeUrl(input.website, 'Website', rowNumber, issues),
    linkedInUrl: normalizeUrl(input.linkedInUrl, 'LinkedIn URL', rowNumber, issues),
    employeeCount,
    engineeringHeadcount,
    country: normalizeText(input.country),
    accountOwner: normalizeText(input.accountOwner),
    notes: normalizeLongText(input.notes),
    missingOptionalFields: [],
    warnings: [],
  }

  record.missingOptionalFields = optionalAccountFields
    .map((field) => field.key)
    .filter((fieldKey) => record[fieldKey] === undefined)

  record.warnings = issues.filter((issue) => issue.severity === 'warning').map((issue) => issue.message)

  return { record, issues }
}

export function importAccountInputs(
  inputs: AccountImportInput[],
  sourceType: ImportSourceKind,
  options: ImportAccountInputsOptions = {},
): ImportResult {
  const rowOffset = options.rowOffset ?? 1
  const issues: ImportIssue[] = []
  const existingIds = new Set<string>()
  const records: NormalizedAccountRecord[] = []

  inputs.forEach((input, index) => {
    const normalized = normalizeAccountRecord(input, sourceType, index + rowOffset, existingIds)
    issues.push(...normalized.issues)

    if (normalized.record) {
      records.push(normalized.record)
    }
  })

  return finalizeImportResult(inputs.length, records, issues)
}

export function importAccountsFromCsv(text: string): ImportResult {
  const parsedCsv = parseCsvText(text)

  if (parsedCsv.headers.length === 0) {
    return finalizeImportResult(0, [], [
      { rowNumber: 1, severity: 'error', message: 'CSV import is empty.' },
    ])
  }

  const issues: ImportIssue[] = []
  const mappedHeaders = parsedCsv.headers.map((header) => resolveAccountField(header))
  const recognizedHeaders = mappedHeaders.filter((header): header is AccountFieldKey => header !== undefined)

  if (!recognizedHeaders.includes('companyName')) {
    return finalizeImportResult(parsedCsv.rows.length, [], [
      {
        rowNumber: 1,
        severity: 'error',
        message:
          'CSV must include a company name column. Supported aliases include Company, Company Name, Account Name, and Name.',
      },
    ])
  }

  const ignoredHeaders = parsedCsv.headers.filter((header, index) => {
    return header.trim().length > 0 && mappedHeaders[index] === undefined
  })

  if (ignoredHeaders.length > 0) {
    issues.push({
      rowNumber: 1,
      severity: 'warning',
      message: `Ignored unsupported headers: ${ignoredHeaders.join(', ')}.`,
    })
  }

  const seenFields = new Set<AccountFieldKey>()
  const uniqueHeaderMap = mappedHeaders.map((fieldKey, index) => {
    if (!fieldKey) {
      return undefined
    }

    if (seenFields.has(fieldKey)) {
      issues.push({
        rowNumber: 1,
        severity: 'warning',
        message: `Duplicate header “${parsedCsv.headers[index]}” was ignored after the first match for ${accountFieldDefinitions.find((field) => field.key === fieldKey)?.label ?? fieldKey}.`,
      })
      return undefined
    }

    seenFields.add(fieldKey)
    return fieldKey
  })

  const inputs: AccountImportInput[] = []

  parsedCsv.rows.forEach((row) => {
    const input: AccountImportInput = {}

    uniqueHeaderMap.forEach((fieldKey, fieldIndex) => {
      if (!fieldKey) {
        return
      }

      input[fieldKey] = row[fieldIndex] ?? ''
    })

    const hasRecognizedValue = Object.values(input).some((value) => normalizeText(value) !== undefined)

    if (!hasRecognizedValue) {
      return
    }

    inputs.push(input)
  })

  const result = importAccountInputs(inputs, 'csv', { rowOffset: 2 })

  return finalizeImportResult(parsedCsv.rows.length, result.records, [...issues, ...result.issues])
}

export function importManualAccount(input: AccountImportInput, existingRecordIds: string[] = []): ImportResult {
  const existingIds = new Set(existingRecordIds)
  const normalized = normalizeAccountRecord(input, 'manual', 1, existingIds)

  return finalizeImportResult(1, normalized.record ? [normalized.record] : [], normalized.issues)
}

export function parseSalesNavigatorAccountUrls(text: string): SalesNavigatorQueueResult {
  const issues: ImportIssue[] = []
  const validUrls: SalesNavigatorQueueResult['validUrls'] = []
  const seenUrls = new Set<string>()
  const lines = text.split(/\r?\n/)

  if (!lines.some((line) => line.trim().length > 0)) {
    return {
      validUrls,
      issues: [{ rowNumber: 1, severity: 'error', message: 'Paste at least one Sales Navigator account URL.' }],
    }
  }

  lines.forEach((line, index) => {
    const rawUrl = line.trim()

    if (!rawUrl) {
      return
    }

    const normalizedUrl = normalizeSalesNavigatorAccountUrl(rawUrl, index + 1, issues)

    if (!normalizedUrl) {
      return
    }

    if (seenUrls.has(normalizedUrl)) {
      issues.push({
        rowNumber: index + 1,
        severity: 'warning',
        message: 'Duplicate Sales Navigator account URL was ignored.',
      })
      return
    }

    seenUrls.add(normalizedUrl)
    validUrls.push({ rawUrl, normalizedUrl, lineNumber: index + 1 })
  })

  return {
    validUrls,
    issues,
  }
}

export function importSalesNavigatorCapture(
  input: SalesNavigatorCaptureInput,
  existingRecordIds: string[] = [],
): SalesNavigatorImportResult {
  const issues: ImportIssue[] = []
  const salesNavigatorAccountUrl = normalizeSalesNavigatorAccountUrl(input.salesNavigatorAccountUrl, 1, issues)

  if (!salesNavigatorAccountUrl) {
    return finalizeSalesNavigatorImportResult(1, [], [], issues)
  }

  const { accountContextNote, notes } = buildSalesNavigatorNotes(input)
  const existingIds = new Set(existingRecordIds)
  const normalized = normalizeAccountRecord(
    {
      companyName: input.companyName,
      sourceLabel: 'Sales Navigator • manual capture',
      industry: input.industry,
      website: input.website,
      linkedInUrl: salesNavigatorAccountUrl,
      employeeCount: input.employeeCountEstimate,
      country: input.country,
      notes,
    },
    'manual',
    1,
    existingIds,
  )

  issues.push(...normalized.issues)

  if (!normalized.record) {
    return finalizeSalesNavigatorImportResult(1, [], [], issues)
  }

  const keyPeople = normalizeKeyPeople(input.keyPeople, 1, issues)
  normalized.record.warnings = issues
    .filter((issue) => issue.severity === 'warning')
    .map((issue) => issue.message)

  const outreachContext: OutreachContext = {
    accountId: normalized.record.id,
    salesNavigatorAccountUrl,
    companyName: normalized.record.companyName,
    accountContextNote,
    keyPeople,
    channel: 'email',
  }

  return finalizeSalesNavigatorImportResult(1, [normalized.record], [outreachContext], issues)
}
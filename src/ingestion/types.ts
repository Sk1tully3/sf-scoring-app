export type ImportSourceKind = 'csv' | 'manual'

export type AccountFieldKey =
  | 'companyName'
  | 'sourceLabel'
  | 'industry'
  | 'website'
  | 'linkedInUrl'
  | 'employeeCount'
  | 'engineeringHeadcount'
  | 'country'
  | 'accountOwner'
  | 'notes'

export type AccountFieldDefinition = {
  key: AccountFieldKey
  label: string
  required: boolean
  description: string
  aliases: string[]
}

export type AccountImportInput = Partial<Record<AccountFieldKey, string | number>> & {
  sourceRecordId?: string
}

export type ImportIssue = {
  rowNumber: number
  severity: 'error' | 'warning'
  message: string
}

export type NormalizedAccountRecord = {
  id: string
  sourceRecordId?: string
  companyName: string
  sourceType: ImportSourceKind
  sourceLabel: string
  industry?: string
  website?: string
  linkedInUrl?: string
  employeeCount?: number
  engineeringHeadcount?: number
  country?: string
  accountOwner?: string
  notes?: string
  missingOptionalFields: AccountFieldKey[]
  warnings: string[]
}

export type ImportResult = {
  records: NormalizedAccountRecord[]
  issues: ImportIssue[]
  stats: {
    received: number
    imported: number
    rejected: number
    warnings: number
  }
}

export type KeyPersonInput = {
  fullName?: string
  title?: string
  profileUrl?: string
  reasonRelevant?: string
  isPrimaryContact?: boolean
}

export type KeyPerson = {
  fullName: string
  title?: string
  profileUrl?: string
  reasonRelevant?: string
  isPrimaryContact?: boolean
}

export type OutreachContext = {
  accountId: string
  salesNavigatorAccountUrl: string
  companyName: string
  accountContextNote?: string
  keyPeople: KeyPerson[]
  channel: 'email'
}

export type SalesNavigatorAccountUrlCandidate = {
  rawUrl: string
  normalizedUrl: string
  lineNumber: number
}

export type SalesNavigatorQueueResult = {
  validUrls: SalesNavigatorAccountUrlCandidate[]
  issues: ImportIssue[]
}

export type SalesNavigatorCaptureInput = {
  salesNavigatorAccountUrl: string
  companyName: string
  industry?: string | number
  website?: string | number
  employeeRangeText?: string | number
  employeeCountEstimate?: string | number
  hqLocationText?: string | number
  country?: string | number
  accountContextNote?: string | number
  keyPeople?: KeyPersonInput[]
}

export type SalesNavigatorImportResult = ImportResult & {
  outreachContexts: OutreachContext[]
}
import type { AccountFieldDefinition, AccountFieldKey } from './types.js'

export const accountFieldDefinitions: AccountFieldDefinition[] = [
  {
    key: 'companyName',
    label: 'Company name',
    required: true,
    description: 'Primary account/company display name used everywhere in the UI.',
    aliases: ['company name', 'company', 'account name', 'account', 'name', 'organization'],
  },
  {
    key: 'sourceLabel',
    label: 'Source label',
    required: false,
    description: 'Friendly label for where the row came from, such as CRM export or manual entry.',
    aliases: ['source', 'source label', 'import source', 'crm source'],
  },
  {
    key: 'industry',
    label: 'Industry',
    required: false,
    description: 'Industry or vertical used for quick segmentation.',
    aliases: ['industry', 'vertical', 'segment'],
  },
  {
    key: 'website',
    label: 'Website',
    required: false,
    description: 'Company website or domain for later enrichment.',
    aliases: ['website', 'company website', 'domain', 'url'],
  },
  {
    key: 'linkedInUrl',
    label: 'LinkedIn URL',
    required: false,
    description: 'LinkedIn company URL when available from Sales Navigator or CRM exports.',
    aliases: ['linkedin url', 'linkedin', 'linkedin company url', 'sales navigator url'],
  },
  {
    key: 'employeeCount',
    label: 'Employee count',
    required: false,
    description: 'Total company headcount. Numeric text is normalized when possible.',
    aliases: ['employee count', 'employees', 'company headcount', 'headcount', 'total employees'],
  },
  {
    key: 'engineeringHeadcount',
    label: 'Engineering headcount',
    required: false,
    description: 'Engineering/developer team size when known.',
    aliases: ['engineering headcount', 'eng headcount', 'engineers', 'developer count'],
  },
  {
    key: 'country',
    label: 'Country',
    required: false,
    description: 'HQ or operating country when it is available in the source data.',
    aliases: ['country', 'hq country', 'headquarters country'],
  },
  {
    key: 'accountOwner',
    label: 'Account owner',
    required: false,
    description: 'Owner or rep responsible for the record.',
    aliases: ['account owner', 'owner', 'crm owner', 'rep'],
  },
  {
    key: 'notes',
    label: 'Notes',
    required: false,
    description: 'Free-form notes or context preserved for later scoring and outreach prep.',
    aliases: ['notes', 'account notes', 'summary', 'description', 'context'],
  },
]

export const requiredAccountFields = accountFieldDefinitions.filter((field) => field.required)
export const optionalAccountFields = accountFieldDefinitions.filter((field) => !field.required)

const fieldAliasEntries = accountFieldDefinitions.flatMap((field) =>
  field.aliases.map((alias) => [normalizeHeader(alias), field.key] as const),
)

const fieldAliasMap = new Map<string, AccountFieldKey>(fieldAliasEntries)

export function normalizeHeader(header: string) {
  return header.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ')
}

export function resolveAccountField(header: string) {
  return fieldAliasMap.get(normalizeHeader(header))
}
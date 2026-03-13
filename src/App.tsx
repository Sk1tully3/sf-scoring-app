import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import './App.css'
import { demoAccounts, demoImportCsvFileName, demoImportCsvText } from './demoData'
import {
  accountFieldDefinitions,
  importAccountsFromCsv,
  importManualAccount,
  importSalesNavigatorCapture,
  parseSalesNavigatorAccountUrls,
  type ImportIssue,
  type ImportResult,
  type OutreachContext,
  type NormalizedAccountRecord,
} from './ingestion'
import { buildOutboundEmailDraft } from './outboundMessaging'
import { SCORING_THEME_MAX, scoreAccount, type AccountScoreTheme, type ScoreableAccount } from './scoring'

type ManualFormState = {
  companyName: string
  sourceLabel: string
  industry: string
  website: string
  linkedInUrl: string
  employeeCount: string
  engineeringHeadcount: string
  country: string
  accountOwner: string
  notes: string
}

type SalesNavigatorQueueItem = {
  id: string
  rawUrl: string
  normalizedUrl: string
  lineNumber: number
}

type SalesNavigatorKeyPersonFormState = {
  fullName: string
  title: string
  profileUrl: string
  reasonRelevant: string
}

type SalesNavigatorFormState = {
  companyName: string
  industry: string
  website: string
  employeeRangeText: string
  employeeCountEstimate: string
  hqLocationText: string
  country: string
  accountContextNote: string
  keyPeople: SalesNavigatorKeyPersonFormState[]
  primaryContactIndex: number | null
}

type DisplayAccount = {
  id: string
  name: string
  source: string
  scoreLabel: string
  scoreValue: number
  industry: string
  headcount: string
  summary: string
  nextStep: string
  factors: AccountScoreTheme[]
  details: Array<{ label: string; value: string }>
  missingSignals: string[]
  missingOptionalLabels: string[]
  importWarnings: string[]
  outreachContext?: OutreachContext
}

type ImportActivity = {
  label: string
  imported: number
  rejected: number
  warnings: number
  issues: ImportIssue[]
}

const emptyManualForm: ManualFormState = {
  companyName: '',
  sourceLabel: 'Manual entry',
  industry: '',
  website: '',
  linkedInUrl: '',
  employeeCount: '',
  engineeringHeadcount: '',
  country: '',
  accountOwner: '',
  notes: '',
}

function createEmptySalesNavigatorForm(): SalesNavigatorFormState {
  return {
    companyName: '',
    industry: '',
    website: '',
    employeeRangeText: '',
    employeeCountEstimate: '',
    hqLocationText: '',
    country: '',
    accountContextNote: '',
    keyPeople: Array.from({ length: 3 }, () => ({
      fullName: '',
      title: '',
      profileUrl: '',
      reasonRelevant: '',
    })),
    primaryContactIndex: null,
  }
}

const fieldLabelLookup = Object.fromEntries(
  accountFieldDefinitions.map((field) => [field.key, field.label]),
) as Record<string, string>

function formatCount(value: number) {
  return new Intl.NumberFormat('en-US').format(value)
}

function compareAccounts(left: DisplayAccount, right: DisplayAccount) {
  return right.scoreValue - left.scoreValue || left.name.localeCompare(right.name)
}

function formatHeadcount(account: ScoreableAccount) {
  if (account.engineeringHeadcount !== undefined) {
    return `${formatCount(account.engineeringHeadcount)} engineers`
  }

  if (account.employeeCount !== undefined) {
    return `${formatCount(account.employeeCount)} employees`
  }

  return 'Headcount not provided'
}

function buildAccountDetails(account: ScoreableAccount) {
  return [
    account.website ? { label: 'Website', value: account.website } : undefined,
    account.linkedInUrl ? { label: 'LinkedIn URL', value: account.linkedInUrl } : undefined,
    account.country ? { label: 'Country', value: account.country } : undefined,
    account.accountOwner ? { label: 'Account owner', value: account.accountOwner } : undefined,
    account.employeeCount !== undefined ? { label: 'Employee count', value: formatCount(account.employeeCount) } : undefined,
    account.engineeringHeadcount !== undefined
      ? { label: 'Engineering headcount', value: formatCount(account.engineeringHeadcount) }
      : undefined,
  ].filter((detail): detail is { label: string; value: string } => detail !== undefined)
}

function toDisplayAccount(
  account: ScoreableAccount & { missingOptionalFields?: string[]; warnings?: string[] },
  outreachContext?: OutreachContext,
): DisplayAccount {
  const explanation = scoreAccount(account)

  return {
    id: account.id,
    name: account.companyName,
    source: account.sourceLabel,
    scoreLabel: String(explanation.score),
    scoreValue: explanation.score,
    industry: account.industry ?? 'Industry not provided',
    headcount: formatHeadcount(account),
    summary: explanation.summary,
    nextStep: explanation.nextStep,
    factors: explanation.themes,
    details: buildAccountDetails(account),
    missingSignals: explanation.missingSignals,
    missingOptionalLabels: (account.missingOptionalFields ?? []).map((fieldKey) => fieldLabelLookup[fieldKey]),
    importWarnings: account.warnings ?? [],
    outreachContext,
  }
}

const demoDisplayAccounts: DisplayAccount[] = demoAccounts.map((account) => toDisplayAccount(account)).sort(compareAccounts)

function toImportActivity(label: string, result: Pick<ImportResult, 'issues' | 'stats'>): ImportActivity {
  return {
    label,
    imported: result.stats.imported,
    rejected: result.stats.rejected,
    warnings: result.stats.warnings,
    issues: result.issues,
  }
}

function App() {
  const [selectedId, setSelectedId] = useState(demoDisplayAccounts[0].id)
  const [activeMode, setActiveMode] = useState<'demo' | 'imported'>('demo')
  const [manualForm, setManualForm] = useState(emptyManualForm)
  const [importedRecords, setImportedRecords] = useState<NormalizedAccountRecord[]>([])
  const [outreachContexts, setOutreachContexts] = useState<OutreachContext[]>([])
  const [importActivity, setImportActivity] = useState<ImportActivity | null>(null)
  const [salesNavigatorUrlInput, setSalesNavigatorUrlInput] = useState('')
  const [salesNavigatorQueue, setSalesNavigatorQueue] = useState<SalesNavigatorQueueItem[]>([])
  const [salesNavigatorQueueIssues, setSalesNavigatorQueueIssues] = useState<ImportIssue[]>([])
  const [salesNavigatorCompletedCount, setSalesNavigatorCompletedCount] = useState(0)
  const [salesNavigatorForm, setSalesNavigatorForm] = useState<SalesNavigatorFormState>(() => createEmptySalesNavigatorForm())
  const [generatedDraftAccountId, setGeneratedDraftAccountId] = useState<string | null>(null)

  const outreachContextLookup = useMemo(
    () => new Map(outreachContexts.map((context) => [context.accountId, context])),
    [outreachContexts],
  )

  const importedDisplayAccounts = useMemo(
    () =>
      importedRecords
        .map((record) => toDisplayAccount(record, outreachContextLookup.get(record.id)))
        .sort(compareAccounts),
    [importedRecords, outreachContextLookup],
  )
  const visibleAccounts =
    activeMode === 'imported' && importedDisplayAccounts.length > 0
      ? importedDisplayAccounts
      : demoDisplayAccounts
  const selectedAccount =
    visibleAccounts.find((account) => account.id === selectedId) ?? visibleAccounts[0]
  const numericScores = visibleAccounts
    .map((account) => account.scoreValue)
    .filter((score): score is number => score !== undefined)
  const averageScore = numericScores.length
    ? Math.round(numericScores.reduce((sum, score) => sum + score, 0) / numericScores.length)
    : 0
  const thirdMetricValue = numericScores.filter((score) => score >= 80).length
  const impactTone = (impact: AccountScoreTheme['impact']) => impact.toLowerCase()
  const isImportedMode = activeMode === 'imported' && importedDisplayAccounts.length > 0
  const currentSalesNavigatorQueueItem = salesNavigatorQueue[0]
  const totalSalesNavigatorQueueCount = salesNavigatorQueue.length + salesNavigatorCompletedCount
  const generatedDraft = useMemo(
    () =>
      generatedDraftAccountId === selectedAccount?.id && selectedAccount?.outreachContext
        ? buildOutboundEmailDraft(selectedAccount, selectedAccount.outreachContext)
        : null,
    [generatedDraftAccountId, selectedAccount],
  )

  useEffect(() => {
    if (!visibleAccounts.some((account) => account.id === selectedId)) {
      setSelectedId(visibleAccounts[0]?.id ?? '')
    }
  }, [selectedId, visibleAccounts])

  useEffect(() => {
    setGeneratedDraftAccountId(null)
  }, [selectedId, activeMode])

  async function handleCsvUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]

    if (!file) {
      return
    }

    try {
      const text = await file.text()
      const result = importAccountsFromCsv(text)

      setImportActivity(toImportActivity(`CSV upload • ${file.name}`, result))

      if (result.records.length > 0) {
        setImportedRecords(result.records)
        setOutreachContexts([])
        setActiveMode('imported')
        setSelectedId(result.records[0].id)
      }
    } finally {
      event.target.value = ''
    }
  }

  function handleManualFieldChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const { name, value } = event.target
    setManualForm((current) => ({ ...current, [name]: value }))
  }

  function handleSalesNavigatorQueueSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const result = parseSalesNavigatorAccountUrls(salesNavigatorUrlInput)

    setSalesNavigatorQueueIssues(result.issues)
    setSalesNavigatorCompletedCount(0)
    setSalesNavigatorForm(createEmptySalesNavigatorForm())
    setSalesNavigatorQueue(
      result.validUrls.map((candidate) => ({
        id: `sales-nav-${candidate.lineNumber}-${candidate.normalizedUrl.replace(/[^a-z0-9]+/gi, '-')}`,
        ...candidate,
      })),
    )
  }

  function handleSalesNavigatorQueueClear() {
    setSalesNavigatorQueue([])
    setSalesNavigatorQueueIssues([])
    setSalesNavigatorCompletedCount(0)
    setSalesNavigatorForm(createEmptySalesNavigatorForm())
  }

  function handleSalesNavigatorFieldChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const { name, value } = event.target
    setSalesNavigatorForm((current) => ({ ...current, [name]: value }))
  }

  function handleSalesNavigatorPersonFieldChange(
    index: number,
    field: keyof SalesNavigatorKeyPersonFormState,
    value: string,
  ) {
    setSalesNavigatorForm((current) => ({
      ...current,
      keyPeople: current.keyPeople.map((person, personIndex) =>
        personIndex === index ? { ...person, [field]: value } : person,
      ),
    }))
  }

  function handleSalesNavigatorPrimaryContactChange(index: number, checked: boolean) {
    setSalesNavigatorForm((current) => ({
      ...current,
      primaryContactIndex: checked ? index : null,
    }))
  }

  function handleSalesNavigatorCapture(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!currentSalesNavigatorQueueItem) {
      return
    }

    const result = importSalesNavigatorCapture(
      {
        salesNavigatorAccountUrl: currentSalesNavigatorQueueItem.normalizedUrl,
        companyName: salesNavigatorForm.companyName,
        industry: salesNavigatorForm.industry,
        website: salesNavigatorForm.website,
        employeeRangeText: salesNavigatorForm.employeeRangeText,
        employeeCountEstimate: salesNavigatorForm.employeeCountEstimate,
        hqLocationText: salesNavigatorForm.hqLocationText,
        country: salesNavigatorForm.country,
        accountContextNote: salesNavigatorForm.accountContextNote,
        keyPeople: salesNavigatorForm.keyPeople.map((person, index) => ({
          ...person,
          isPrimaryContact: salesNavigatorForm.primaryContactIndex === index,
        })),
      },
      importedRecords.map((record) => record.id),
    )

    setImportActivity(
      toImportActivity(
        `Sales Navigator capture • ${salesNavigatorForm.companyName || currentSalesNavigatorQueueItem.normalizedUrl}`,
        result,
      ),
    )

    if (result.records[0] && result.outreachContexts[0]) {
      setImportedRecords((current) => [result.records[0], ...current])
      setOutreachContexts((current) => [result.outreachContexts[0], ...current])
      setSalesNavigatorQueue((current) => current.slice(1))
      setSalesNavigatorCompletedCount((count) => count + 1)
      setSalesNavigatorForm(createEmptySalesNavigatorForm())
      setActiveMode('imported')
      setSelectedId(result.records[0].id)
    }
  }

  function handleManualImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const result = importManualAccount(manualForm, importedRecords.map((record) => record.id))

    setImportActivity(toImportActivity(`Manual import • ${manualForm.companyName || 'New account'}`, result))

    if (result.records[0]) {
      setImportedRecords((current) => [result.records[0], ...current])
      setActiveMode('imported')
      setSelectedId(result.records[0].id)
      setManualForm(emptyManualForm)
    }
  }

  function handleDemoImport() {
    const result = importAccountsFromCsv(demoImportCsvText)

    setImportActivity(toImportActivity(`Bundled demo CSV • ${demoImportCsvFileName}`, result))

    if (result.records.length > 0) {
      setImportedRecords(result.records)
      setOutreachContexts([])
      setActiveMode('imported')
      setSelectedId(result.records[0].id)
    }
  }

  function showDemoDataset() {
    setActiveMode('demo')
    setSelectedId(demoDisplayAccounts[0].id)
  }

  function showImportedDataset() {
    if (importedDisplayAccounts.length === 0) {
      return
    }

    setActiveMode('imported')
    setSelectedId(importedDisplayAccounts[0].id)
  }

  return (
    <div className="app-shell">
      <header className="page-header">
        <div>
          <span className="eyebrow">Augment account fit workbench</span>
          <h1>Score accounts with a transparent heuristic model.</h1>
          <p className="hero-copy">
            Start from approved Sales Navigator account URLs, capture account + key-people
            fields through a guided manual flow, and review ranked accounts with the existing
            three-theme scoring model. CSV fallback and demo review remain available.
          </p>
        </div>
        <div className="status-card">
          <span className="status-label">Current mode</span>
          <strong>{isImportedMode ? 'Imported dataset' : 'Demo dataset'}</strong>
          <span>
            {isImportedMode
              ? `${importedRecords.length} scored imported records loaded`
              : 'Demo accounts scored with the same heuristic model'}
          </span>
          <div className="status-actions">
            <button type="button" className="secondary-action" onClick={showDemoDataset}>
              Demo view
            </button>
            <button
              type="button"
              className="secondary-action"
              onClick={showImportedDataset}
              disabled={importedDisplayAccounts.length === 0}
            >
              Imported view
            </button>
          </div>
        </div>
      </header>

      <section className="overview-grid">
        <article className="panel">
          <div className="section-heading">
            <span className="eyebrow">Import</span>
            <h2>Use Sales Navigator capture, CSV, or manual imports</h2>
          </div>
          <div className="import-grid">
            <div className="import-card">
              <h3>Sales Navigator guided capture</h3>
              <p>
                Paste one or more Sales Navigator account URLs, build a review queue, then
                manually copy visible account and key-person fields into the app.
              </p>
              <form className="manual-form sales-navigator-queue-form" onSubmit={handleSalesNavigatorQueueSubmit}>
                <label className="full-width">
                  <span>
                    Account URLs <strong className="field-badge required">Required</strong>
                  </span>
                  <textarea
                    name="salesNavigatorUrlInput"
                    value={salesNavigatorUrlInput}
                    onChange={(event) => setSalesNavigatorUrlInput(event.target.value)}
                    rows={4}
                    placeholder={[
                      'https://www.linkedin.com/sales/company/123456',
                      'https://www.linkedin.com/sales/company/987654',
                    ].join('\n')}
                  />
                </label>
                <button type="submit">Build URL queue</button>
                <button
                  type="button"
                  className="secondary-action"
                  onClick={handleSalesNavigatorQueueClear}
                  disabled={salesNavigatorQueue.length === 0 && totalSalesNavigatorQueueCount === 0}
                >
                  Clear queue
                </button>
              </form>
              <span className="helper-text">
                Manual capture only for this phase: account URLs only, no search/list/person URLs,
                and no hidden scraping, browser automation, or credential storage.
              </span>

              {salesNavigatorQueueIssues.length > 0 ? (
                <div className="issue-list compact-list">
                  {salesNavigatorQueueIssues.slice(0, 6).map((issue, index) => (
                    <div key={`${issue.rowNumber}-${index}`} className={`issue-item ${issue.severity}`}>
                      <span className={`issue-pill ${issue.severity}`}>{issue.severity}</span>
                      <span>
                        Line {issue.rowNumber}: {issue.message}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

              {currentSalesNavigatorQueueItem ? (
                <div className="sales-navigator-capture">
                  <div className="section-heading section-heading-inline compact-row">
                    <div>
                      <span className="eyebrow">Guided capture</span>
                      <h3>
                        {salesNavigatorCompletedCount} captured • {salesNavigatorQueue.length} pending
                      </h3>
                    </div>
                    <div className="account-meta">
                      <span>Current line {currentSalesNavigatorQueueItem.lineNumber}</span>
                      <span>{totalSalesNavigatorQueueCount} total queued</span>
                    </div>
                  </div>

                  <div className="queue-chip-list" aria-label="Sales Navigator queue preview">
                    {salesNavigatorQueue.slice(0, 4).map((item, index) => (
                      <div key={item.id} className={`queue-chip ${index === 0 ? 'active' : ''}`}>
                        <strong>{index === 0 ? 'Now' : 'Up next'}</strong>
                        <span>{item.normalizedUrl}</span>
                      </div>
                    ))}
                  </div>

                  <form className="manual-form sales-navigator-form" onSubmit={handleSalesNavigatorCapture}>
                    <label className="full-width">
                      <span>Sales Navigator account URL</span>
                      <input value={currentSalesNavigatorQueueItem.normalizedUrl} readOnly />
                    </label>
                    <label>
                      <span>
                        Company name <strong className="field-badge required">Required</strong>
                      </span>
                      <input
                        name="companyName"
                        value={salesNavigatorForm.companyName}
                        onChange={handleSalesNavigatorFieldChange}
                        placeholder="Northstar Health"
                        required
                      />
                    </label>
                    <label>
                      <span>Industry</span>
                      <input
                        name="industry"
                        value={salesNavigatorForm.industry}
                        onChange={handleSalesNavigatorFieldChange}
                        placeholder="Healthtech"
                      />
                    </label>
                    <label>
                      <span>Website</span>
                      <input
                        name="website"
                        value={salesNavigatorForm.website}
                        onChange={handleSalesNavigatorFieldChange}
                        placeholder="northstarhealth.com"
                      />
                    </label>
                    <label>
                      <span>Employee range text</span>
                      <input
                        name="employeeRangeText"
                        value={salesNavigatorForm.employeeRangeText}
                        onChange={handleSalesNavigatorFieldChange}
                        placeholder="1,001-5,000 employees"
                      />
                    </label>
                    <label>
                      <span>Employee count estimate</span>
                      <input
                        name="employeeCountEstimate"
                        value={salesNavigatorForm.employeeCountEstimate}
                        onChange={handleSalesNavigatorFieldChange}
                        placeholder="1200"
                      />
                    </label>
                    <label>
                      <span>HQ / location text</span>
                      <input
                        name="hqLocationText"
                        value={salesNavigatorForm.hqLocationText}
                        onChange={handleSalesNavigatorFieldChange}
                        placeholder="New York, United States"
                      />
                    </label>
                    <label>
                      <span>Country</span>
                      <input
                        name="country"
                        value={salesNavigatorForm.country}
                        onChange={handleSalesNavigatorFieldChange}
                        placeholder="United States"
                      />
                    </label>
                    <label className="full-width">
                      <span>Account context note</span>
                      <textarea
                        name="accountContextNote"
                        value={salesNavigatorForm.accountContextNote}
                        onChange={handleSalesNavigatorFieldChange}
                        rows={3}
                        placeholder="Legacy modernization program, active platform work, likely good messaging angle."
                      />
                    </label>

                    <div className="full-width people-section">
                      <div className="section-heading section-heading-inline compact-row people-section-heading">
                        <div>
                          <span className="eyebrow">Outreach context</span>
                          <h3>Key people (0-3)</h3>
                        </div>
                        <span className="helper-text">
                          Stored only for outreach context in this phase and excluded from scoring.
                        </span>
                      </div>
                      <div className="people-grid">
                        {salesNavigatorForm.keyPeople.map((person, index) => (
                          <div key={`sales-navigator-person-${index}`} className="person-card">
                            <div className="field-item-header">
                              <strong>Person {index + 1}</strong>
                              <label className="checkbox-row">
                                <input
                                  type="checkbox"
                                  checked={salesNavigatorForm.primaryContactIndex === index}
                                  onChange={(event) =>
                                    handleSalesNavigatorPrimaryContactChange(index, event.target.checked)
                                  }
                                />
                                <span>Primary contact</span>
                              </label>
                            </div>
                            <label>
                              <span>Full name</span>
                              <input
                                value={person.fullName}
                                onChange={(event) =>
                                  handleSalesNavigatorPersonFieldChange(index, 'fullName', event.target.value)
                                }
                                placeholder="Taylor Platform VP"
                              />
                            </label>
                            <label>
                              <span>Title</span>
                              <input
                                value={person.title}
                                onChange={(event) =>
                                  handleSalesNavigatorPersonFieldChange(index, 'title', event.target.value)
                                }
                                placeholder="VP, Platform Engineering"
                              />
                            </label>
                            <label>
                              <span>Profile URL</span>
                              <input
                                value={person.profileUrl}
                                onChange={(event) =>
                                  handleSalesNavigatorPersonFieldChange(index, 'profileUrl', event.target.value)
                                }
                                placeholder="linkedin.com/in/taylor-platform"
                              />
                            </label>
                            <label>
                              <span>Why this person is relevant</span>
                              <textarea
                                value={person.reasonRelevant}
                                onChange={(event) =>
                                  handleSalesNavigatorPersonFieldChange(index, 'reasonRelevant', event.target.value)
                                }
                                rows={2}
                                placeholder="Owns platform modernization and developer productivity priorities."
                              />
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>

                    <button type="submit">Capture account + people</button>
                  </form>
                </div>
              ) : totalSalesNavigatorQueueCount > 0 ? (
                <p className="helper-text">
                  Queue complete. Captured {salesNavigatorCompletedCount} of {totalSalesNavigatorQueueCount} queued URLs.
                </p>
              ) : null}
            </div>

            <div className="import-card">
              <h3>CSV upload</h3>
              <p>Fallback path for Sales Navigator or CRM exports. Required: Company name.</p>
              <label className="file-input-label" htmlFor="csv-upload-input">
                Select CSV file
              </label>
              <input
                id="csv-upload-input"
                className="file-input"
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvUpload}
              />
              <span className="helper-text">
                Unsupported columns are ignored. Known headers are normalized automatically.
              </span>
              <button type="button" className="secondary-action" onClick={handleDemoImport}>
                Load sample import dataset
              </button>
              <span className="helper-text">
                Fastest review path: load the bundled CSV, switch to Imported view, then inspect the ranked list and score detail panel.
              </span>
            </div>

            <div className="import-card">
              <h3>Manual import</h3>
              <p>Add a single account manually. Only company name is required for v1.</p>
              <form className="manual-form" onSubmit={handleManualImport}>
                <label>
                  <span>
                    Company name <strong className="field-badge required">Required</strong>
                  </span>
                  <input
                    name="companyName"
                    value={manualForm.companyName}
                    onChange={handleManualFieldChange}
                    placeholder="Northstar Health"
                    required
                  />
                </label>
                <label>
                  <span>Source label</span>
                  <input
                    name="sourceLabel"
                    value={manualForm.sourceLabel}
                    onChange={handleManualFieldChange}
                    placeholder="Manual shortlist"
                  />
                </label>
                <label>
                  <span>Industry</span>
                  <input
                    name="industry"
                    value={manualForm.industry}
                    onChange={handleManualFieldChange}
                    placeholder="Healthtech"
                  />
                </label>
                <label>
                  <span>Website</span>
                  <input
                    name="website"
                    value={manualForm.website}
                    onChange={handleManualFieldChange}
                    placeholder="northstarhealth.com"
                  />
                </label>
                <label>
                  <span>LinkedIn URL</span>
                  <input
                    name="linkedInUrl"
                    value={manualForm.linkedInUrl}
                    onChange={handleManualFieldChange}
                    placeholder="linkedin.com/company/northstar-health"
                  />
                </label>
                <label>
                  <span>Employee count</span>
                  <input
                    name="employeeCount"
                    value={manualForm.employeeCount}
                    onChange={handleManualFieldChange}
                    placeholder="1200"
                  />
                </label>
                <label>
                  <span>Engineering headcount</span>
                  <input
                    name="engineeringHeadcount"
                    value={manualForm.engineeringHeadcount}
                    onChange={handleManualFieldChange}
                    placeholder="150"
                  />
                </label>
                <label>
                  <span>Country</span>
                  <input
                    name="country"
                    value={manualForm.country}
                    onChange={handleManualFieldChange}
                    placeholder="United States"
                  />
                </label>
                <label>
                  <span>Account owner</span>
                  <input
                    name="accountOwner"
                    value={manualForm.accountOwner}
                    onChange={handleManualFieldChange}
                    placeholder="A. Seller"
                  />
                </label>
                <label className="full-width">
                  <span>Notes</span>
                  <textarea
                    name="notes"
                    value={manualForm.notes}
                    onChange={handleManualFieldChange}
                    rows={3}
                    placeholder="Legacy modernization program, large platform team, evaluating copilots."
                  />
                </label>
                <button type="submit">Add manual account</button>
              </form>
            </div>
            <div className="import-card muted">
              <h3>Field guide</h3>
              <p>
                Required vs optional fields are explicit here so later sources can plug into the
                same normalization layer.
              </p>
              <div className="field-list" aria-label="Supported import fields">
                {accountFieldDefinitions.map((field) => (
                  <div key={field.key} className="field-item">
                    <div className="field-item-header">
                      <strong>{field.label}</strong>
                      <span className={`field-badge ${field.required ? 'required' : 'optional'}`}>
                        {field.required ? 'Required' : 'Optional'}
                      </span>
                    </div>
                    <p>{field.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {importActivity ? (
            <div className="import-activity" aria-live="polite">
              <div className="section-heading section-heading-inline compact-row">
                <div>
                  <span className="eyebrow">Latest import</span>
                  <h3>{importActivity.label}</h3>
                </div>
                <div className="account-meta">
                  <span>{importActivity.imported} imported</span>
                  <span>{importActivity.rejected} rejected</span>
                  <span>{importActivity.warnings} warnings</span>
                </div>
              </div>

              {importActivity.issues.length > 0 ? (
                <div className="issue-list">
                  {importActivity.issues.slice(0, 6).map((issue, index) => (
                    <div key={`${issue.rowNumber}-${index}`} className={`issue-item ${issue.severity}`}>
                      <span className={`issue-pill ${issue.severity}`}>{issue.severity}</span>
                      <span>
                        Row {issue.rowNumber}: {issue.message}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="helper-text">No validation issues from the latest import.</p>
              )}
            </div>
          ) : null}
        </article>

        <article className="panel metrics-panel">
          <div className="section-heading">
            <span className="eyebrow">Snapshot</span>
            <h2>Quick review metrics</h2>
          </div>
          <div className="metrics-grid">
            <div className="metric-card">
              <span>Accounts loaded</span>
              <strong>{visibleAccounts.length}</strong>
            </div>
            <div className="metric-card">
              <span>Avg. score</span>
              <strong>{averageScore}</strong>
            </div>
            <div className="metric-card">
              <span>Priority accounts</span>
              <strong>{thirdMetricValue}</strong>
            </div>
          </div>
        </article>
      </section>

      <section className="workspace-grid">
        <article className="panel">
          <div className="section-heading section-heading-inline">
            <div>
              <span className="eyebrow">{isImportedMode ? 'Imported accounts' : 'Ranked accounts'}</span>
              <h2>{isImportedMode ? 'Scored import review' : 'Demo scoring queue'}</h2>
            </div>
            <span className="helper-text">Select a row to inspect theme scores and heuristic reasoning.</span>
          </div>

          <div
            className="account-list"
            role="list"
            aria-label={isImportedMode ? 'Imported accounts' : 'Ranked accounts'}
          >
            {visibleAccounts.map((account, index) => (
              <button
                key={account.id}
                type="button"
                className={`account-row ${selectedAccount.id === account.id ? 'selected' : ''}`}
                onClick={() => setSelectedId(account.id)}
              >
                <div className="account-rank">#{index + 1}</div>
                <div className="account-main">
                  <div className="account-title-row">
                    <h3>{account.name}</h3>
                    <span className="score-pill">{account.scoreLabel}</span>
                  </div>
                  <p>{account.summary}</p>
                  <div className="account-meta">
                    <span>{account.source}</span>
                    <span>{account.industry}</span>
                    <span>{account.headcount}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </article>

        <aside className="panel detail-panel">
          <div className="section-heading">
            <span className="eyebrow">Score detail</span>
            <h2>{selectedAccount.name}</h2>
            <p>{selectedAccount.nextStep}</p>
          </div>

          <div className="detail-summary">
            <div>
              <span className="helper-text">Composite score</span>
              <div className="detail-score">{selectedAccount.scoreLabel}</div>
            </div>
            <div className="detail-meta">
              <span>{selectedAccount.source}</span>
              <span>{selectedAccount.industry}</span>
              <span>{selectedAccount.headcount}</span>
            </div>
            <p className="score-method">
              Model weights: {SCORING_THEME_MAX.legacyCodebase} legacy • {SCORING_THEME_MAX.engineeringOrgSize} engineering • {SCORING_THEME_MAX.aiToolUsage} AI tooling
            </p>
          </div>

          <div className="factor-list">
            {selectedAccount.factors.map((factor) => (
              <div key={factor.label} className="factor-card">
                <div className="factor-header">
                  <h3>{factor.label}</h3>
                  <div className="factor-meta-pills">
                    <span className="factor-score">{factor.score} / {factor.maxScore}</span>
                    <span className={`impact-pill ${impactTone(factor.impact)}`}>{factor.impact}</span>
                  </div>
                </div>
                <p>{factor.detail}</p>
                <ul className="factor-evidence">
                  {factor.evidence.map((evidence) => (
                    <li key={evidence}>{evidence}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {selectedAccount.details.length > 0 ? (
            <div className="detail-list">
              {selectedAccount.details.map((detail) => (
                <div key={detail.label} className="detail-item">
                  <span className="helper-text">{detail.label}</span>
                  <strong>{detail.value}</strong>
                </div>
              ))}
            </div>
          ) : null}

          <div className="detail-followup">
            <h3>Signal gaps</h3>
            {selectedAccount.missingSignals.length > 0 ? (
              <div className="missing-field-list">
                {selectedAccount.missingSignals.map((label) => (
                  <span key={label} className="field-badge optional">
                    {label}
                  </span>
                ))}
              </div>
            ) : (
              <p className="helper-text">This record has enough signal to explain all three scoring themes.</p>
            )}
          </div>

          {isImportedMode ? (
            <div className="detail-followup">
              <h3>Missing optional fields</h3>
              {selectedAccount.missingOptionalLabels.length > 0 ? (
                <div className="missing-field-list">
                  {selectedAccount.missingOptionalLabels.map((label) => (
                    <span key={label} className="field-badge optional">
                      {label}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="helper-text">All optional fields are present on this record.</p>
              )}

              {selectedAccount.importWarnings.length > 0 ? (
                <div className="issue-list compact-list">
                  {selectedAccount.importWarnings.map((warning) => (
                    <div key={warning} className="issue-item warning">
                      <span className="issue-pill warning">warning</span>
                      <span>{warning}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {selectedAccount.outreachContext ? (
            <div className="detail-followup">
              <h3>Sales Navigator outreach context</h3>
              <p className="helper-text">
                Manual capture only. These people fields are stored for outreach context and do not
                change the score above.
              </p>

              <div className="detail-list compact-detail-list">
                <div className="detail-item">
                  <span className="helper-text">Channel</span>
                  <strong>{selectedAccount.outreachContext.channel}</strong>
                </div>
                <div className="detail-item">
                  <span className="helper-text">Sales Navigator account URL</span>
                  <strong>{selectedAccount.outreachContext.salesNavigatorAccountUrl}</strong>
                </div>
              </div>

              {selectedAccount.outreachContext.accountContextNote ? (
                <div className="detail-item single-detail-item">
                  <span className="helper-text">Account context</span>
                  <strong>{selectedAccount.outreachContext.accountContextNote}</strong>
                </div>
              ) : null}

              {selectedAccount.outreachContext.keyPeople.length > 0 ? (
                <div className="people-grid">
                  {selectedAccount.outreachContext.keyPeople.map((person) => (
                    <div key={`${person.fullName}-${person.profileUrl ?? person.title ?? 'person'}`} className="person-card">
                      <div className="field-item-header">
                        <strong>{person.fullName}</strong>
                        {person.isPrimaryContact ? (
                          <span className="field-badge optional">Primary</span>
                        ) : null}
                      </div>
                      <p>{person.title ?? 'Title not captured'}</p>
                      {person.profileUrl ? <span className="helper-text">{person.profileUrl}</span> : null}
                      {person.reasonRelevant ? <p>{person.reasonRelevant}</p> : null}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="helper-text">No key people were captured for this account yet.</p>
              )}
            </div>
          ) : null}

          {isImportedMode ? (
            <div className="detail-followup">
              <div className="section-heading section-heading-inline compact-row detail-action-row">
                <div>
                  <h3>Outbound email draft</h3>
                  <p className="helper-text">
                    Generate reviewer-ready email guidance only. Nothing is sent automatically.
                  </p>
                </div>
                <button
                  type="button"
                  className="secondary-action inline-action"
                  disabled={!selectedAccount.outreachContext}
                  onClick={() => setGeneratedDraftAccountId(selectedAccount.id)}
                >
                  {generatedDraft ? 'Regenerate draft' : 'Generate email draft'}
                </button>
              </div>

              {selectedAccount.outreachContext ? (
                generatedDraft ? (
                  <>
                    <div className="detail-list compact-detail-list draft-detail-list">
                      <div className="detail-item">
                        <span className="helper-text">Primary contact</span>
                        <strong>{generatedDraft.recipientLabel}</strong>
                        {generatedDraft.recipientTitle ? <span>{generatedDraft.recipientTitle}</span> : null}
                      </div>
                      <div className="detail-item">
                        <span className="helper-text">Channel</span>
                        <strong>{selectedAccount.outreachContext.channel}</strong>
                        <span>Human review required</span>
                      </div>
                      <div className="detail-item">
                        <span className="helper-text">Subject line</span>
                        <strong>{generatedDraft.subject}</strong>
                      </div>
                    </div>

                    <div className="single-detail-item draft-body-card">
                      <span className="helper-text">Plain-text draft</span>
                      <p className="draft-body-text">{generatedDraft.body}</p>
                    </div>

                    <div className="draft-grid">
                      <div className="single-detail-item">
                        <span className="helper-text">Personalization anchors</span>
                        <ul className="draft-list">
                          {generatedDraft.personalizationPoints.map((point) => (
                            <li key={point}>{point}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="single-detail-item">
                        <span className="helper-text">Reviewer checklist</span>
                        <ul className="draft-list">
                          {generatedDraft.reviewChecklist.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="helper-text">
                    Review the captured account + people context above, then generate a draft when you are
                    ready to inspect email-ready language.
                  </p>
                )
              ) : (
                <p className="helper-text">
                  Email-draft generation is available for Sales Navigator captures with outreach context.
                  CSV and generic manual imports remain available as fallback review paths.
                </p>
              )}
            </div>
          ) : null}
        </aside>
      </section>
    </div>
  )
}

export default App

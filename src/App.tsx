import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import './App.css'
import { demoAccounts, type ScoreFactor } from './demoData'
import {
  accountFieldDefinitions,
  importAccountsFromCsv,
  importManualAccount,
  type ImportIssue,
  type NormalizedAccountRecord,
} from './ingestion'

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

type DisplayAccount = {
  id: string
  name: string
  source: string
  scoreLabel: string
  scoreValue?: number
  industry: string
  headcount: string
  summary: string
  nextStep: string
  factors: ScoreFactor[]
  details: Array<{ label: string; value: string }>
  missingOptionalLabels: string[]
  importWarnings: string[]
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

const fieldLabelLookup = Object.fromEntries(
  accountFieldDefinitions.map((field) => [field.key, field.label]),
) as Record<string, string>

const demoDisplayAccounts: DisplayAccount[] = demoAccounts.map((account) => ({
  id: account.id,
  name: account.name,
  source: account.source,
  scoreLabel: String(account.score),
  scoreValue: account.score,
  industry: account.industry,
  headcount: account.headcount,
  summary: account.summary,
  nextStep: account.nextStep,
  factors: account.factors,
  details: [],
  missingOptionalLabels: [],
  importWarnings: [],
}))

function formatCount(value: number) {
  return new Intl.NumberFormat('en-US').format(value)
}

function buildImportedSummary(record: NormalizedAccountRecord) {
  if (record.notes) {
    return record.notes
  }

  const summaryParts = [
    record.industry,
    record.country,
    record.engineeringHeadcount ? `${formatCount(record.engineeringHeadcount)} engineers` : undefined,
    !record.engineeringHeadcount && record.employeeCount
      ? `${formatCount(record.employeeCount)} employees`
      : undefined,
  ].filter(Boolean)

  return summaryParts.length > 0
    ? `${summaryParts.join(' • ')} • imported and normalized for later scoring.`
    : 'Imported and normalized successfully. Add optional enrichment fields for a richer review.'
}

function buildImportedFactors(record: NormalizedAccountRecord): ScoreFactor[] {
  const missingOptionalLabels = record.missingOptionalFields.map((fieldKey) => fieldLabelLookup[fieldKey])
  const completenessImpact: ScoreFactor['impact'] =
    missingOptionalLabels.length <= 2 ? 'Strong' : missingOptionalLabels.length <= 5 ? 'Moderate' : 'Watch'
  const validationImpact: ScoreFactor['impact'] = record.warnings.length === 0 ? 'Strong' : 'Watch'
  const headcountDetail = record.engineeringHeadcount
    ? `${formatCount(record.engineeringHeadcount)} engineers imported and ready for later scoring.`
    : record.employeeCount
      ? `${formatCount(record.employeeCount)} employees imported; engineering headcount is still missing.`
      : 'No headcount fields were provided yet.'

  return [
    {
      label: 'Import validation',
      impact: validationImpact,
      detail:
        record.warnings.length === 0
          ? 'Required fields passed validation and the row normalized cleanly.'
          : record.warnings.join(' '),
    },
    {
      label: 'Data completeness',
      impact: completenessImpact,
      detail:
        missingOptionalLabels.length === 0
          ? 'All optional enrichment fields are present.'
          : `Missing optional fields: ${missingOptionalLabels.join(', ')}.`,
    },
    {
      label: 'Scoring placeholder',
      impact: 'Watch',
      detail: `${headcountDetail} Wave 2 keeps the shell ready while the scoring model lands in the next wave.`,
    },
  ]
}

function toImportedDisplayAccount(record: NormalizedAccountRecord): DisplayAccount {
  const missingOptionalLabels = record.missingOptionalFields.map((fieldKey) => fieldLabelLookup[fieldKey])

  return {
    id: record.id,
    name: record.companyName,
    source: record.sourceLabel,
    scoreLabel: 'Pending',
    industry: record.industry ?? 'Industry not provided',
    headcount:
      record.engineeringHeadcount !== undefined
        ? `${formatCount(record.engineeringHeadcount)} engineers`
        : record.employeeCount !== undefined
          ? `${formatCount(record.employeeCount)} employees`
          : 'Headcount not provided',
    summary: buildImportedSummary(record),
    nextStep:
      'Review the normalized fields now. Placeholder scoring stays visible until the scoring wave is implemented.',
    factors: buildImportedFactors(record),
    details: [
      record.website ? { label: 'Website', value: record.website } : undefined,
      record.linkedInUrl ? { label: 'LinkedIn URL', value: record.linkedInUrl } : undefined,
      record.country ? { label: 'Country', value: record.country } : undefined,
      record.accountOwner ? { label: 'Account owner', value: record.accountOwner } : undefined,
      record.employeeCount !== undefined
        ? { label: 'Employee count', value: formatCount(record.employeeCount) }
        : undefined,
      record.engineeringHeadcount !== undefined
        ? { label: 'Engineering headcount', value: formatCount(record.engineeringHeadcount) }
        : undefined,
    ].filter((detail): detail is { label: string; value: string } => detail !== undefined),
    missingOptionalLabels,
    importWarnings: record.warnings,
  }
}

function App() {
  const [selectedId, setSelectedId] = useState(demoDisplayAccounts[0].id)
  const [activeMode, setActiveMode] = useState<'demo' | 'imported'>('demo')
  const [manualForm, setManualForm] = useState(emptyManualForm)
  const [importedRecords, setImportedRecords] = useState<NormalizedAccountRecord[]>([])
  const [importActivity, setImportActivity] = useState<ImportActivity | null>(null)

  const importedDisplayAccounts = useMemo(
    () => importedRecords.map((record) => toImportedDisplayAccount(record)),
    [importedRecords],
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
    : 'Pending'
  const thirdMetricValue = numericScores.length
    ? numericScores.filter((score) => score >= 80).length
    : importActivity?.warnings ?? 0
  const impactTone = (impact: ScoreFactor['impact']) => impact.toLowerCase()
  const isImportedMode = activeMode === 'imported' && importedDisplayAccounts.length > 0

  useEffect(() => {
    if (!visibleAccounts.some((account) => account.id === selectedId)) {
      setSelectedId(visibleAccounts[0]?.id ?? '')
    }
  }, [selectedId, visibleAccounts])

  async function handleCsvUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]

    if (!file) {
      return
    }

    try {
      const text = await file.text()
      const result = importAccountsFromCsv(text)

      setImportActivity({
        label: `CSV upload • ${file.name}`,
        imported: result.stats.imported,
        rejected: result.stats.rejected,
        warnings: result.stats.warnings,
        issues: result.issues,
      })

      if (result.records.length > 0) {
        setImportedRecords(result.records)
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

  function handleManualImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const result = importManualAccount(manualForm, importedRecords.map((record) => record.id))

    setImportActivity({
      label: `Manual import • ${manualForm.companyName || 'New account'}`,
      imported: result.stats.imported,
      rejected: result.stats.rejected,
      warnings: result.stats.warnings,
      issues: result.issues,
    })

    if (result.records[0]) {
      setImportedRecords((current) => [result.records[0], ...current])
      setActiveMode('imported')
      setSelectedId(result.records[0].id)
      setManualForm(emptyManualForm)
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
          <h1>Review imported accounts before scoring logic is finalized.</h1>
          <p className="hero-copy">
            This shell is wired for the v1 CSV/manual ingestion path, a ranked demo account
            list, and a score-detail panel that explains why an account looks promising.
          </p>
        </div>
        <div className="status-card">
          <span className="status-label">Current mode</span>
          <strong>{isImportedMode ? 'Imported dataset' : 'Demo dataset'}</strong>
          <span>
            {isImportedMode
              ? `${importedRecords.length} normalized records loaded`
              : 'Placeholder scoring preserved'}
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
            <span className="eyebrow">Import / connect</span>
            <h2>Keep v1 ingestion simple</h2>
          </div>
          <div className="import-grid">
            <div className="import-card featured">
              <h3>CSV upload</h3>
              <p>Primary v1 path for Sales Navigator or CRM exports. Required: Company name.</p>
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
              <span>{numericScores.length > 0 ? 'Avg. score' : 'Scoring'}</span>
              <strong>{averageScore}</strong>
            </div>
            <div className="metric-card">
              <span>{numericScores.length > 0 ? 'Priority accounts' : 'Warnings'}</span>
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
              <h2>{isImportedMode ? 'Normalized import review' : 'Demo scoring queue'}</h2>
            </div>
            <span className="helper-text">
              {isImportedMode
                ? 'Select a row to inspect normalized fields and placeholder scoring state'
                : 'Select a row to inspect score factors'}
            </span>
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
                    <span className={`score-pill ${account.scoreValue === undefined ? 'pending' : ''}`}>
                      {account.scoreLabel}
                    </span>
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
              <div className={`detail-score ${selectedAccount.scoreValue === undefined ? 'pending' : ''}`}>
                {selectedAccount.scoreLabel}
              </div>
            </div>
            <div className="detail-meta">
              <span>{selectedAccount.source}</span>
              <span>{selectedAccount.industry}</span>
              <span>{selectedAccount.headcount}</span>
            </div>
          </div>

          <div className="factor-list">
            {selectedAccount.factors.map((factor) => (
              <div key={factor.label} className="factor-card">
                <div className="factor-header">
                  <h3>{factor.label}</h3>
                  <span className={`impact-pill ${impactTone(factor.impact)}`}>{factor.impact}</span>
                </div>
                <p>{factor.detail}</p>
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
        </aside>
      </section>
    </div>
  )
}

export default App

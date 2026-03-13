import { useState } from 'react'
import './App.css'
import { demoAccounts, type DemoAccount } from './demoData'

function App() {
  const [selectedId, setSelectedId] = useState(demoAccounts[0].id)
  const selectedAccount =
    demoAccounts.find((account) => account.id === selectedId) ?? demoAccounts[0]
  const topPriorityCount = demoAccounts.filter((account) => account.score >= 80).length
  const averageScore = Math.round(
    demoAccounts.reduce((sum, account) => sum + account.score, 0) / demoAccounts.length,
  )
  const impactTone = (impact: DemoAccount['factors'][number]['impact']) => impact.toLowerCase()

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
          <strong>Demo dataset</strong>
          <span>CSV + manual import next</span>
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
              <p>Primary v1 path for Sales Navigator or CRM exports.</p>
              <button type="button" onClick={() => setSelectedId(demoAccounts[0].id)}>
                Load demo accounts
              </button>
            </div>
            <div className="import-card">
              <h3>Manual import</h3>
              <p>Paste curated rows or add a few strategic accounts by hand.</p>
              <button type="button" disabled>
                Coming in next task
              </button>
            </div>
            <div className="import-card muted">
              <h3>Direct connectors</h3>
              <p>Out of scope for v1. Keep messaging visible, but inactive.</p>
              <span className="helper-text">Salesforce, HubSpot, Apollo</span>
            </div>
          </div>
        </article>

        <article className="panel metrics-panel">
          <div className="section-heading">
            <span className="eyebrow">Snapshot</span>
            <h2>Quick review metrics</h2>
          </div>
          <div className="metrics-grid">
            <div className="metric-card">
              <span>Accounts loaded</span>
              <strong>{demoAccounts.length}</strong>
            </div>
            <div className="metric-card">
              <span>Avg. score</span>
              <strong>{averageScore}</strong>
            </div>
            <div className="metric-card">
              <span>Priority accounts</span>
              <strong>{topPriorityCount}</strong>
            </div>
          </div>
        </article>
      </section>

      <section className="workspace-grid">
        <article className="panel">
          <div className="section-heading section-heading-inline">
            <div>
              <span className="eyebrow">Ranked accounts</span>
              <h2>Demo scoring queue</h2>
            </div>
            <span className="helper-text">Select a row to inspect score factors</span>
          </div>

          <div className="account-list" role="list" aria-label="Ranked accounts">
            {demoAccounts.map((account, index) => (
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
                    <span className="score-pill">{account.score}</span>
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
              <div className="detail-score">{selectedAccount.score}</div>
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
                  <span className={`impact-pill ${impactTone(factor.impact)}`}>
                    {factor.impact}
                  </span>
                </div>
                <p>{factor.detail}</p>
              </div>
            ))}
          </div>
        </aside>
      </section>
    </div>
  )
}

export default App

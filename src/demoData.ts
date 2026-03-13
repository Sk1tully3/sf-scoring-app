import type { ScoreableAccount } from './scoring.js'

export type DemoAccount = ScoreableAccount

export const demoImportCsvFileName = 'augment-account-fit-demo.csv'

export const demoImportCsvText = [
  'Company,Source label,Industry,Website,Employees,Engineering Headcount,Country,Account Owner,Notes',
  'Acme Financial,Reviewer demo import,Fintech,acmefinancial.example,"9,500","1,800",United States,Jordan Seller,"Legacy modernization backlog spans legacy services and mainframe-connected workflows. Engineering leadership is piloting GitHub Copilot and Augment across multiple platform teams."',
  'Northstar Health,Reviewer demo import,Healthtech,northstarhealth.example,"4,200",900,United States,Robin AE,"Monolith decomposition, integration cleanup, and upgrade work span several regulated product lines. Security is reviewing Cursor and GitHub Copilot pilots for engineering."',
  'Lattice Commerce,Reviewer demo import,Retail SaaS,latticecommerce.example,"1,500",420,Canada,Morgan SDR,"Platform rewrite planning is underway for older checkout services. A few teams are experimenting with copilots, but rollout is still team-led."',
  'Summit Logistics Cloud,Reviewer demo import,Logistics,summitlogistics.example,850,250,United States,Taylor AE,"Some older internal systems remain, but no active migration program has been captured yet and AI tooling signals are still absent."',
  'Pinecrest Energy,Reviewer demo import,Energy,pinecrestenergy.example,600,,United States,Jamie AE,"Regional utility software team is evaluating code assistants while upgrading internal workflow tools."',
].join('\n')

export const demoAccounts: DemoAccount[] = [
  {
    id: 'acme',
    companyName: 'Acme Financial',
    sourceLabel: 'Sales Nav export',
    industry: 'Fintech',
    website: 'https://acmefinancial.example',
    engineeringHeadcount: 1800,
    country: 'United States',
    notes:
      'Platform modernization backlog spans legacy services and mainframe-connected workflows. Engineering leadership is piloting GitHub Copilot and Augment across multiple platform teams.',
  },
  {
    id: 'northstar',
    companyName: 'Northstar Health',
    sourceLabel: 'CRM enrichment',
    industry: 'Healthtech',
    website: 'https://northstarhealth.example',
    engineeringHeadcount: 900,
    country: 'United States',
    notes:
      'Monolith decomposition, integration cleanup, and upgrade work span several regulated product lines. Security is reviewing Cursor and GitHub Copilot pilots for engineering.',
  },
  {
    id: 'lattice',
    companyName: 'Lattice Commerce',
    sourceLabel: 'Manual shortlist',
    industry: 'Retail SaaS',
    website: 'https://latticecommerce.example',
    engineeringHeadcount: 420,
    country: 'Canada',
    notes:
      'Platform rewrite planning is underway for older checkout services. A few teams are experimenting with copilots, but rollout is still team-led.',
  },
  {
    id: 'summit',
    companyName: 'Summit Logistics Cloud',
    sourceLabel: 'CSV mockup',
    industry: 'Logistics',
    website: 'https://summitlogistics.example',
    engineeringHeadcount: 250,
    country: 'United States',
    notes:
      'Some older internal systems remain, but no active migration program has been captured yet and AI tooling signals are still absent.',
  },
]
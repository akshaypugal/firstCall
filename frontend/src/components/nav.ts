import { BarChart3, BellRing, BookOpenCheck, Building2, CopyPlus, Database, FileText, Gauge, KanbanSquare, Map, Megaphone, Network, Radar, Scale, Settings, Swords, Target, Trophy, UserSearch, UsersRound } from 'lucide-react'

/** Screens grouped by go-to-market stage, in the order the work happens. */
export const NAV_GROUPS = [
  { stage: null, about: '', items: [{ to: '/', label: 'Overview', icon: Gauge, hint: 'KPIs, live signals and top opportunities' }] },
  { stage: 'Plan', about: 'Decide which companies to go after', items: [
    { to: '/discover', label: 'Discover Companies', icon: Building2, hint: 'Describe your ideal customer, size the market and score accounts' },
    { to: '/lookalikes', label: 'Lookalike Accounts', icon: CopyPlus, hint: 'New companies that match your best customers' },
    { to: '/competitors', label: 'Competitor Customers', icon: Swords, hint: 'Companies that use a competing product' },
    { to: '/audience', label: 'Audience Simulation', icon: UsersRound, hint: 'Who the product is for: SMARTe counts and a 50-persona MiroFish run' },
  ] },
  { stage: 'Target', about: 'Pick the right accounts, people and moment', items: [
    { to: '/signals', label: 'Signals Intelligence', icon: Radar, hint: 'News events for a company domain' },
    { to: '/alerts', label: 'Signal Alerts', icon: BellRing, hint: 'Fresh news on the companies in your pipeline' },
    { to: '/buyers', label: 'Buyer Discovery', icon: UserSearch, hint: 'Run and review buyer analyses' },
    { to: '/arena', label: 'Evidence Arena', icon: Scale, hint: 'Case for and against each buyer' },
    { to: '/committee', label: 'Buying Committee', icon: Network, hint: 'Roles, influence and signal links' },
    { to: '/territories', label: 'Territory Planner', icon: Map, hint: 'Split a market fairly between reps' },
  ] },
  { stage: 'Engage', about: 'Prepare the conversation', items: [
    { to: '/brief', label: 'Pre-call Brief', icon: FileText, hint: 'One page to read or listen to before a call' },
  ] },
  { stage: 'Execute', about: 'Run the plan with your team', items: [
    { to: '/pipeline', label: 'Opportunity Pipeline', icon: KanbanSquare, hint: 'Track companies through stages' },
    { to: '/playbooks', label: 'Account Playbooks', icon: BookOpenCheck, hint: 'A message per persona and a 21-day plan' },
    { to: '/campaigns', label: 'Campaigns', icon: Megaphone, hint: 'Outreach sequences and CRM export' },
    { to: '/audiences', label: 'Ad Audiences', icon: Target, hint: 'Company lists and ad copy for LinkedIn' },
  ] },
  { stage: 'Measure', about: 'Learn what works', items: [
    { to: '/data-quality', label: 'CRM Data Quality', icon: Database, hint: 'Check a CRM export and fill its gaps' },
    { to: '/win-loss', label: 'Win/Loss Patterns', icon: Trophy, hint: 'Traits that go with winning' },
    { to: '/reports', label: 'Reports & Analytics', icon: BarChart3, hint: 'Trends and analysis history' },
  ] },
  { stage: null, about: '', items: [{ to: '/settings', label: 'Settings', icon: Settings, hint: 'Connections, data mode and preferences' }] },
] as const

export const NAV = NAV_GROUPS.flatMap((g) => [...g.items])

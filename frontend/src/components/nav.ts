import { BarChart3, Building2, Gauge, KanbanSquare, Megaphone, Network, Radar, Scale, Settings, UserSearch, UsersRound } from 'lucide-react'

export const NAV = [
  { to: '/', label: 'Overview', icon: Gauge, hint: 'KPIs, live signals and top opportunities' },
  { to: '/discover', label: 'Discover Companies', icon: Building2, hint: 'Describe an ICP and search SMARTe' },
  { to: '/signals', label: 'Signals Intelligence', icon: Radar, hint: 'News events for a company domain' },
  { to: '/buyers', label: 'Buyer Discovery', icon: UserSearch, hint: 'Run and review buyer analyses' },
  { to: '/arena', label: 'Evidence Arena', icon: Scale, hint: 'Case for and against each buyer' },
  { to: '/committee', label: 'Buying Committee', icon: Network, hint: 'Roles, influence and signal links' },
  { to: '/pipeline', label: 'Opportunity Pipeline', icon: KanbanSquare, hint: 'Track companies through stages' },
  { to: '/campaigns', label: 'Campaigns', icon: Megaphone, hint: 'Outreach plans and CRM export' },
  { to: '/audience', label: 'Audience', icon: UsersRound, hint: 'MiroFish audience simulation' },
  { to: '/reports', label: 'Reports & Analytics', icon: BarChart3, hint: 'Trends and analysis history' },
  { to: '/settings', label: 'Settings', icon: Settings, hint: 'Connections, data mode and preferences' },
] as const

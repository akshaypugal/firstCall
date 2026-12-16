// Shapes returned by the GTM Studio / MirrorFish backend (src/gtm_studio/api.py). Nothing here is invented:
// every field is produced by a real route. Optional values are null when SMARTe or the AI did not provide them.

export type DataSource = 'live' | 'demo'
export type Priority = 'high' | 'medium' | 'low'
export type Assessment = 'strong' | 'moderate' | 'weak' | 'unclear'
export type LensKey = 'economic' | 'technical' | 'champion' | 'signal_fit'
export const STAGES = ['discovered', 'review', 'qualified', 'priority_buyer', 'ready_for_sales'] as const
export type Stage = (typeof STAGES)[number]

export interface SessionInfo {
  user: string
  data_source: DataSource
  ai: boolean
  ai_model: string | null
  smarte: boolean
  signals: boolean
  commit: string
}

export interface SignalEvent {
  id: string
  title: string
  description: string | null
  category: string | null
  source: string | null
  url: string | null
  found_at: string | null
  company: string | null
}
export interface SignalsResponse { events: SignalEvent[]; total: number; total_known: boolean; has_more: boolean; message: string | null; domain: string; company_guid?: string | null; data_source: DataSource }

export interface CompanyRow {
  company_id: string | null
  name: string | null
  country: string | null
  revenue_range: string | null
  employee_range: string | null
}
export interface Filters { company: Record<string, unknown>; person: Record<string, unknown> }
export interface IcpParse { filters: Filters; summary: string; source: 'ai' | 'rules'; warnings: string[]; data_source: DataSource }
export interface CompanySearch {
  filters: Filters
  result: { total: number; page: number; pages: number; items: CompanyRow[]; transaction_id?: string | null }
  data_source: DataSource
}

export interface Lens { assessment: Assessment; note: string }
export interface BuyerAI {
  rank: number
  priority: Priority
  role: string
  why: string
  influence: string
  relationship_to_event: string
  supporting_signals: string[]
  evidence: string[]
  uncertainty: string[]
  lenses: Record<LensKey, Lens>
  counterpoints: string[]
}
export interface Buyer {
  ref: string
  title: string | null
  level: string | null
  function: string | null
  sub_function: string | null
  country: string | null
  evaluated: boolean
  ai: BuyerAI | null
  source?: 'buying_group' | 'discover'
  contact_ref?: string | null
  has_email?: string | null
  has_mobile?: string | null
}
export interface AnalysisSignal {
  ref: string; id: string; title: string; description: string | null; category: string | null
  source: string | null; url: string | null; found_at: string | null
}
export interface Analysis {
  id: string
  created_at: string
  created_by: string
  domain: string
  company: { company_id: string | null; name: string | null; website: string | null; industry: string | null; employee_range: string | null; employee_count: number | null; revenue_range: string | null; country: string | null; last_funding_round: string | null; total_funding: number | null }
  signals: AnalysisSignal[]
  signals_via: string | null
  buyers: Buyer[]
  ai: { used: boolean; model: string | null; summary: string | null; recommendation: { ref: string; rationale: string } | null; skeptic_summary: string | null }
  sources: string[]
  warnings: string[]
  data_source: DataSource
}
export interface AnalysisSummary {
  id: string; created_at: string; created_by: string; domain: string; company_name: string | null; company_id: string | null
  signal_count: number; buyer_count: number; high_priority_buyers: number; ai_used: boolean
}
export interface JobStep { id: string; label: string; state: 'pending' | 'running' | 'done' | 'skipped' | 'failed'; note: string | null; ms: number | null }
export interface Job { id: string; status: 'running' | 'done' | 'failed'; steps: JobStep[]; error: string | null; analysis_id: string | null; domain: string | null; created_at: string }

export interface Overview {
  kpis: { companies_analysed: number; signals_detected: number; buyers_identified: number; high_priority_opportunities: number; analyses_run: number; last_analysis_at: string | null }
  recent_signals: { company: string; domain: string; analysis_id: string; ref: string; title: string; category: string | null; found_at: string | null; description: string | null; linked_buyers: number; ai_linked: boolean }[]
  top_opportunities: { analysis_id: string; domain: string; company: string; signals: number; buyers: number; high_priority_buyers: number; top_buyer_title: string | null; ai_summary: string | null; ai_used: boolean }[]
  recent_activity: AnalysisSummary[]
  network: { domain: string; name: string; analysis_id: string; signals: { ref: string; title: string; category: string | null; found_at: string | null }[]; buyers: { ref: string; title: string | null; priority: Priority | null; signals: string[]; role: string | null }[] }[]
  pipeline: Record<Stage, number>
  data_source: DataSource
}
export interface Count { label: string; count: number }
export interface Analytics {
  companies: number
  signal_categories: Count[]; signal_trend: { date: string; count: number }[]; analysis_trend: { date: string; count: number }[]
  buyer_levels: Count[]; buyer_functions: Count[]; buyer_countries: Count[]; buyer_roles: Count[]; buyer_priorities: Count[]
  opportunity_distribution: Count[]; pipeline_priorities: Count[]
  history: AnalysisSummary[]
  notes: { roles_and_priorities_are_ai_inferred: boolean }
  data_source: DataSource
}
export interface PipelineCard { domain: string; company_name: string | null; stage: Stage; priority: Priority; notes: string; analysis_id: string | null; created_at: string; updated_at: string; updated_by: string }

export interface PanelVote { lens: string; label: string; pick: string; signal: string | null; reason: string }
export interface MessageDraft {
  analysis_id: string
  target: { ref: string; title: string | null; level: string | null; function: string | null; sub_function: string | null; country: string | null; priority: Priority | null; role: string | null }
  targeting: { method: 'mirrorfish_panel' | 'user' | 'analysis_rank' | 'smarte_buying_group'; label: string; votes: PanelVote[]; tally: Record<string, number> }
  why: string | null
  signals: { ref: string; title: string; category: string | null; found_at: string | null; url: string | null }[]
  message: { subject: string; body: string; angle: string; used_signals: string[] }
  tone: string
  ai_used: boolean
  warnings: string[]
  data_source: DataSource
}

export interface MarketSize { filters: Filters; stats: { companies: number; persons: number; breakdown: Count[] }; aggregate_by: string; data_source: DataSource }
export interface RankedAccount {
  company_id: string | null; name: string; website: string | null; industry: string | null; country: string | null; employee_range: string | null
  score: number; tier: string
  fit: { score: number; reasons: string[]; gaps: string[]; basis: string }
  signal: { score: number | null; top: { category: string | null; title: string; age_days?: number | null }[]; recent_30d: number; total: number; state: string }
  warnings: string[]; why_now?: string
}
export interface RankResponse { accounts: RankedAccount[]; warnings: string[]; why_source: string; icp_used: boolean; data_source: DataSource }
export interface CampaignStep { day: number; channel: 'email' | 'linkedin' | 'call'; subject: string; body: string }
export interface CampaignItem {
  domain: string; company: string; analysis_id?: string; skipped?: string; ai_used?: boolean; note?: string | null
  target?: { ref: string; title: string | null; level: string | null; function: string | null; country: string | null; priority: Priority | null; method: string }
  signals?: { ref: string; title: string; category: string | null; found_at: string | null }[]
  steps?: CampaignStep[]
}
export interface Campaign { id: string; name: string; created_at: string; created_by: string; tone: string; product: string; touches: number; items: CampaignItem[]; warnings: string[]; ai_used: boolean; data_source: DataSource }
export interface CampaignSummary { id: string; name: string; created_at: string; created_by: string; tone: string; touches: number; ai_used: boolean; accounts: number }

export interface Contact { full_name: string | null; first_name: string | null; last_name: string | null; linkedin_url: string | null; email: string | null; work_phone: string | null; mobile: string | null; direct_dial: string | null; job_title: string | null; company: string | null; status: string | null }
// ---- Studio modules (src/gtm_studio/studio_api.py) ----
export interface VoiceCommand { heard: string; action: string; path: string | null; params: { text?: string; domain?: string }; say: string; source: 'rules' | 'ai' }
export interface Share extends Count { share: number }
export interface Pattern { companies: number; industries: Share[]; countries: Share[]; size: { min: number; max: number } | null; technologies: Share[] }
export interface Lookalikes { seeds: { domain: string; name: string | null }[]; pattern: Pattern; filters: Filters; total: number; items: (CompanyRow & { similarity: number; reasons: string[] })[]; warnings: string[] }
export interface CompetitorResult {
  competitor: string; matched_on: 'product' | 'vendor'; total: number; page: number; pages: number; items: CompanyRow[]; industries: Count[]
  plays: { angle: string; questions: string[]; avoid: string[] } | null; plays_source: 'ai' | 'template' | null; warnings: string[]
}
export interface TerritoryPlan { total: number; assigned: number; fair_share: number; balance: number; plan: { rep: string; accounts: number; segments: { label: string; part: number | null; parts: number; count: number }[] }[]; warnings: string[] }
export interface AlertItem { id: string; domain: string; company: string; title: string; category: string | null; found_at: string | null; url: string | null; heat: number; priority: Priority; why: string; read: boolean }
export interface AlertList { alerts: AlertItem[]; unread: number; watched: number }
export interface BriefResult {
  company: { name: string | null; industry: string | null; employee_range: string | null; revenue_range: string | null; country: string | null; last_funding_round: string | null }
  signals: { title: string; category: string | null; timestamp: string | null }[]; committee: { title: string }[]
  brief: { summary: string; whyNow: string; talkingPoints: string[]; discoveryQuestions: string[]; objections: { objection: string; response: string }[]; firstTouch: { subject: string; body: string } }
  brief_source: 'ai' | 'template'; sources: string[]; warnings: string[]
}
export interface Playbook {
  id: string; name: string; play: string; goal: string; company: string; domain: string; product: string; analysis_id: string; hypothesis: string
  trigger: { title: string; category: string | null; found_at: string | null } | null
  personas: { ref: string; title: string | null; level: string | null; function: string | null; priority: Priority | null; cares_about: string; message: string; question: string }[]
  tasks: { id: number; day: number; owner: string; channel: string; text: string; done: boolean }[]
  source: 'ai' | 'template'; warnings: string[]
}
export interface PlaybookSummary { id: string; name: string; company: string; created_at: string; done: number; tasks: number }
export interface Audience { companies: { companyname: string | null; companywebsite: string | null }[]; csv: string; titles: Count[]; functions: string[]; levels: string[]; ads: { headline: string; text: string; for: string }[]; ads_source: 'ai' | 'template'; warnings: string[] }
export interface CrmRow { row: number; company: string; domain: string; industry: string; employees: string; country: string; email: string; issues: { type: string; field: string; text: string }[] }
export interface CrmAudit { rows: CrmRow[]; total: number; score: number; complete: number; valid: number; unique: number; clean_rows: number; top_issues: { type: string; field: string; count: number }[] }
export interface CrmChange { row: number; field: string; from: string | null; to: string; kind: 'fill' | 'update' }
export interface CrmEnrich { changes: CrmChange[]; looked_up: number; matched: number; missing: { name: string; reason: string }[] }
export interface WinLossRow { kind: string; value: string; won: number; lost: number; win_rate: number; lift: number }
export interface WinLossResult { won: number; lost: number; base_rate: number; helps: WinLossRow[]; hurts: WinLossRow[]; winners: string[]; warnings: string[] }

export interface AudienceSim {
  generated_at: string; minutes: number; engine: string; rounds: number; simulation_id: string
  smarte_summary: { country: string; companies: number; persons: number; by_department: Record<string, number>; by_seniority: Record<string, number>; source: string; assumptions?: string[] }
  seed_personas: { role: string; group: string; level?: string; cares: string; basis: string }[]
  requirement: string
  profiles: { username?: string; name?: string; bio?: string; persona?: string; profession?: string; interested_topics?: string[]; mbti?: string; age?: string | number }[]
  report: { report_id: string | null; title: string | null; markdown: string }
}

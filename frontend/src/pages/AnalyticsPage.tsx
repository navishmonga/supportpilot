import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { PercentageIndicator } from '../components/ui/StatusChips';
import { 
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, 
  XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, AreaChart, Area 
} from 'recharts';
import { 
  TrendingUp, Clock, CheckCircle2, Sparkles, ShieldCheck, 
  Zap, Calendar, AlertTriangle, ArrowUpRight, ArrowDownRight 
} from 'lucide-react';

const CATEGORY_COLORS: Record<string, string> = {
  billing: '#10b981',
  technical_issue: '#06b6d4',
  account_access: '#8b5cf6',
  feature_request: '#f59e0b',
  refund_cancellation: '#f43f5e',
  general_inquiry: '#64748b',
};

export const AnalyticsPage: React.FC = () => {
  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d'>('30d');

  const getDaysAgo = (range: string) => {
    const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d.toISOString();
  };

  const fromDate = getDaysAgo(dateRange);
  const toDate = new Date().toISOString();

  const { data: overview, isLoading: loadingOverview } = useQuery({
    queryKey: ['analytics-overview', dateRange],
    queryFn: () => api.getAnalyticsOverview(fromDate, toDate),
  });

  const { data: volume = [] } = useQuery({
    queryKey: ['analytics-volume', dateRange],
    queryFn: () => api.getAnalyticsVolume(fromDate, toDate),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['analytics-categories', dateRange],
    queryFn: () => api.getAnalyticsCategories(fromDate, toDate),
  });

  const { data: sentiment = [] } = useQuery({
    queryKey: ['analytics-sentiment', dateRange],
    queryFn: () => api.getAnalyticsSentiment(fromDate, toDate),
  });

  const { data: responseTime = [] } = useQuery({
    queryKey: ['analytics-response-time', dateRange],
    queryFn: () => api.getAnalyticsResponseTime(fromDate, toDate),
  });

  const { data: aiPerf } = useQuery({
    queryKey: ['analytics-ai-performance', dateRange],
    queryFn: () => api.getAnalyticsAIPerformance(fromDate, toDate),
  });

  const { data: queuesData } = useQuery({
    queryKey: ['analytics-queues', dateRange],
    queryFn: () => api.getAnalyticsQueues(fromDate, toDate),
  });

  const totalDrafts =
    (aiPerf?.draft_outcomes?.accepted_as_is || 0) +
    (aiPerf?.draft_outcomes?.edited || 0) +
    (aiPerf?.draft_outcomes?.rewritten || 0) +
    (aiPerf?.draft_outcomes?.discarded || 0);

  const totalCorrections =
    (aiPerf?.correction_by_field?.category || 0) +
    (aiPerf?.correction_by_field?.priority || 0) +
    (aiPerf?.correction_by_field?.sentiment || 0);

  const renderDelta = (current: number, prev: number, invert: boolean = false) => {
    if (prev === null || prev === undefined) return null;
    const diff = current - prev;
    const isPositive = diff >= 0;
    const isGood = invert ? !isPositive : isPositive;

    return (
      <span className={`inline-flex items-center text-[10px] font-bold ${isGood ? 'text-emerald-600' : 'text-rose-600'}`}>
        {isPositive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
        {Math.abs(Math.round(diff * 10) / 10)} vs prev
      </span>
    );
  };

  return (
    <div className="space-y-6">
      
      {/* Top Header & Range Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Monitoring & Performance
          </h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Real-time triage velocity, SLA health, and AI copilot productivity metrics
          </p>
        </div>

        {/* Date Range Selector Pill */}
        <div className="flex items-center bg-[#f1f6f4] p-1 rounded-full border border-emerald-900/5 self-start sm:self-auto">
          {(['7d', '30d', '90d'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setDateRange(r)}
              className={`px-3.5 py-1 rounded-full text-xs font-bold transition-all ${
                dateRange === r
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {r.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Row of 6 FundView Inspired KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        
        {/* 1. Total Tickets */}
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-[0_8px_24px_rgba(0,0,0,0.02)] flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Tickets</span>
          <div className="my-2">
            <span className="text-2xl font-black text-slate-900">{overview?.total_tickets ?? '—'}</span>
          </div>
          {renderDelta(overview?.total_tickets || 0, overview?.total_tickets_prev || 0)}
        </div>

        {/* 2. Avg First Response */}
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-[0_8px_24px_rgba(0,0,0,0.02)] flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Avg Response</span>
          <div className="my-2">
            <span className="text-2xl font-black text-slate-900">{overview?.avg_first_response_minutes ?? '—'}</span>
            <span className="text-xs text-slate-500 font-semibold ml-1">min</span>
          </div>
          {renderDelta(overview?.avg_first_response_minutes || 0, overview?.avg_first_response_minutes_prev || 0, true)}
        </div>

        {/* 3. SLA Compliance */}
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-[0_8px_24px_rgba(0,0,0,0.02)] flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">SLA Met</span>
          <div className="my-2">
            <PercentageIndicator percentage={overview?.sla_compliance_pct ?? 0} color="emerald" />
          </div>
          {renderDelta(overview?.sla_compliance_pct || 0, overview?.sla_compliance_pct_prev || 0)}
        </div>

        {/* 4. AI Draft Usable Rate */}
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-[0_8px_24px_rgba(0,0,0,0.02)] flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Drafts Used</span>
          <div className="my-2">
            <PercentageIndicator percentage={overview?.ai_usable_rate_pct ?? 0} color="lime" />
          </div>
          {renderDelta(overview?.ai_usable_rate_pct || 0, overview?.ai_usable_rate_pct_prev || 0)}
        </div>

        {/* 5. Triage Accuracy */}
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-[0_8px_24px_rgba(0,0,0,0.02)] flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Accuracy</span>
          <div className="my-2">
            <PercentageIndicator percentage={overview?.triage_accuracy_pct ?? 0} color="emerald" />
          </div>
          {renderDelta(overview?.triage_accuracy_pct || 0, overview?.triage_accuracy_pct_prev || 0)}
        </div>

        {/* 6. Estimated Hours Saved */}
        <div className="bg-[#0c110f] text-white rounded-3xl p-4 sm:p-5 border border-emerald-950/20 shadow-xl flex flex-col justify-between">
          <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">Est. Hours Saved</span>
          <div className="my-2">
            <span className="text-2xl font-black text-white">{overview?.est_hours_saved ?? '—'}</span>
            <span className="text-xs text-[#d4f867] font-semibold ml-1">hrs</span>
          </div>
          <span className="text-[10px] text-slate-400 font-medium">Assumes 6m/ticket</span>
        </div>

      </div>

      {/* Charts Grid: Matching FundView Dark & Light Container Blocks */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left: Volume Stacked Bar Chart (8 cols) */}
        <div className="lg:col-span-8 bg-white rounded-[28px] p-5 sm:p-6 border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.03)] space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Ticket Volume & Category Mix</h2>
              <p className="text-xs text-slate-400">Daily ticket intake categorized by triage engine</p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={volume} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="date" tickLine={false} tick={{ fontSize: 10 }} />
                <YAxis tickLine={false} tick={{ fontSize: 10 }} />
                <Tooltip contentStyle={{ borderRadius: '16px', fontSize: '11px', border: '1px solid #e2e8f0' }} />
                <Bar dataKey="billing" stackId="a" fill={CATEGORY_COLORS.billing} radius={[0, 0, 0, 0]} />
                <Bar dataKey="technical_issue" stackId="a" fill={CATEGORY_COLORS.technical_issue} />
                <Bar dataKey="account_access" stackId="a" fill={CATEGORY_COLORS.account_access} />
                <Bar dataKey="feature_request" stackId="a" fill={CATEGORY_COLORS.feature_request} />
                <Bar dataKey="refund_cancellation" stackId="a" fill={CATEGORY_COLORS.refund_cancellation} />
                <Bar dataKey="general_inquiry" stackId="a" fill={CATEGORY_COLORS.general_inquiry} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Category Mix Donut Chart (4 cols) */}
        <div className="lg:col-span-4 bg-white rounded-[28px] p-5 sm:p-6 border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.03)] space-y-3 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Category Share</h2>
            <p className="text-xs text-slate-400">Percentage distribution</p>
          </div>

          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categories}
                  dataKey="count"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={75}
                  paddingAngle={3}
                >
                  {categories.map((entry: any, index: number) => (
                    <Cell key={`cell-${index}`} fill={CATEGORY_COLORS[entry.category] || '#94a3b8'} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: '16px', fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] pt-2 border-t border-slate-100">
            {categories.slice(0, 4).map((c: any) => (
              <div key={c.category} className="flex items-center gap-1.5 truncate">
                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: CATEGORY_COLORS[c.category] || '#94a3b8' }} />
                <span className="text-slate-600 truncate capitalize">{c.category.replace('_', ' ')}</span>
                <span className="font-bold text-slate-800 ml-auto">{c.count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Row 2: Sentiment Trend (Dark FundView Block) */}
        <div className="lg:col-span-6 bg-[#0c110f] text-white rounded-[28px] p-5 sm:p-6 border border-emerald-950/30 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#10b981]" />
                Customer Sentiment Wave
              </h2>
              <p className="text-xs text-slate-400">Customer sentiment trend (Positive / Neutral / Negative)</p>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sentiment} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorSentiment" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.6}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis domain={[-1, 1]} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderRadius: '16px', color: '#fff', border: 'none' }} />
                <Area type="monotone" dataKey="avg_score" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorSentiment)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Row 2: Response Time Trend (Avg vs P90) */}
        <div className="lg:col-span-6 bg-white rounded-[28px] p-5 sm:p-6 border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.03)] space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">First-Response Time Trajectory</h2>
            <p className="text-xs text-slate-400">Typical response time vs slower resolution times (in minutes)</p>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={responseTime} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="date" tickLine={false} tick={{ fontSize: 10 }} />
                <YAxis tickLine={false} tick={{ fontSize: 10 }} />
                <Tooltip contentStyle={{ borderRadius: '16px', fontSize: '11px' }} />
                <Line type="monotone" dataKey="avg_minutes" name="Avg Minutes" stroke="#10b981" strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="p90_minutes" name="P90 Minutes" stroke="#f59e0b" strokeWidth={2} strokeDasharray="3 3" dot={false} />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Row 3: AI Copilot Outcomes & Corrections */}
        <div className="lg:col-span-12 bg-white rounded-[28px] p-5 sm:p-6 border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.03)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                AI Copilot Quality & Draft Outcomes
              </h2>
              <p className="text-xs text-slate-400">Agent acceptance rates and feedback loop corrections</p>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                {totalDrafts} Total Drafts Evaluated
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center pt-2">
            {/* Draft Outcomes Stacked Horizontal Bar */}
            <div className="lg:col-span-7 space-y-3">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Draft Resolution Breakdown</span>
              <div className="h-28 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={[
                      {
                        name: 'Drafts',
                        accepted_as_is: aiPerf?.draft_outcomes?.accepted_as_is || 0,
                        edited: aiPerf?.draft_outcomes?.edited || 0,
                        rewritten: aiPerf?.draft_outcomes?.rewritten || 0,
                        discarded: aiPerf?.draft_outcomes?.discarded || 0,
                      }
                    ]}
                    margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                  >
                    <XAxis type="number" hide />
                    <YAxis type="category" dataKey="name" hide />
                    <Tooltip contentStyle={{ borderRadius: '16px', fontSize: '11px' }} />
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                    <Bar dataKey="accepted_as_is" name="Accepted As-Is" stackId="outcomes" fill="#10b981" radius={[4, 0, 0, 4]} />
                    <Bar dataKey="edited" name="Edited by Agent" stackId="outcomes" fill="#06b6d4" />
                    <Bar dataKey="rewritten" name="Rewritten" stackId="outcomes" fill="#f59e0b" />
                    <Bar dataKey="discarded" name="Discarded" stackId="outcomes" fill="#f43f5e" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 text-center text-xs">
                <div className="p-2 rounded-xl bg-emerald-50/70 border border-emerald-100">
                  <span className="text-[10px] text-emerald-700 font-semibold block">Accepted As-Is</span>
                  <span className="text-sm font-bold text-emerald-800">{aiPerf?.draft_outcomes?.accepted_as_is || 0}</span>
                </div>
                <div className="p-2 rounded-xl bg-cyan-50/70 border border-cyan-100">
                  <span className="text-[10px] text-cyan-700 font-semibold block">Edited</span>
                  <span className="text-sm font-bold text-cyan-800">{aiPerf?.draft_outcomes?.edited || 0}</span>
                </div>
                <div className="p-2 rounded-xl bg-amber-50/70 border border-amber-100">
                  <span className="text-[10px] text-amber-700 font-semibold block">Rewritten</span>
                  <span className="text-sm font-bold text-amber-800">{aiPerf?.draft_outcomes?.rewritten || 0}</span>
                </div>
                <div className="p-2 rounded-xl bg-rose-50/70 border border-rose-100">
                  <span className="text-[10px] text-rose-700 font-semibold block">Discarded</span>
                  <span className="text-sm font-bold text-rose-800">{aiPerf?.draft_outcomes?.discarded || 0}</span>
                </div>
              </div>
            </div>

            {/* Field Corrections Breakdown Table */}
            <div className="lg:col-span-5 space-y-3">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Agent Field Corrections</span>
              <div className="border border-slate-200/80 rounded-2xl overflow-hidden bg-slate-50/50">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 text-slate-600 font-semibold text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Field</th>
                      <th className="py-2.5 px-3 text-right">Corrections</th>
                      <th className="py-2.5 px-3 text-right">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    <tr>
                      <td className="py-2 px-3 flex items-center gap-1.5 font-semibold text-slate-900">
                        <span className="w-2 h-2 rounded-full bg-blue-500" />
                        Category
                      </td>
                      <td className="py-2 px-3 text-right font-bold">{aiPerf?.correction_by_field?.category || 0}</td>
                      <td className="py-2 px-3 text-right text-slate-500">
                        {totalCorrections > 0 ? `${Math.round(((aiPerf?.correction_by_field?.category || 0) / totalCorrections) * 100)}%` : '0%'}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 flex items-center gap-1.5 font-semibold text-slate-900">
                        <span className="w-2 h-2 rounded-full bg-amber-500" />
                        Priority
                      </td>
                      <td className="py-2 px-3 text-right font-bold">{aiPerf?.correction_by_field?.priority || 0}</td>
                      <td className="py-2 px-3 text-right text-slate-500">
                        {totalCorrections > 0 ? `${Math.round(((aiPerf?.correction_by_field?.priority || 0) / totalCorrections) * 100)}%` : '0%'}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 flex items-center gap-1.5 font-semibold text-slate-900">
                        <span className="w-2 h-2 rounded-full bg-purple-500" />
                        Sentiment
                      </td>
                      <td className="py-2 px-3 text-right font-bold">{aiPerf?.correction_by_field?.sentiment || 0}</td>
                      <td className="py-2 px-3 text-right text-slate-500">
                        {totalCorrections > 0 ? `${Math.round(((aiPerf?.correction_by_field?.sentiment || 0) / totalCorrections) * 100)}%` : '0%'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Row 4: Queue Health & Workload Table */}
        <div className="lg:col-span-12 bg-white rounded-[28px] p-5 sm:p-6 border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.03)] space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Queue Health & Team Workload</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Queues list */}
            <div>
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-2">Queue Status</span>
              <div className="space-y-2">
                {queuesData?.queues?.map((q: any) => (
                  <div key={q.queue} className="p-3 rounded-2xl bg-slate-50 border border-slate-200/60 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-slate-800">{q.queue}</p>
                      <p className="text-slate-400 text-[11px]">Avg response: {q.avg_first_response_minutes}m</p>
                    </div>
                    <div className="text-right">
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                        {q.open} open
                      </span>
                      {q.breached > 0 && (
                        <p className="text-[10px] text-red-600 font-semibold mt-0.5">{q.breached} breached</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Agent workload */}
            <div>
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-2">Agent Capacity</span>
              <div className="space-y-2">
                {queuesData?.agents?.map((a: any) => (
                  <div key={a.agent} className="p-3 rounded-2xl bg-slate-50 border border-slate-200/60 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white shadow-sm" style={{ backgroundColor: a.avatar_color }}>
                        {a.agent.split(' ').map((n: string) => n[0]).join('')}
                      </div>
                      <div>
                        <p className="font-bold text-slate-800">{a.agent}</p>
                        <p className="text-slate-400 text-[11px]">{a.resolved_in_range} resolved in range</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-200/80 text-slate-800 font-bold text-[11px]">
                      {a.open} active
                    </span>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>

      </div>

    </div>
  );
};

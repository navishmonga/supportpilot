import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { 
  CategoryChip, PriorityChip, SentimentChip, StatusChip, SLABadge, MetricPill 
} from '../components/ui/StatusChips';
import { TicketHoverCard } from '../components/ui/TicketHoverCard';
import { 
  Search, Filter, X, RefreshCw, ChevronLeft, ChevronRight, 
  Sparkles, AlertTriangle, ShieldAlert, Clock, Inbox, ArrowUpDown, ExternalLink
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

export const TicketsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Search and Filters
  const [searchInput, setSearchInput] = useState(searchParams.get('q') || '');
  const activeTab = searchParams.get('tab') || 'all';
  const categoryFilter = searchParams.get('category') || '';
  const priorityFilter = searchParams.get('priority') || '';
  const statusFilter = searchParams.get('status') || '';
  const sentimentFilter = searchParams.get('sentiment') || '';
  const sortParam = searchParams.get('sort') || 'created_at';
  const orderParam = searchParams.get('order') || 'desc';
  const page = parseInt(searchParams.get('page') || '1', 10);

  // Debounce search
  useEffect(() => {
    const handler = setTimeout(() => {
      const nextParams = new URLSearchParams(searchParams);
      if (searchInput.trim()) {
        nextParams.set('q', searchInput.trim());
      } else {
        nextParams.delete('q');
      }
      nextParams.set('page', '1');
      setSearchParams(nextParams);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchInput]);

  // Build query arguments based on active tab and filters
  const buildQueryParams = () => {
    const params: Record<string, any> = {
      page,
      page_size: 20,
      sort: sortParam,
      order: orderParam,
    };

    if (searchParams.get('q')) params.q = searchParams.get('q');
    if (categoryFilter) params.category = categoryFilter;
    if (priorityFilter) params.priority = priorityFilter;
    if (statusFilter) params.status = statusFilter;
    if (sentimentFilter) params.sentiment = sentimentFilter;

    if (activeTab === 'open_only') {
      if (!statusFilter) {
        params.status = ['new', 'open', 'pending_customer'];
      }
    } else if (activeTab === 'my_tickets' && user?.id) {
      params.assignee_id = 'me';
    } else if (activeTab === 'unassigned') {
      params.assignee_id = 'unassigned';
    } else if (activeTab === 'needs_review') {
      params.needs_review = true;
    } else if (activeTab === 'sla_at_risk') {
      params.sla_state = 'at_risk';
    } else if (activeTab === 'spam') {
      params.include_spam = true;
      params.status = 'closed';
    }

    return params;
  };

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['tickets', searchParams.toString()],
    queryFn: () => api.getTickets(buildQueryParams()),
    refetchInterval: 10000, // auto-refresh every 10s
  });

  // Overview stats for top pills
  const { data: overviewData } = useQuery({
    queryKey: ['analytics-overview-pills'],
    queryFn: () => api.getAnalyticsOverview(),
    refetchInterval: 15000,
  });

  const updateParam = (key: string, value: string) => {
    const nextParams = new URLSearchParams(searchParams);
    if (value) {
      nextParams.set(key, value);
    } else {
      nextParams.delete(key);
    }
    if (key !== 'page') {
      nextParams.set('page', '1');
    }
    setSearchParams(nextParams);
  };

  const clearAllFilters = () => {
    setSearchInput('');
    setSearchParams(new URLSearchParams({ tab: 'all', page: '1' }));
  };

  const hasActiveFilters = Boolean(
    searchParams.get('q') || categoryFilter || priorityFilter || statusFilter || sentimentFilter || activeTab !== 'all'
  );

  return (
    <div className="space-y-6">
      
      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            Ticket Inbox
            {isFetching && <RefreshCw className="w-4 h-4 text-emerald-600 animate-spin" />}
          </h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Intelligently triaged by SupportPilot AI • Powered by Knowledge Base
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={() => window.open('/submit', '_blank')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/90 shadow-sm transition-all hover:border-slate-300"
            title="Open customer form in a new tab"
          >
            <ExternalLink className="w-3.5 h-3.5 text-emerald-600" />
            <span>Open Customer Form</span>
          </button>
        </div>
      </div>

      {/* Quick Filter Badges Row (FundView Badge Carousel) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          <MetricPill
            label="Total"
            value={overviewData?.total_tickets ?? '—'}
            active={activeTab === 'all'}
            onClick={() => updateParam('tab', 'all')}
          />
          <MetricPill
            label="Open"
            value={overviewData?.open_tickets ?? '—'}
            active={activeTab === 'open_only'}
            onClick={() => updateParam('tab', 'open_only')}
          />
          <MetricPill
            label="My Tickets"
            value="Active"
            active={activeTab === 'my_tickets'}
            onClick={() => updateParam('tab', 'my_tickets')}
          />
          <MetricPill
            label="Needs Review"
            value={overviewData?.needs_review_count ?? '—'}
            active={activeTab === 'needs_review'}
            onClick={() => updateParam('tab', 'needs_review')}
          />
          <MetricPill
            label="SLA At Risk"
            value="Watch"
            active={activeTab === 'sla_at_risk'}
            onClick={() => updateParam('tab', 'sla_at_risk')}
          />
        </div>

      {/* Main Table Card (Ultra-Rounded, Pure White) */}
      <div className="bg-white rounded-[28px] border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.03)] overflow-hidden">
        
        {/* Search & Filter Toolbar */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-[#fafcfb]">
          
          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search reference, subject, customer, summary..."
              className="w-full pl-10 pr-4 py-2 rounded-full text-xs sm:text-sm bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800 placeholder:text-slate-400 shadow-sm"
            />
            {searchInput && (
              <button
                onClick={() => setSearchInput('')}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Dropdowns */}
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={categoryFilter}
              onChange={(e) => updateParam('category', e.target.value)}
              className="px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-slate-200 text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500 shadow-sm"
            >
              <option value="">All Categories</option>
              <option value="billing">Billing</option>
              <option value="technical_issue">Technical Issue</option>
              <option value="account_access">Account Access</option>
              <option value="feature_request">Feature Request</option>
              <option value="refund_cancellation">Refund / Cancellation</option>
              <option value="general_inquiry">General Inquiry</option>
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => updateParam('priority', e.target.value)}
              className="px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-slate-200 text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500 shadow-sm"
            >
              <option value="">All Priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => updateParam('status', e.target.value)}
              className="px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-slate-200 text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500 shadow-sm"
            >
              <option value="">All Statuses</option>
              <option value="new">New</option>
              <option value="open">Open</option>
              <option value="pending_customer">Pending Customer</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>

            {hasActiveFilters && (
              <button
                onClick={clearAllFilters}
                className="px-3 py-1.5 rounded-full text-xs font-medium text-red-600 hover:bg-red-50 transition-colors"
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>

        {/* Table View */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-[#fbfdfc] text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3.5 pl-6 pr-3">Ref</th>
                <th className="py-3.5 px-3">Subject & AI Summary</th>
                <th className="py-3.5 px-3">Customer</th>
                <th className="py-3.5 px-3">Category</th>
                <th className="py-3.5 px-3">Priority</th>
                <th className="py-3.5 px-3">Sentiment</th>
                <th className="py-3.5 px-3">Status</th>
                <th className="py-3.5 px-3">Assignee</th>
                <th className="py-3.5 px-3">SLA Status</th>
                <th className="py-3.5 pr-6 pl-3 text-right">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {isLoading ? (
                // Skeleton loading rows
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-4 pl-6 pr-3"><div className="h-4 w-14 bg-slate-200 rounded-full" /></td>
                    <td className="py-4 px-3"><div className="h-4 w-48 bg-slate-200 rounded mb-1" /><div className="h-3 w-64 bg-slate-100 rounded" /></td>
                    <td className="py-4 px-3"><div className="h-4 w-24 bg-slate-200 rounded" /></td>
                    <td className="py-4 px-3"><div className="h-5 w-20 bg-slate-200 rounded-full" /></td>
                    <td className="py-4 px-3"><div className="h-5 w-16 bg-slate-200 rounded-full" /></td>
                    <td className="py-4 px-3"><div className="h-4 w-16 bg-slate-200 rounded" /></td>
                    <td className="py-4 px-3"><div className="h-5 w-16 bg-slate-200 rounded-full" /></td>
                    <td className="py-4 px-3"><div className="h-6 w-6 bg-slate-200 rounded-full" /></td>
                    <td className="py-4 px-3"><div className="h-5 w-20 bg-slate-200 rounded-full" /></td>
                    <td className="py-4 pr-6 pl-3 text-right"><div className="h-3 w-16 bg-slate-200 rounded ml-auto" /></td>
                  </tr>
                ))
              ) : data?.items?.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-16 text-center text-slate-400">
                    <Inbox className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                    <p className="font-semibold text-slate-600 text-sm">No tickets match your filters.</p>
                    <p className="text-xs text-slate-400 mt-1">Try adjusting your search criteria or clearing filters.</p>
                  </td>
                </tr>
              ) : (
                data?.items?.map((ticket) => {
                  const isAnalyzing = ticket.processing_status === 'pending' || ticket.processing_status === 'processing';
                  return (
                    <tr
                      key={ticket.id}
                      onClick={() => navigate(`/tickets/${ticket.id}`)}
                      className="hover:bg-emerald-50/40 cursor-pointer transition-colors group"
                    >
                      {/* Reference */}
                      <td className="py-4 pl-6 pr-3 font-bold text-slate-900 whitespace-nowrap">
                        <span className="px-2 py-1 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px] group-hover:bg-white group-hover:text-emerald-700 transition-colors border border-slate-200/60">
                          {ticket.reference}
                        </span>
                      </td>

                      {/* Subject & Summary */}
                      <td className="py-4 px-3 max-w-xs md:max-w-md">
                        <TicketHoverCard
                          subject={ticket.subject}
                          summary={ticket.summary}
                          reference={ticket.reference}
                          requiresHumanReview={ticket.requires_human_review}
                          delayMs={300}
                        >
                          <div className="flex items-center gap-1.5 font-bold text-slate-900 truncate">
                            {ticket.requires_human_review && (
                              <span title="Needs Human Review" className="text-red-500 flex-shrink-0">
                                <ShieldAlert className="w-3.5 h-3.5" />
                              </span>
                            )}
                            <span className="truncate" title={ticket.subject}>{ticket.subject}</span>
                          </div>
                          <p className="text-[11px] text-slate-500 font-medium truncate mt-0.5" title={ticket.summary || ticket.customer_email}>
                            {isAnalyzing ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600 font-medium animate-pulse">
                                <Sparkles className="w-3 h-3" /> AI is reading this ticket...
                              </span>
                            ) : (
                              ticket.summary || ticket.customer_email
                            )}
                          </p>
                        </TicketHoverCard>
                      </td>

                      {/* Customer */}
                      <td className="py-4 px-3 whitespace-nowrap">
                        <p className="font-semibold text-slate-800">{ticket.customer_name}</p>
                        <p className="text-[11px] text-slate-400 truncate max-w-[130px]">{ticket.customer_email}</p>
                      </td>

                      {/* Category */}
                      <td className="py-4 px-3 whitespace-nowrap">
                        {isAnalyzing ? (
                          <div className="h-5 w-20 rounded-full animate-shimmer" />
                        ) : (
                          <CategoryChip category={ticket.category} />
                        )}
                      </td>

                      {/* Priority */}
                      <td className="py-4 px-3 whitespace-nowrap">
                        {isAnalyzing ? (
                          <div className="h-5 w-16 rounded-full animate-shimmer" />
                        ) : (
                          <PriorityChip priority={ticket.priority} />
                        )}
                      </td>

                      {/* Sentiment */}
                      <td className="py-4 px-3 whitespace-nowrap">
                        {isAnalyzing ? (
                          <div className="h-4 w-12 rounded animate-shimmer" />
                        ) : (
                          <SentimentChip sentiment={ticket.sentiment} score={ticket.sentiment_score} />
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-4 px-3 whitespace-nowrap">
                        <StatusChip status={ticket.status} />
                      </td>

                      {/* Assignee */}
                      <td className="py-4 px-3 whitespace-nowrap">
                        {ticket.assignee ? (
                          <div className="flex items-center gap-1.5" title={ticket.assignee.name}>
                            <div 
                              className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shadow-sm flex-shrink-0"
                              style={{ backgroundColor: ticket.assignee.avatar_color }}
                            >
                              {ticket.assignee.name.split(' ').map(n => n[0]).join('')}
                            </div>
                            <span className="text-[11px] font-medium text-slate-700 hidden lg:inline truncate max-w-[80px]">
                              {ticket.assignee.name.split(' ')[0]}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 font-medium text-[11px]">Unassigned</span>
                        )}
                      </td>

                      {/* SLA */}
                      <td className="py-4 px-3 whitespace-nowrap">
                        <SLABadge 
                          sla_state={ticket.sla_state} 
                          due_at={ticket.sla_first_response_due_at} 
                          responded_at={ticket.first_responded_at}
                        />
                      </td>

                      {/* Created */}
                      <td className="py-4 pr-6 pl-3 text-right whitespace-nowrap text-[11px] text-slate-400 font-medium">
                        {ticket.created_at ? formatDistanceToNow(new Date(ticket.created_at), { addSuffix: true }) : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {data && data.total > 0 && (
          <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 bg-[#fbfdfc]">
            <p className="font-medium">
              Showing <span className="font-semibold text-slate-800">{(page - 1) * data.page_size + 1}</span> to{' '}
              <span className="font-semibold text-slate-800">
                {Math.min(page * data.page_size, data.total)}
              </span>{' '}
              of <span className="font-semibold text-slate-800">{data.total}</span> tickets
            </p>

            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => updateParam('page', String(page - 1))}
                className="p-1.5 rounded-full border border-slate-200 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-semibold text-slate-800">Page {page} of {Math.ceil(data.total / data.page_size)}</span>
              <button
                disabled={page >= Math.ceil(data.total / data.page_size)}
                onClick={() => updateParam('page', String(page + 1))}
                className="p-1.5 rounded-full border border-slate-200 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

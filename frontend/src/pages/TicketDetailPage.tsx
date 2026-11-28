import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { 
  CategoryChip, PriorityChip, SentimentChip, StatusChip, SLABadge 
} from '../components/ui/StatusChips';
import { 
  Category, Priority, Sentiment, TicketStatus 
} from '../types';
import { 
  ArrowLeft, Sparkles, Send, Lock, RotateCcw, Trash2, CheckCircle2, 
  AlertTriangle, ShieldAlert, ChevronDown, ChevronUp, Clock, User, 
  Mail, MessageSquare, History, Tag, FileText, Check, Bot
} from 'lucide-react';
import { formatDistanceToNow, format } from 'date-fns';

export const TicketDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [composerMode, setComposerMode] = useState<'reply' | 'note'>('reply');
  const [replyBody, setReplyBody] = useState('');
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const [showSimulateModal, setShowSimulateModal] = useState(false);
  const [simulateBody, setSimulateBody] = useState('');
  const [selectedKBModalDoc, setSelectedKBModalDoc] = useState<{ title: string; content: string } | null>(null);
  const [reroutePrompt, setReroutePrompt] = useState<{
    category: string;
    targetQueueId: string;
    targetQueueName: string;
  } | null>(null);

  const CATEGORY_TO_QUEUE: Record<string, { id: string; name: string }> = {
    billing: { id: 'q-billing', name: 'Billing' },
    refund_cancellation: { id: 'q-billing', name: 'Billing' },
    technical_issue: { id: 'q-technical-support', name: 'Technical Support' },
    account_access: { id: 'q-technical-support', name: 'Technical Support' },
    feature_request: { id: 'q-product-feedback', name: 'Product Feedback' },
    general_inquiry: { id: 'q-general', name: 'General' },
  };

  const { data: ticket, isLoading, isError, refetch } = useQuery({
    queryKey: ['ticket', id],
    queryFn: () => api.getTicket(id!),
    enabled: Boolean(id),
    refetchInterval: (query) => {
      const t = query.state.data;
      if (t?.processing_status === 'pending' || t?.processing_status === 'processing') {
        return 3000;
      }
      return 15000;
    },
  });

  const { data: agents = [] } = useQuery({
    queryKey: ['agents'],
    queryFn: () => api.getAgents(),
  });

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: () => api.getHealth(),
    staleTime: 60000,
  });

  // Mutations
  const updateTicketMutation = useMutation({
    mutationFn: (payload: Record<string, any>) => api.updateTicket(id!, payload),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['ticket', id] });
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      if (variables.category) {
        const catKey = typeof variables.category === 'string' ? variables.category : variables.category?.value;
        const targetQ = CATEGORY_TO_QUEUE[catKey];
        if (targetQ && targetQ.id !== ticket?.queue_id) {
          setReroutePrompt({
            category: catKey.replace(/_/g, ' '),
            targetQueueId: targetQ.id,
            targetQueueName: targetQ.name,
          });
        }
      }
      if (variables.category || variables.priority || variables.sentiment) {
        setFeedbackToast('Corrected — thanks for teaching SupportPilot AI!');
        setTimeout(() => setFeedbackToast(null), 4000);
      }
    },
  });

  const sendMessageMutation = useMutation({
    mutationFn: ({ body, isNote }: { body: string; isNote: boolean }) =>
      api.addMessage(id!, body, isNote),
    onSuccess: () => {
      setReplyBody('');
      queryClient.invalidateQueries({ queryKey: ['ticket', id] });
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      setFeedbackToast('Sent (simulated email dispatch)');
      setTimeout(() => setFeedbackToast(null), 3000);
    },
  });

  const regenerateDraftMutation = useMutation({
    mutationFn: () => api.regenerateDraft(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ticket', id] });
      setFeedbackToast('Draft regeneration scheduled...');
      setTimeout(() => setFeedbackToast(null), 3000);
    },
  });

  const discardDraftMutation = useMutation({
    mutationFn: () => api.discardDraft(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ticket', id] });
    },
  });

  const reanalyzeMutation = useMutation({
    mutationFn: () => api.reanalyzeTicket(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ticket', id] });
      setFeedbackToast('AI re-analysis in progress...');
      setTimeout(() => setFeedbackToast(null), 3000);
    },
  });

  const simulateReplyMutation = useMutation({
    mutationFn: (body: string) => api.simulateCustomerReply(id!, body),
    onSuccess: () => {
      setShowSimulateModal(false);
      setSimulateBody('');
      queryClient.invalidateQueries({ queryKey: ['ticket', id] });
      setFeedbackToast('Customer reply simulated! Draft is regenerating...');
      setTimeout(() => setFeedbackToast(null), 3500);
    },
  });

  const handleUseDraft = () => {
    if (ticket?.latest_draft?.body) {
      setReplyBody(ticket.latest_draft.body);
      setComposerMode('reply');
    }
  };

  const handleSend = () => {
    if (!replyBody.trim()) return;
    sendMessageMutation.mutate({ body: replyBody.trim(), isNote: composerMode === 'note' });
  };

  if (isLoading) {
    return (
      <div className="py-20 text-center text-slate-500">
        <Sparkles className="w-8 h-8 mx-auto mb-3 text-emerald-600 animate-spin" />
        <p className="font-semibold text-sm">Loading ticket conversation...</p>
      </div>
    );
  }

  if (isError || !ticket) {
    return (
      <div className="py-20 text-center text-slate-600 space-y-3">
        <p className="font-bold text-base text-slate-800">Unable to load ticket</p>
        <p className="text-xs text-slate-500 max-w-sm mx-auto">
          The requested ticket could not be loaded or was not found.
        </p>
        <div className="flex items-center justify-center gap-2 pt-1">
          <button
            onClick={() => refetch()}
            className="px-4 py-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-sm"
          >
            Retry
          </button>
          <button
            onClick={() => navigate('/tickets')}
            className="px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm"
          >
            Return to Inbox
          </button>
        </div>
      </div>
    );
  }

  const isAnalyzing = ticket.processing_status === 'pending' || ticket.processing_status === 'processing';
  const latestDraft = ticket.latest_draft;

  return (
    <div className="space-y-6">
      
      {/* Toast Notification Banner */}
      {feedbackToast && (
        <div className="fixed top-6 right-8 z-50 px-4 py-3 rounded-2xl bg-slate-900 text-white text-xs font-semibold shadow-2xl flex items-center gap-2 animate-slide-down">
          <Sparkles className="w-4 h-4 text-[#d4f867]" />
          <span>{feedbackToast}</span>
        </div>
      )}

      {/* Top Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/tickets')}
            className="p-2 rounded-full bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 transition-colors shadow-sm"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200">
                {ticket.reference}
              </span>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 truncate max-w-xl">
                {ticket.subject}
              </h1>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              From <span className="font-semibold text-slate-700">{ticket.customer_name}</span> ({ticket.customer_email}) • Channel: <span className="capitalize">{ticket.channel.replace('_', ' ')}</span>
            </p>
          </div>
        </div>

        {/* Quick Actions (Status & Resolve) */}
        <div className="flex items-center gap-2">
          {/* Status Dropdown */}
          <select
            value={ticket.status}
            onChange={(e) => updateTicketMutation.mutate({ status: e.target.value })}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white border border-slate-200 text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
          >
            <option value="new">Status: New</option>
            <option value="open">Status: Open</option>
            <option value="pending_customer">Status: Pending Customer</option>
            <option value="resolved">Status: Resolved</option>
            <option value="closed">Status: Closed</option>
          </select>

          {ticket.status !== 'resolved' && (
            <button
              onClick={() => updateTicketMutation.mutate({ status: 'resolved' })}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-all"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Resolve</span>
            </button>
          )}

          {/* Demo Button: Simulate Customer Reply */}
          {Boolean(health?.demo_mode) && (
            <button
              onClick={() => setShowSimulateModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
              title="Simulate customer reply in demo mode"
            >
              <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
              <span className="hidden sm:inline">Simulate Reply</span>
            </button>
          )}
        </div>
      </div>

      {/* Category Re-route Prompt Banner (ISSUE-029) */}
      {reroutePrompt && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-slide-down shadow-sm">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>
              Category changed to <strong className="capitalize">{reroutePrompt.category}</strong>. Re-route ticket to <strong>{reroutePrompt.targetQueueName}</strong>?
            </span>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              onClick={() => {
                updateTicketMutation.mutate({ queue_id: reroutePrompt.targetQueueId });
                setReroutePrompt(null);
              }}
              className="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-colors shadow-sm"
            >
              Re-route Now
            </button>
            <button
              onClick={() => setReroutePrompt(null)}
              className="px-3 py-1.5 rounded-full bg-white hover:bg-emerald-100/80 text-emerald-800 border border-emerald-200/80 font-medium transition-colors"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main 2-Column Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* LEFT COLUMN: Conversation Thread & AI Draft & Composer (≈ 65%) */}
        <div className="lg:col-span-8 space-y-5">
          
          {/* Pipeline Failed Banner & Retry CTA (ISSUE-030) */}
          {ticket.processing_status === 'failed' && (
            <div className="p-4 sm:p-5 rounded-[24px] bg-red-50 border border-red-200 text-red-900 space-y-3 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-bold text-xs sm:text-sm text-red-900">AI Analysis & Drafting Failed</h3>
                    <p className="text-xs text-red-700 mt-0.5 leading-relaxed">
                      {ticket.processing_error || 'An unexpected error occurred during the LLM pipeline execution.'}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => reanalyzeMutation.mutate()}
                  disabled={reanalyzeMutation.isPending}
                  className="px-4 py-2 rounded-full bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5 shadow-sm transition-colors flex-shrink-0 self-start"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${reanalyzeMutation.isPending ? 'animate-spin' : ''}`} />
                  <span>{reanalyzeMutation.isPending ? 'Retrying...' : 'Retry AI Analysis'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Messages Thread Container */}
          <div className="bg-white rounded-[28px] border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 text-xs text-slate-500 font-semibold uppercase tracking-wider">
              <span>Conversation History</span>
              <span>{ticket.messages.length} messages</span>
            </div>

            <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2 scrollbar-thin">
              {ticket.messages.map((msg) => {
                const isCustomer = msg.sender_type === 'customer';
                const isNote = msg.is_internal_note;

                if (isNote) {
                  return (
                    <div key={msg.id} className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200/80 text-xs text-amber-950">
                      <div className="flex items-center justify-between font-bold mb-1 text-amber-900">
                        <span className="flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-amber-700" />
                          Internal Note • {msg.sender_name}
                        </span>
                        <span className="text-[10px] text-amber-700 font-normal">
                          {format(new Date(msg.created_at), 'MMM d, h:mm a')}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap text-slate-800 font-medium leading-relaxed">{msg.body}</p>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isCustomer ? 'items-start' : 'items-end'}`}
                  >
                    <div className="flex items-center gap-2 mb-1 px-1">
                      <span className="text-[11px] font-bold text-slate-700">{msg.sender_name}</span>
                      <span className="text-[10px] text-slate-400">
                        {formatDistanceToNow(new Date(msg.created_at), { addSuffix: true })}
                      </span>
                    </div>
                    <div
                      className={`max-w-[85%] rounded-3xl p-4 text-xs sm:text-sm leading-relaxed ${
                        isCustomer
                          ? 'bg-[#f4f7f6] text-slate-800 rounded-tl-sm border border-slate-200/60'
                          : 'bg-slate-900 text-white rounded-tr-sm shadow-md shadow-slate-950/10'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.body}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* AI SUGGESTED REPLY DRAFT CARD */}
          {latestDraft && latestDraft.status === 'pending' && (
            <div className="bg-[#f0faf6] rounded-[28px] border border-emerald-300/80 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-emerald-600 flex items-center justify-center text-white">
                    <Sparkles className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs font-bold text-slate-900">AI Suggested Reply</span>
                  
                  {/* Confidence Badge */}
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                    latestDraft.confidence === 'high' ? 'bg-emerald-200 text-emerald-900' :
                    latestDraft.confidence === 'medium' ? 'bg-amber-200 text-amber-900' : 'bg-red-200 text-red-900'
                  }`}>
                    {latestDraft.confidence} Confidence
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleUseDraft}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-all"
                  >
                    <span>Use Draft</span>
                  </button>
                  <button
                    onClick={() => regenerateDraftMutation.mutate()}
                    disabled={regenerateDraftMutation.isPending}
                    className="p-1.5 rounded-full bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 transition-colors"
                    title="Regenerate draft"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${regenerateDraftMutation.isPending ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    onClick={() => discardDraftMutation.mutate()}
                    className="p-1.5 rounded-full bg-white hover:bg-red-50 text-slate-400 hover:text-red-600 border border-slate-200 transition-colors"
                    title="Discard draft"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Draft Body Preview */}
              <div className="p-3.5 rounded-2xl bg-white border border-emerald-200 text-xs text-slate-800 leading-relaxed font-normal whitespace-pre-wrap">
                {latestDraft.body}
              </div>

              {/* Internal Note Suggestion if any */}
              {latestDraft.suggested_internal_note && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                  <span><strong>AI Tip for Agent:</strong> {latestDraft.suggested_internal_note}</span>
                </div>
              )}

              {/* Missing information warning if any */}
              {latestDraft.missing_information?.length > 0 && (
                <div className="p-2.5 rounded-xl bg-orange-50 border border-orange-200 text-[11px] text-orange-900 flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-orange-600 flex-shrink-0" />
                  <span><strong>The AI couldn't find:</strong> {latestDraft.missing_information.join('; ')}</span>
                </div>
              )}

              {/* Sources Toggle */}
              {latestDraft.sources?.length > 0 && (
                <div>
                  <button
                    onClick={() => setSourcesOpen(!sourcesOpen)}
                    className="text-[11px] font-semibold text-emerald-800 hover:text-emerald-950 flex items-center gap-1"
                  >
                    <span>Referenced Knowledge Sources ({latestDraft.sources.length} articles)</span>
                    {sourcesOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>

                  {sourcesOpen && (
                    <div className="mt-2 space-y-2">
                      {latestDraft.sources.map((s, idx) => (
                        <div key={idx} className="p-2.5 rounded-xl bg-white border border-emerald-100 text-[11px]">
                          <div className="flex items-center justify-between font-bold text-slate-800 mb-1">
                            <span className="text-emerald-700">{s.document_title}</span>
                            <span className="text-slate-400 font-mono">Match: {Math.round(s.similarity * 100)}%</span>
                          </div>
                          <p className="text-slate-600 line-clamp-2">{s.snippet || (s as any).content}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* REPLY COMPOSER CARD */}
          <div className="bg-white rounded-[28px] border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.03)] p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setComposerMode('reply')}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                    composerMode === 'reply'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Reply to Customer
                </button>
                <button
                  type="button"
                  onClick={() => setComposerMode('note')}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                    composerMode === 'note'
                      ? 'bg-amber-500 text-white'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Internal Note
                </button>
              </div>

              <span className="text-[11px] text-slate-400 font-medium">
                {composerMode === 'reply' ? 'Sends simulated customer email' : 'Private to team'}
              </span>
            </div>

            <textarea
              rows={5}
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
              placeholder={
                composerMode === 'reply'
                  ? 'Type your message to the customer or click "Use Draft" above...'
                  : 'Add an internal note visible only to your support team...'
              }
              className={`w-full p-4 rounded-2xl text-xs sm:text-sm border focus:outline-none transition-all resize-none ${
                composerMode === 'reply'
                  ? 'bg-slate-50/50 border-slate-200 focus:ring-2 focus:ring-emerald-500 focus:bg-white text-slate-800'
                  : 'bg-amber-50/40 border-amber-200 focus:ring-2 focus:ring-amber-500 focus:bg-white text-slate-800'
              }`}
            />

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-slate-400 font-mono">
                {replyBody.length} characters
              </span>

              <button
                type="button"
                disabled={!replyBody.trim() || sendMessageMutation.isPending}
                onClick={handleSend}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold text-white transition-all shadow-md disabled:opacity-40 disabled:pointer-events-none ${
                  composerMode === 'reply'
                    ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                    : 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20'
                }`}
              >
                <span>{sendMessageMutation.isPending ? 'Sending...' : composerMode === 'reply' ? 'Send Reply' : 'Add Note'}</span>
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

        </div>

        {/* RIGHT COLUMN: AI Analysis & Meta Sidebar (≈ 35%) */}
        <div className="lg:col-span-4 space-y-5">
          
          {/* 1. HIGH-TECH AI ANALYSIS CARD (FundView Dark Contrast Style) */}
          <div className="bg-[#0c110f] text-white rounded-[28px] p-5 sm:p-6 shadow-xl shadow-emerald-950/20 space-y-4 border border-emerald-900/30">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-[#10b981] flex items-center justify-center text-slate-950">
                  <Sparkles className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-bold tracking-tight text-white">AI Triage Analysis</span>
              </div>
              <button
                onClick={() => reanalyzeMutation.mutate()}
                disabled={reanalyzeMutation.isPending}
                className="text-[11px] font-semibold text-[#10b981] hover:text-[#d4f867] transition-colors"
              >
                {reanalyzeMutation.isPending ? 'Re-analyzing...' : 'Re-run'}
              </button>
            </div>

            {/* Needs Human Review Banner */}
            {ticket.requires_human_review && (
              <div className="p-3 rounded-2xl bg-red-950/80 border border-red-500/40 text-red-200 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-red-400">
                  <ShieldAlert className="w-4 h-4 text-red-400" />
                  <span>Flagged for Human Review</span>
                </div>
                <p className="text-[11px] leading-relaxed text-red-200">
                  {ticket.review_reason || 'Low confidence or critical topic detected.'}
                </p>
              </div>
            )}

            {/* AI Summary */}
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Summary
              </span>
              <p className="text-xs text-slate-200 leading-relaxed font-medium">
                {ticket.summary || 'Summary generating...'}
              </p>
            </div>

            {/* Confidence Progress Bar */}
            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-slate-400 font-semibold">Triage Confidence</span>
                <span className="font-bold text-[#10b981]">
                  {ticket.ai_confidence !== null && ticket.ai_confidence !== undefined && ticket.processing_status === 'done'
                    ? `${Math.round(ticket.ai_confidence * 100)}%`
                    : '—'}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-[#d4f867] rounded-full transition-all duration-500"
                  style={{
                    width: ticket.ai_confidence !== null && ticket.ai_confidence !== undefined && ticket.processing_status === 'done'
                      ? `${Math.round(ticket.ai_confidence * 100)}%`
                      : '0%'
                  }}
                />
              </div>
            </div>

            {/* Editable Fields (Category, Priority, Sentiment) */}
            <div className="space-y-3 pt-2 border-t border-white/10">
              
              {/* Category selector */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400 font-medium">Category</span>
                <select
                  value={ticket.category || 'general_inquiry'}
                  onChange={(e) => updateTicketMutation.mutate({ category: e.target.value as Category })}
                  className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white/10 text-white border border-white/20 focus:outline-none focus:ring-1 focus:ring-[#10b981]"
                >
                  <option value="billing" className="text-slate-900">Billing</option>
                  <option value="technical_issue" className="text-slate-900">Technical Issue</option>
                  <option value="account_access" className="text-slate-900">Account Access</option>
                  <option value="feature_request" className="text-slate-900">Feature Request</option>
                  <option value="refund_cancellation" className="text-slate-900">Refund / Cancellation</option>
                  <option value="general_inquiry" className="text-slate-900">General Inquiry</option>
                </select>
              </div>

              {/* Priority selector */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400 font-medium">Priority</span>
                <select
                  value={ticket.priority || 'medium'}
                  onChange={(e) => updateTicketMutation.mutate({ priority: e.target.value as Priority })}
                  className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white/10 text-white border border-white/20 focus:outline-none focus:ring-1 focus:ring-[#10b981]"
                >
                  <option value="urgent" className="text-slate-900">Urgent</option>
                  <option value="high" className="text-slate-900">High</option>
                  <option value="medium" className="text-slate-900">Medium</option>
                  <option value="low" className="text-slate-900">Low</option>
                </select>
              </div>

              {/* Sentiment selector */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400 font-medium">Sentiment</span>
                <select
                  value={ticket.sentiment || 'neutral'}
                  onChange={(e) => updateTicketMutation.mutate({ sentiment: e.target.value as Sentiment })}
                  className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white/10 text-white border border-white/20 focus:outline-none focus:ring-1 focus:ring-[#10b981]"
                >
                  <option value="positive" className="text-slate-900">Positive</option>
                  <option value="neutral" className="text-slate-900">Neutral</option>
                  <option value="negative" className="text-slate-900">Negative</option>
                  <option value="very_negative" className="text-slate-900">Very Negative</option>
                </select>
              </div>
            </div>

            {/* Extracted Entities */}
            {ticket.entities && (
              <div className="pt-2 border-t border-white/10">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Detected Entities
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-medium text-slate-300">
                    Language: {ticket.language?.toUpperCase() || 'EN'}
                  </span>
                  {ticket.entities.order_or_invoice_ids?.map((idStr: string, i: number) => (
                    <span key={i} className="px-2 py-0.5 rounded-full bg-[#10b981]/20 text-[10px] font-mono font-bold text-[#10b981]">
                      {idStr}
                    </span>
                  ))}
                  {ticket.entities.product_areas?.map((area: string, i: number) => (
                    <span key={i} className="px-2 py-0.5 rounded-full bg-cyan-900/40 text-[10px] font-medium text-cyan-300">
                      {area}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2. ASSIGNMENT & SLA CARD */}
          <div className="bg-white rounded-[28px] border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.03)] p-5 space-y-4">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Routing & Assignment
            </h2>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Queue</span>
                <span className="font-semibold text-slate-800">{ticket.queue_name || 'General Support'}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Assigned Agent</span>
                <select
                  value={ticket.assignee?.id || ''}
                  onChange={(e) => updateTicketMutation.mutate({ assignee_id: e.target.value || null })}
                  className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-50 border border-slate-200 text-slate-800"
                >
                  <option value="">Unassigned</option>
                  {agents.map((ag) => (
                    <option key={ag.id} value={ag.id}>
                      {ag.name} ({ag.open_ticket_count || 0} open)
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-slate-500 font-medium">SLA Status</span>
                <SLABadge 
                  sla_state={ticket.sla_state} 
                  due_at={ticket.sla_first_response_due_at}
                  responded_at={ticket.first_responded_at}
                />
              </div>
            </div>
          </div>

          {/* 3. CUSTOMER DETAILS CARD */}
          <div className="bg-white rounded-[28px] border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.03)] p-5 space-y-3">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Customer Details
            </h2>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Name</span>
                <span className="font-semibold text-slate-800">{ticket.customer_name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Email</span>
                <span className="font-mono text-[11px] text-slate-600 truncate max-w-[150px]">{ticket.customer_email}</span>
              </div>
              {ticket.customer_order_ref && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Order Ref</span>
                  <span className="font-mono font-bold text-emerald-700">{ticket.customer_order_ref}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Submitted</span>
                <span className="text-slate-600">{format(new Date(ticket.created_at), 'MMM d, yyyy h:mm a')}</span>
              </div>
            </div>
          </div>

          {/* 4. ACTIVITY TIMELINE */}
          <div className="bg-white rounded-[28px] border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.03)] p-5 space-y-3">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-slate-400" />
              Activity Timeline
            </h2>

            <div className="space-y-3 text-xs max-h-64 overflow-y-auto pr-1 scrollbar-thin">
              {ticket.events.map((ev) => (
                <div key={ev.id} className="flex items-start gap-2.5">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 mt-1.5 flex-shrink-0" />
                  <div className="flex-1">
                    <p className="font-medium text-slate-800 text-[11px]">
                      <span className="font-bold capitalize">{ev.actor}</span>: {ev.type.replace(/_/g, ' ')}
                    </p>
                    <span className="text-[10px] text-slate-400">
                      {formatDistanceToNow(new Date(ev.created_at), { addSuffix: true })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

      </div>

      {/* MODAL: SIMULATE CUSTOMER REPLY (DEMO TOOL) */}
      {showSimulateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-[28px] p-6 max-w-lg w-full shadow-2xl border border-emerald-950/10 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">Simulate Customer Reply</h3>
              </div>
              <button onClick={() => setShowSimulateModal(false)} className="text-slate-400 hover:text-slate-600">
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Enter a simulated response from {ticket.customer_name}. The AI will append the message, re-open the ticket, and generate an updated AI-suggested draft reply.
            </p>

            <textarea
              rows={4}
              value={simulateBody}
              onChange={(e) => setSimulateBody(e.target.value)}
              placeholder="e.g. Thanks for the quick response! Can you also clarify if the refund takes 3 or 5 days?"
              className="w-full p-3 rounded-2xl text-xs border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSimulateModal(false)}
                className="px-4 py-2 rounded-full text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!simulateBody.trim() || simulateReplyMutation.isPending}
                onClick={() => simulateReplyMutation.mutate(simulateBody.trim())}
                className="px-5 py-2 rounded-full text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {simulateReplyMutation.isPending ? 'Simulating...' : 'Send Customer Reply'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

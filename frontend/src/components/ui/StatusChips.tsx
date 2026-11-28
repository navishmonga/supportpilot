import React from 'react';
import { 
  Category, Priority, Sentiment, TicketStatus, SLAState 
} from '../../types';
import { 
  Smile, Meh, Frown, AlertOctagon, CheckCircle2, Clock, AlertTriangle 
} from 'lucide-react';

export const CategoryChip: React.FC<{ category?: Category | null }> = ({ category }) => {
  if (!category) return <span className="text-xs text-slate-400 font-medium">Uncategorized</span>;

  const styles: Record<Category, { bg: string; text: string; label: string }> = {
    billing: { bg: 'bg-emerald-50 text-emerald-800 border-emerald-200/60', text: 'text-emerald-800', label: 'Billing' },
    technical_issue: { bg: 'bg-cyan-50 text-cyan-800 border-cyan-200/60', text: 'text-cyan-800', label: 'Technical Issue' },
    account_access: { bg: 'bg-violet-50 text-violet-800 border-violet-200/60', text: 'text-violet-800', label: 'Account Access' },
    feature_request: { bg: 'bg-amber-50 text-amber-800 border-amber-200/60', text: 'text-amber-800', label: 'Feature Request' },
    refund_cancellation: { bg: 'bg-rose-50 text-rose-800 border-rose-200/60', text: 'text-rose-800', label: 'Refund / Cancel' },
    general_inquiry: { bg: 'bg-slate-100 text-slate-800 border-slate-200/60', text: 'text-slate-800', label: 'General' },
  };

  const style = styles[category] || styles.general_inquiry;

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${style.bg}`}>
      {style.label}
    </span>
  );
};

export const PriorityChip: React.FC<{ priority?: Priority | null }> = ({ priority }) => {
  if (!priority) return <span className="text-xs text-slate-400 font-medium">—</span>;

  const styles: Record<Priority, { bg: string; dot: string; label: string }> = {
    urgent: { bg: 'bg-red-50 text-red-700 border-red-200', dot: 'bg-red-500', label: 'Urgent' },
    high: { bg: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500', label: 'High' },
    medium: { bg: 'bg-blue-50 text-blue-700 border-blue-200', dot: 'bg-blue-500', label: 'Medium' },
    low: { bg: 'bg-slate-100 text-slate-600 border-slate-200', dot: 'bg-slate-400', label: 'Low' },
  };

  const style = styles[priority] || styles.medium;

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${style.bg}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
};

export const SentimentChip: React.FC<{ sentiment?: Sentiment | null; score?: number | null }> = ({ sentiment, score }) => {
  if (!sentiment) return <span className="text-xs text-slate-400">—</span>;

  switch (sentiment) {
    case 'positive':
      return (
        <span className="inline-flex items-center gap-1 text-emerald-600 font-medium text-xs" title={`Score: ${score ?? ''}`}>
          <Smile className="w-4 h-4" /> Positive
        </span>
      );
    case 'neutral':
      return (
        <span className="inline-flex items-center gap-1 text-slate-500 font-medium text-xs" title={`Score: ${score ?? ''}`}>
          <Meh className="w-4 h-4" /> Neutral
        </span>
      );
    case 'negative':
      return (
        <span className="inline-flex items-center gap-1 text-amber-600 font-medium text-xs" title={`Score: ${score ?? ''}`}>
          <Frown className="w-4 h-4" /> Negative
        </span>
      );
    case 'very_negative':
      return (
        <span className="inline-flex items-center gap-1 text-red-600 font-medium text-xs font-semibold" title={`Score: ${score ?? ''}`}>
          <AlertOctagon className="w-4 h-4 text-red-500" /> Furious
        </span>
      );
    default:
      return <span className="text-xs text-slate-400">—</span>;
  }
};

export const StatusChip: React.FC<{ status: TicketStatus }> = ({ status }) => {
  const styles: Record<TicketStatus, { bg: string; text: string; label: string }> = {
    new: { bg: 'bg-emerald-50 border-emerald-300 text-emerald-800', text: 'text-emerald-800', label: 'New' },
    open: { bg: 'bg-blue-50 border-blue-200 text-blue-700', text: 'text-blue-700', label: 'Open' },
    pending_customer: { bg: 'bg-amber-50 border-amber-200 text-amber-700', text: 'text-amber-700', label: 'Pending Customer' },
    resolved: { bg: 'bg-slate-100 border-slate-200 text-slate-700', text: 'text-slate-700', label: 'Resolved' },
    closed: { bg: 'bg-slate-200 border-slate-300 text-slate-600', text: 'text-slate-600', label: 'Closed' },
  };

  const style = styles[status] || styles.new;

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${style.bg}`}>
      {style.label}
    </span>
  );
};

export const SLABadge: React.FC<{
  sla_state: SLAState;
  due_at?: string | null;
  responded_at?: string | null;
}> = ({ sla_state, due_at, responded_at }) => {
  if (sla_state === 'none' || !due_at) {
    return <span className="text-xs text-slate-400 font-medium">—</span>;
  }

  const getCountdownText = () => {
    if (responded_at) return 'Met';
    const dueTime = new Date(due_at).getTime();
    const now = Date.now();
    const diffMs = dueTime - now;

    if (diffMs < 0) {
      const minsAgo = Math.floor(Math.abs(diffMs) / 60000);
      if (minsAgo < 60) return `Breached ${minsAgo}m ago`;
      const hours = Math.floor(minsAgo / 60);
      return `Breached ${hours}h ago`;
    }

    const minsLeft = Math.floor(diffMs / 60000);
    if (minsLeft < 60) return `${minsLeft}m left`;
    const hours = Math.floor(minsLeft / 60);
    const remMins = minsLeft % 60;
    return `${hours}h ${remMins}m left`;
  };

  const text = getCountdownText();

  switch (sla_state) {
    case 'met':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3 h-3" /> Met
        </span>
      );
    case 'at_risk':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-300 animate-pulse">
          <AlertTriangle className="w-3 h-3" /> {text}
        </span>
      );
    case 'breached':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
          <AlertOctagon className="w-3 h-3 text-red-500" /> {text}
        </span>
      );
    case 'on_track':
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
          <Clock className="w-3 h-3 text-slate-400" /> {text}
        </span>
      );
  }
};

export const MetricPill: React.FC<{
  label: string;
  value: string | number;
  active?: boolean;
  onClick?: () => void;
  color?: 'emerald' | 'cyan' | 'lime' | 'slate';
}> = ({ label, value, active, onClick, color = 'emerald' }) => {
  return (
    <button
      onClick={onClick}
      type="button"
      className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all ${
        active 
          ? 'bg-slate-900 text-white shadow-sm ring-1 ring-slate-900' 
          : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-sm'
      }`}
    >
      <span className="text-slate-500 font-normal">{label}</span>
      <span className={`font-semibold ${active ? 'text-white' : 'text-slate-900'}`}>{value}</span>
    </button>
  );
};

export const PercentageIndicator: React.FC<{
  percentage: number;
  label?: string;
  color?: 'emerald' | 'black' | 'lime';
}> = ({ percentage, label, color = 'emerald' }) => {
  const barColor = 
    color === 'black' ? 'bg-slate-900' : 
    color === 'lime' ? 'bg-[#cbf443]' : 'bg-emerald-500';

  return (
    <div className="flex flex-col">
      {label && <span className="text-xs text-slate-400 font-medium mb-1">{label}</span>}
      <div className="flex items-center">
        <span className={`w-1.5 h-5 rounded-full ${barColor} mr-2`} />
        <span className="text-xl font-bold tracking-tight text-slate-900">{percentage}%</span>
      </div>
    </div>
  );
};

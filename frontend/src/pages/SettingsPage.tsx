import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { AppSettings } from '../types';
import { 
  Settings as SettingsIcon, ShieldAlert, CheckCircle2, 
  Save, Sparkles, Clock, MessageSquare, Building2 
} from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [formData, setFormData] = useState<Partial<AppSettings>>({});
  const [successToast, setSuccessToast] = useState(false);

  const { data: settings, isLoading } = useQuery({
    queryKey: ['app-settings'],
    queryFn: () => api.getSettings(),
  });

  useEffect(() => {
    if (settings) {
      setFormData(settings);
    }
  }, [settings]);

  const updateMutation = useMutation({
    mutationFn: (payload: Partial<AppSettings>) => api.updateSettings(payload),
    onSuccess: (updated) => {
      setFormData(updated);
      queryClient.invalidateQueries({ queryKey: ['app-settings'] });
      setSuccessToast(true);
      setTimeout(() => setSuccessToast(false), 3000);
    },
  });

  if (user?.role !== 'admin') {
    return (
      <div className="py-24 text-center text-slate-600 max-w-md mx-auto space-y-3">
        <ShieldAlert className="w-12 h-12 mx-auto text-amber-500" />
        <h2 className="text-lg font-bold text-slate-800">Administrator Access Required</h2>
        <p className="text-xs text-slate-500">
          Only users with the Administrator role can modify company brand settings, reply tones, and SLA targets.
        </p>
      </div>
    );
  }

  if (isLoading) {
    return <div className="py-20 text-center text-xs text-slate-400">Loading settings...</div>;
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate(formData);
  };

  const minutesToHoursText = (mins?: number) => {
    if (!mins) return '—';
    if (mins < 60) return `${mins}m`;
    const h = mins / 60;
    return Number.isInteger(h) ? `${h}h` : `${h.toFixed(1)}h`;
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      
      {/* Toast */}
      {successToast && (
        <div className="fixed top-6 right-8 z-50 px-4 py-3 rounded-2xl bg-emerald-900 text-white text-xs font-semibold shadow-2xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#d4f867]" />
          <span>Settings saved successfully!</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            System & Brand Settings
          </h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Configure triage rules, response tone, SLA countdown windows, and ROI benchmarks
          </p>
        </div>

        {/* Budget Counter Pill (FundView Badge) */}
        <div className="px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-semibold shadow-sm flex items-center gap-2 self-start sm:self-auto">
          <Sparkles className="w-3.5 h-3.5 text-[#d4f867]" />
          <span>Daily AI requests: <strong className="text-emerald-400">{settings?.llm_calls_today || 0}</strong> / {settings?.max_llm_calls_per_day || 300} used</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        
        {/* 1. Brand & Identity Card */}
        <div className="bg-white rounded-[28px] p-6 border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.03)] space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Building2 className="w-4 h-4 text-emerald-600" />
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Company & Brand Profile
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Company Name</label>
              <input
                type="text"
                value={formData.company_name || ''}
                onChange={(e) => setFormData({ ...formData, company_name: e.target.value })}
                className="w-full px-4 py-2 rounded-full text-xs bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Support Brand Name</label>
              <input
                type="text"
                value={formData.support_brand || ''}
                onChange={(e) => setFormData({ ...formData, support_brand: e.target.value })}
                className="w-full px-4 py-2 rounded-full text-xs bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800"
              />
            </div>
          </div>
        </div>

        {/* 2. AI Reply Tone & Signature Card */}
        <div className="bg-white rounded-[28px] p-6 border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.03)] space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <MessageSquare className="w-4 h-4 text-emerald-600" />
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              AI Reply Style & Tone
            </h2>
          </div>

          <div className="space-y-3">
            <span className="block text-xs font-semibold text-slate-700">Writing Tone</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: 'friendly', name: 'Friendly', desc: 'Warm, approachable, empathetic plain language.' },
                { id: 'formal', name: 'Formal', desc: 'Professional, courteous, complete formal sentences.' },
                { id: 'concise', name: 'Concise', desc: 'Direct, efficient, minimal pleasantries.' },
              ].map((tone) => (
                <label
                  key={tone.id}
                  className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                    formData.reply_tone === tone.id
                      ? 'bg-emerald-50/70 border-emerald-500 text-emerald-950 shadow-sm'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="reply_tone"
                    value={tone.id}
                    checked={formData.reply_tone === tone.id}
                    onChange={(e) => setFormData({ ...formData, reply_tone: e.target.value })}
                    className="sr-only"
                  />
                  <p className="text-xs font-bold capitalize mb-1">{tone.name}</p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">{tone.desc}</p>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reply Email Signature</label>
            <textarea
              rows={3}
              value={formData.signature || ''}
              onChange={(e) => setFormData({ ...formData, signature: e.target.value })}
              className="w-full p-3 rounded-2xl text-xs bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800 font-mono"
            />
          </div>
        </div>

        {/* 3. SLA Targets & ROI Parameters Card */}
        <div className="bg-white rounded-[28px] p-6 border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.03)] space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Clock className="w-4 h-4 text-emerald-600" />
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              SLA Response Windows & ROI Calculation
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Urgent SLA <span className="text-[10px] text-emerald-600 font-normal">(= {minutesToHoursText(formData.sla_urgent_minutes)})</span>
              </label>
              <input
                type="number"
                min={1}
                value={formData.sla_urgent_minutes || 60}
                onChange={(e) => setFormData({ ...formData, sla_urgent_minutes: parseInt(e.target.value, 10) || 60 })}
                className="w-full px-3 py-2 rounded-full text-xs bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                High SLA <span className="text-[10px] text-emerald-600 font-normal">(= {minutesToHoursText(formData.sla_high_minutes)})</span>
              </label>
              <input
                type="number"
                min={1}
                value={formData.sla_high_minutes || 240}
                onChange={(e) => setFormData({ ...formData, sla_high_minutes: parseInt(e.target.value, 10) || 240 })}
                className="w-full px-3 py-2 rounded-full text-xs bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Medium SLA <span className="text-[10px] text-emerald-600 font-normal">(= {minutesToHoursText(formData.sla_medium_minutes)})</span>
              </label>
              <input
                type="number"
                min={1}
                value={formData.sla_medium_minutes || 480}
                onChange={(e) => setFormData({ ...formData, sla_medium_minutes: parseInt(e.target.value, 10) || 480 })}
                className="w-full px-3 py-2 rounded-full text-xs bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Low SLA <span className="text-[10px] text-emerald-600 font-normal">(= {minutesToHoursText(formData.sla_low_minutes)})</span>
              </label>
              <input
                type="number"
                min={1}
                value={formData.sla_low_minutes || 1440}
                onChange={(e) => setFormData({ ...formData, sla_low_minutes: parseInt(e.target.value, 10) || 1440 })}
                className="w-full px-3 py-2 rounded-full text-xs bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono text-slate-800"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Manual Minutes per Ticket (ROI metric assumption)
            </label>
            <input
              type="number"
              min={1}
              value={formData.manual_minutes_per_ticket || 6}
              onChange={(e) => setFormData({ ...formData, manual_minutes_per_ticket: parseInt(e.target.value, 10) || 6 })}
              className="w-48 px-3 py-2 rounded-full text-xs bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono text-slate-800"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Used on the Monitoring dashboard to calculate estimated agent hours saved by AI drafts.
            </p>
          </div>
        </div>

        {/* Submit Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={updateMutation.isPending}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-all shadow-md shadow-slate-900/10 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5 text-[#d4f867]" />
            <span>{updateMutation.isPending ? 'Saving Settings...' : 'Save Changes'}</span>
          </button>
        </div>

      </form>

    </div>
  );
};

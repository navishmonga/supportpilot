import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { CheckCircle2, Send, ArrowRight, AlertCircle, HelpCircle } from 'lucide-react';

export const SubmitTicketPage: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [orderRef, setOrderRef] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successRef, setSuccessRef] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (message.length < 10) {
      setError('Please provide a message with at least 10 characters.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.submitPublicTicket({
        customer_name: name.trim(),
        customer_email: email.trim(),
        subject: subject.trim(),
        message: message.trim(),
        order_ref: orderRef.trim() || undefined,
      });
      setSuccessRef(res.reference);
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to submit request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setName('');
    setEmail('');
    setSubject('');
    setMessage('');
    setOrderRef('');
    setSuccessRef(null);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#dcefe9] py-10 px-4 sm:px-6 flex flex-col justify-between">
      <div className="max-w-xl mx-auto w-full">
        
        {/* Brand Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#0c110f] shadow-lg shadow-emerald-950/20 mb-3">
            <div className="w-6 h-6 rounded-full border-2 border-[#10b981] border-t-transparent animate-[spin_6s_linear_infinite]" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Brightly Support</h1>
          <p className="text-xs text-slate-600 mt-1 font-medium">How can our team help you today?</p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-[32px] p-6 sm:p-8 shadow-[0_20px_60px_-15px_rgba(15,23,42,0.08)] border border-emerald-900/5">
          
          {successRef ? (
            <div className="py-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">Request Received!</h2>
              <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                Thank you for reaching out. We have logged your ticket and our support team will follow up shortly.
              </p>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 inline-block font-mono text-sm font-bold text-emerald-800">
                Ticket Reference: {successRef}
              </div>
              <div>
                <button
                  type="button"
                  onClick={resetForm}
                  className="mt-4 px-6 py-2.5 rounded-full bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-all"
                >
                  Submit another request
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Your Name</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Alex Morgan"
                    className="w-full px-4 py-2 rounded-full text-xs bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@company.com"
                    className="w-full px-4 py-2 rounded-full text-xs bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Summary of your issue or question"
                  className="w-full px-4 py-2 rounded-full text-xs bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Message</label>
                  <span className="text-[10px] text-slate-400 font-mono">{message.length}/5000</span>
                </div>
                <textarea
                  rows={5}
                  required
                  minLength={10}
                  maxLength={5000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Please describe how we can assist you with your project or account..."
                  className="w-full p-3.5 rounded-2xl text-xs bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Order / Invoice ID <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={orderRef}
                  onChange={(e) => setOrderRef(e.target.value)}
                  placeholder="e.g. INV-20431"
                  className="w-full px-4 py-2 rounded-full text-xs bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full mt-2 py-3 px-6 rounded-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-all shadow-md shadow-slate-900/10 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <span>{isSubmitting ? 'Submitting...' : 'Submit Request'}</span>
                <Send className="w-3.5 h-3.5 text-[#d4f867]" />
              </button>
            </form>
          )}

        </div>

      </div>

      {/* Footer */}
      <footer className="text-center pt-8 text-xs text-slate-500 font-medium">
        <Link to="/login" className="hover:text-emerald-800 underline decoration-slate-300">
          Agent Login Portal →
        </Link>
      </footer>
    </div>
  );
};

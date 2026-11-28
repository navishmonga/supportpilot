import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, ShieldAlert, FileText } from 'lucide-react';

interface TicketHoverCardProps {
  subject: string;
  summary?: string | null;
  reference: string;
  requiresHumanReview?: boolean;
  children: React.ReactNode;
  delayMs?: number;
}

export const TicketHoverCard: React.FC<TicketHoverCardProps> = ({
  subject,
  summary,
  reference,
  requiresHumanReview,
  children,
  delayMs = 300,
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placeAbove: boolean } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggerRef = useRef<HTMLDivElement | null>(null);

  const handleMouseEnter = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (triggerRef.current) {
        const rect = triggerRef.current.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        const placeAbove = spaceBelow < 180; // If less than 180px below, place above

        // Clamp left position to stay inside viewport (max-w is 420px)
        const left = Math.max(16, Math.min(rect.left, window.innerWidth - 440));
        const top = placeAbove ? rect.top - 8 : rect.bottom + 8;

        setCoords({ top, left, placeAbove });
        setIsVisible(true);
      }
    }, delayMs);
  };

  const handleMouseLeave = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setIsVisible(false);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <div
      ref={triggerRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="w-full"
    >
      {children}

      {isVisible && coords && typeof document !== 'undefined' && createPortal(
        <div
          style={{
            position: 'fixed',
            left: `${coords.left}px`,
            top: `${coords.top}px`,
            transform: coords.placeAbove ? 'translateY(-100%)' : 'none',
          }}
          className="z-[9999] pointer-events-none w-[380px] sm:w-[420px] max-w-[calc(100vw-32px)] bg-[#0c110f]/95 backdrop-blur-md text-white border border-emerald-500/20 rounded-2xl p-4 shadow-[0_20px_50px_rgba(0,0,0,0.5)] transition-opacity duration-200 ease-out space-y-2.5"
        >
          {/* Header pill & reference */}
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div className="flex items-center gap-1.5 text-[#10b981] text-[11px] font-bold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-[#d4f867]" />
              <span>Ticket Summary</span>
            </div>
            <span className="font-mono text-[10px] text-slate-400 bg-white/5 px-2 py-0.5 rounded-full border border-white/10">
              {reference}
            </span>
          </div>

          {/* Full Subject */}
          <div>
            <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400 mb-0.5">Subject</p>
            <div className="flex items-start gap-1.5 text-xs font-semibold text-white leading-snug">
              {requiresHumanReview && (
                <ShieldAlert className="w-3.5 h-3.5 text-red-400 flex-shrink-0 mt-0.5" />
              )}
              <p>{subject}</p>
            </div>
          </div>

          {/* Full AI Summary */}
          {summary && (
            <div className="bg-white/5 rounded-xl p-2.5 border border-white/5">
              <p className="text-[10px] uppercase font-bold tracking-wider text-emerald-400 mb-1 flex items-center gap-1">
                <FileText className="w-3 h-3" />
                AI Executive Overview
              </p>
              <p className="text-[11px] text-slate-200 leading-relaxed">
                {summary}
              </p>
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  );
};

import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { 
  Inbox, BarChart3, BookOpen, Settings as SettingsIcon,
  LogOut, ExternalLink, ShieldAlert, Sparkles, User as UserIcon
} from 'lucide-react';

export const AppLayout: React.FC = () => {
  const { user, logout, toggleAvailability } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#dcefe9] py-3 sm:py-6 px-3 sm:px-6 lg:px-8">
      {/* Outer Floating Canvas Container */}
      <div className="max-w-[1560px] mx-auto bg-white/95 backdrop-blur-xl rounded-[28px] sm:rounded-[36px] shadow-[0_20px_70px_-15px_rgba(16,40,32,0.08)] border border-emerald-950/5 min-h-[calc(100vh-3rem)] flex flex-col p-4 sm:p-6 lg:p-8">
        
        {/* Top Header Bar */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          
          {/* Logo & Brand */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#0c110f] flex items-center justify-center shadow-md shadow-emerald-950/20">
              <div className="w-5 h-5 rounded-full border-2 border-[#10b981] border-t-transparent animate-[spin_6s_linear_infinite]" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-1.5">
                SupportPilot
                <span className="text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  AI
                </span>
              </span>
              <p className="text-xs text-slate-500 font-medium">Customer Support Copilot</p>
            </div>
          </div>

          {/* Center Pill Segmented Navigation */}
          <nav className="flex items-center bg-[#f1f6f4] p-1.5 rounded-full self-start md:self-auto border border-emerald-900/5 shadow-inner">
            <NavLink
              to="/tickets"
              className={({ isActive }) =>
                `flex items-center gap-2 px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-[0_2px_8px_rgba(0,0,0,0.06)]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                }`
              }
            >
              <Inbox className="w-4 h-4 text-emerald-600" />
              <span>Inbox</span>
            </NavLink>

            <NavLink
              to="/analytics"
              className={({ isActive }) =>
                `flex items-center gap-2 px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-[0_2px_8px_rgba(0,0,0,0.06)]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                }`
              }
            >
              <BarChart3 className="w-4 h-4 text-emerald-600" />
              <span>Monitoring</span>
            </NavLink>

            <NavLink
              to="/knowledge-base"
              className={({ isActive }) =>
                `flex items-center gap-2 px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-[0_2px_8px_rgba(0,0,0,0.06)]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                }`
              }
            >
              <BookOpen className="w-4 h-4 text-emerald-600" />
              <span>Knowledge Base</span>
            </NavLink>

            {user?.role === 'admin' && (
              <NavLink
                to="/settings"
                className={({ isActive }) =>
                  `flex items-center gap-2 px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-[0_2px_8px_rgba(0,0,0,0.06)]'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                  }`
                }
              >
                <SettingsIcon className="w-4 h-4 text-emerald-600" />
                <span>Settings</span>
              </NavLink>
            )}
          </nav>

          {/* Right Action Tools & Profile */}
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            {/* Live Customer Portal demo button */}
            <a
              href="/submit"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 transition-colors shadow-sm"
              title="Open public ticket intake form in new tab"
            >
              <span>Submit Form</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            {/* Agent Availability Toggle */}
            <button
              onClick={toggleAvailability}
              type="button"
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all border shadow-sm ${
                user?.is_available
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${user?.is_available ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
              <span>{user?.is_available ? 'Available' : 'Away'}</span>
            </button>

            {/* User Profile Chip */}
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <div 
                className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shadow-sm"
                style={{ backgroundColor: user?.avatar_color || '#10B981' }}
              >
                {user?.name ? user.name.split(' ').map(n => n[0]).join('') : 'U'}
              </div>
              <div className="hidden sm:block text-left text-xs">
                <p className="font-bold text-slate-800 leading-tight">{user?.name}</p>
                <p className="text-slate-400 capitalize">{user?.role}</p>
              </div>

              <button
                onClick={logout}
                className="p-1.5 text-slate-400 hover:text-red-600 rounded-full hover:bg-slate-100 transition-colors"
                title="Log out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>

          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 pt-6">
          <Outlet />
        </main>

      </div>
    </div>
  );
};

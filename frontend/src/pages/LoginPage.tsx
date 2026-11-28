import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { Sparkles, Shield, UserCheck, ArrowRight, AlertCircle, Lock } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [googleClientId, setGoogleClientId] = useState<string>('');
  const [gisRendered, setGisRendered] = useState(false);
  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  // Load Google Identity Services and setup Google Sign-In
  useEffect(() => {
    let isMounted = true;

    const setupGoogle = (clientId: string) => {
      if (!clientId || !isMounted) return;
      setGoogleClientId(clientId);

      const renderBtn = () => {
        if ((window as any).google?.accounts?.id) {
          (window as any).google.accounts.id.initialize({
            client_id: clientId,
            callback: async (response: any) => {
              if (response.credential) {
                setIsSubmitting(true);
                setError(null);
                try {
                  await loginWithGoogle(response.credential);
                  navigate('/tickets');
                } catch (err: any) {
                  setError(err.response?.data?.detail || 'Google sign-in failed.');
                } finally {
                  setIsSubmitting(false);
                }
              }
            },
          });

          const container = document.getElementById('google-signin-container');
          if (container) {
            container.innerHTML = '';
            (window as any).google.accounts.id.renderButton(container, {
              theme: 'outline',
              size: 'large',
              type: 'standard',
              shape: 'pill',
              text: 'signin_with',
              logo_alignment: 'left',
              width: 320,
            });
            setGisRendered(true);
          }
        }
      };

      if ((window as any).google?.accounts?.id) {
        renderBtn();
      } else {
        const existingScript = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
        if (!existingScript) {
          const script = document.createElement('script');
          script.src = 'https://accounts.google.com/gsi/client';
          script.async = true;
          script.defer = true;
          script.onload = renderBtn;
          document.body.appendChild(script);
        } else {
          existingScript.addEventListener('load', renderBtn);
        }
      }
    };

    api.getGoogleConfig()
      .then((cfg) => {
        const cid = cfg.client_id || import.meta.env.VITE_GOOGLE_CLIENT_ID;
        if (cid) setupGoogle(cid);
      })
      .catch(() => {
        const fallbackCid = import.meta.env.VITE_GOOGLE_CLIENT_ID;
        if (fallbackCid) setupGoogle(fallbackCid);
      });

    return () => {
      isMounted = false;
    };
  }, [loginWithGoogle, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await login(email, password);
      navigate('/tickets');
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Invalid email or password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickLogin = async (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('Demo@1234');
    setError(null);
    setIsSubmitting(true);
    try {
      await login(demoEmail, 'Demo@1234');
      navigate('/tickets');
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Demo login failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualGoogleClick = () => {
    if ((window as any).google?.accounts?.id) {
      (window as any).google.accounts.id.prompt();
    } else {
      setError('Google Sign-In is still initializing. Please wait a moment or sign in with demo accounts.');
    }
  };

  return (
    <div className="min-h-screen bg-[#dcefe9] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        
        {/* Card Header Brand */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-[#0c110f] shadow-xl shadow-emerald-950/20 mb-3">
            <div className="w-7 h-7 rounded-full border-2 border-[#10b981] border-t-transparent animate-[spin_6s_linear_infinite]" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">SupportPilot</h1>
          <p className="text-sm text-slate-600 mt-1 font-medium">AI Copilot for High-Velocity Support Teams</p>
        </div>

        {/* Login Card */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[32px] p-6 sm:p-8 shadow-[0_20px_60px_-15px_rgba(15,23,42,0.1)] border border-emerald-900/5">
          <h2 className="text-lg font-bold text-slate-900 mb-1">Welcome back</h2>
          <p className="text-xs text-slate-500 mb-6 font-medium">Sign in to your triage workspace</p>

          {error && (
            <div className="mb-5 p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Google OAuth Section */}
          <div className="space-y-3 mb-5">
            <div id="google-signin-container" className="flex justify-center min-h-[44px]">
              {/* GIS button will render here */}
            </div>

            {/* Fallback branded button if GIS container is still initializing or blocked */}
            {!gisRendered && (
              <button
                type="button"
                onClick={handleManualGoogleClick}
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 rounded-full bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs border border-slate-200/90 shadow-sm transition-all flex items-center justify-center gap-2.5 hover:border-slate-300"
              >
                <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>
            )}
          </div>

          {/* Divider */}
          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200/60" />
            </div>
            <div className="relative flex justify-center text-[10px] uppercase font-bold tracking-wider text-slate-400">
              <span className="bg-white px-3">or work email</span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Work Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="maya@supportpilot.demo"
                className="w-full px-4 py-2.5 rounded-full text-xs bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-2.5 rounded-full text-xs bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all text-slate-800"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full mt-2 py-3 px-6 rounded-full bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition-all shadow-md shadow-slate-900/20 flex items-center justify-center gap-2 group disabled:opacity-50"
            >
              <span>{isSubmitting ? 'Signing in...' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </form>

          {/* Quick Demo Accounts */}
          <div className="mt-6 pt-5 border-t border-slate-100">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-3">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>One-Click Demo Accounts</span>
            </div>
            
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleQuickLogin('admin@supportpilot.demo')}
                disabled={isSubmitting}
                className="p-3 rounded-2xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 text-left transition-all group"
              >
                <div className="flex items-center justify-between text-xs font-bold text-emerald-950 mb-0.5">
                  <span className="flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5 text-emerald-700" />
                    Admin
                  </span>
                  <span className="text-[10px] text-emerald-600 font-semibold">Demo</span>
                </div>
                <p className="text-[11px] text-emerald-800 font-medium truncate">Rita Admin</p>
              </button>

              <button
                type="button"
                onClick={() => handleQuickLogin('maya@supportpilot.demo')}
                disabled={isSubmitting}
                className="p-3 rounded-2xl bg-cyan-50 hover:bg-cyan-100/80 border border-cyan-200 text-left transition-all group"
              >
                <div className="flex items-center justify-between text-xs font-bold text-cyan-950 mb-0.5">
                  <span className="flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-cyan-700" />
                    Agent
                  </span>
                  <span className="text-[10px] text-cyan-600 font-semibold">Demo</span>
                </div>
                <p className="text-[11px] text-cyan-800 font-medium truncate">Maya Chen</p>
              </button>
            </div>
          </div>

          <div className="mt-6 text-center">
            <Link to="/submit" className="text-xs text-slate-500 hover:text-emerald-700 font-medium transition-colors">
              Looking for customer support? Submit a request →
            </Link>
          </div>

        </div>

      </div>
    </div>
  );
};

import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  GitPullRequest,
  Activity,
  BarChart3,
  History,
  ArrowRight,
  CheckCircle2
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const FEATURES = [
  {
    icon: Lock,
    title: 'Immutable Scope Baselines',
    desc: 'Lock signed-off project requirements as an unalterable baseline v1. Every post-baseline change is tracked against what was originally agreed.'
  },
  {
    icon: GitPullRequest,
    title: 'Controlled Change Workflow',
    desc: 'Route stakeholder requests through review, developer effort estimation, impact analysis, and formal PM approval or rejection.'
  },
  {
    icon: Activity,
    title: '3-Dimension Impact Engine',
    desc: 'Automatically evaluate additional hours, budget delta, schedule delay, and team capacity before approving any scope change.'
  },
  {
    icon: BarChart3,
    title: 'Scope Creep Analytics & Reports',
    desc: 'Monitor real-time scope growth percentages, budget variance, and export 7 audit-ready PDF and CSV governance reports.'
  },
  {
    icon: History,
    title: 'Append-Only Audit Trail',
    desc: 'Every requirement version, baseline lock, and approval decision is permanently recorded with actor, diff, and timestamp.'
  },
  {
    icon: CheckCircle2,
    title: 'AI Requirement Quality Check',
    desc: 'Flag vague wording, missing acceptance criteria, and duplicate requirements—backed by a transparent rule-based fallback.'
  }
];

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-navy-900 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-lg tracking-tight">ScopeGuard</span>
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <Link to="/dashboard" className="sg-btn-primary">
                Open Workspace <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="text-sm font-medium text-slate-300 hover:text-white px-3 py-2"
                >
                  Sign In
                </Link>
                <Link to="/register" className="sg-btn-primary">
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="bg-navy-900 text-white py-20 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto text-center">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-medium mb-6">
            Enterprise Scope Creep Detection & Requirement Governance
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-tight">
            Prevent Uncontrolled Scope Creep Before It Derails Delivery
          </h1>
          <p className="mt-5 text-base sm:text-lg text-slate-300 max-w-3xl mx-auto leading-relaxed">
            ScopeGuard unifies requirement baselines, stakeholder change requests, effort & cost impact
            modeling, Kanban execution, and append-only audit logs in one structured platform.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link to={user ? '/dashboard' : '/login'} className="sg-btn-primary px-6 py-3 text-base">
              {user ? 'Go to Dashboard' : 'Launch Demo Workspace'}
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center px-6 py-3 rounded-lg border border-slate-600 text-slate-200 hover:bg-slate-800 text-base font-medium transition-colors"
            >
              Create Account
            </Link>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-2xl font-bold text-slate-900">End-to-End Scope Governance Architecture</h2>
          <p className="text-sm text-slate-600 mt-2">
            Built for Admins, Project Managers, Developers, and Client Stakeholders with strict
            role-based access control.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <div key={feat.title} className="sg-card p-6">
                <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-semibold text-slate-900">{feat.title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        ScopeGuard — Intelligent Scope Creep Detection & Project Requirement Management System
      </footer>
    </div>
  );
}

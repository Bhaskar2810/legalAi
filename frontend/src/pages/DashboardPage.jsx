import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Briefcase,
  FolderOpen,
  CheckCircle2,
  FileText,
  ArrowRight,
  Bot,
  AlertCircle,
} from 'lucide-react';
import { dashboardApi } from '../api/endpoints';
import StatusBadge from '../components/StatusBadge';

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadStats = async () => {
      try {
        const data = await dashboardApi.getStats();
        setStats(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    loadStats();
  }, []);

  if (loading) {
    return <div className="text-sm text-slate-500 py-8">Loading dashboard statistics...</div>;
  }

  if (error) {
    return (
      <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 flex items-center gap-2 text-sm text-rose-700">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  const statCards = [
    {
      label: 'Total Clients',
      value: stats?.totalClients ?? 0,
      icon: Users,
      accent: 'bg-blue-50 text-blue-600',
    },
    {
      label: 'Total Cases',
      value: stats?.totalCases ?? 0,
      icon: Briefcase,
      accent: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Open Cases',
      value: stats?.openCases ?? 0,
      icon: FolderOpen,
      accent: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Closed Cases',
      value: stats?.closedCases ?? 0,
      icon: CheckCircle2,
      accent: 'bg-slate-100 text-slate-600',
    },
    {
      label: 'Uploaded Documents',
      value: stats?.totalDocuments ?? 0,
      icon: FileText,
      accent: 'bg-amber-50 text-amber-600',
    },
  ];

  const maxStatusCount = Math.max(
    1,
    ...(stats?.casesByStatus?.map((item) => item.count) || [1])
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">
            Real-time overview of your clients, cases, documents, and AI activity
          </p>
        </div>
        <Link
          to="/ai-assistant"
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors self-start"
        >
          <Bot className="h-4 w-4" />
          Open AI Assistant
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between"
            >
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                  {card.label}
                </p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">{card.value}</p>
              </div>
              <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${card.accent}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Recent Cases</h2>
            <Link
              to="/cases"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {!stats?.recentCases?.length ? (
            <div className="py-8 text-center text-sm text-slate-500">
              No cases yet.{' '}
              <Link to="/cases" className="text-indigo-600 font-medium">
                Create your first case
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {stats.recentCases.map((legalCase) => (
                <Link
                  key={legalCase._id}
                  to={`/cases/${legalCase._id}`}
                  className="py-3 flex items-center justify-between gap-4 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {legalCase.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      {legalCase.caseNumber} • {legalCase.clientId?.name || 'No client'} •{' '}
                      {legalCase.caseType}
                    </p>
                  </div>
                  <StatusBadge status={legalCase.status} />
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Cases by Status</h2>
          <div className="space-y-4">
            {(stats?.casesByStatus || []).map((item) => {
              const widthPct = Math.round((item.count / maxStatusCount) * 100);
              return (
                <div key={item.status}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-700">
                      {item.status.replace('_', ' ')}
                    </span>
                    <span className="font-semibold text-slate-900">{item.count}</span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                      style={{ width: `${item.count === 0 ? 0 : Math.max(8, widthPct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-4">Recent Activity</h2>
        {!stats?.recentActivity?.length ? (
          <p className="text-sm text-slate-500">No recent activity recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {stats.recentActivity.map((item) => (
              <Link
                key={item.id}
                to={item.link}
                className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors"
              >
                <div>
                  <p className="text-sm font-medium text-slate-800">{item.title}</p>
                  <p className="text-xs text-slate-500">{item.subtitle}</p>
                </div>
                <span className="text-xs text-slate-400">
                  {new Date(item.timestamp).toLocaleString()}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

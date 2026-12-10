import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Mail, Phone, MapPin, Briefcase, AlertCircle } from 'lucide-react';
import { clientsApi } from '../api/endpoints';
import StatusBadge from '../components/StatusBadge';

export default function ClientDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [client, setClient] = useState(null);
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadClient = async () => {
      setLoading(true);
      setError('');
      try {
        const data = await clientsApi.getById(id);
        setClient(data.client);
        setCases(data.cases || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    loadClient();
  }, [id]);

  if (loading) {
    return <div className="text-sm text-slate-500 py-8">Loading client details...</div>;
  }

  if (error || !client) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate('/clients')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Clients
        </button>
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 flex items-center gap-2 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error || 'Client not found'}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/clients"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Clients
        </Link>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{client.name}</h1>
            <p className="text-xs text-slate-500 mt-1">
              Added on {new Date(client.createdAt).toLocaleDateString()}
            </p>
          </div>
          <Link
            to={`/cases?clientId=${client._id}`}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 self-start"
          >
            <Briefcase className="h-4 w-4" />
            Manage Cases
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 text-sm">
          <div className="flex items-center gap-2.5 text-slate-700">
            <Mail className="h-4 w-4 text-slate-400 shrink-0" />
            <span>{client.email}</span>
          </div>
          <div className="flex items-center gap-2.5 text-slate-700">
            <Phone className="h-4 w-4 text-slate-400 shrink-0" />
            <span>{client.phone}</span>
          </div>
          <div className="flex items-center gap-2.5 text-slate-700">
            <MapPin className="h-4 w-4 text-slate-400 shrink-0" />
            <span>{client.address || 'No address provided'}</span>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-4">
          Associated Cases ({cases.length})
        </h2>

        {cases.length === 0 ? (
          <p className="text-sm text-slate-500">No legal cases linked to this client yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {cases.map((legalCase) => (
              <Link
                key={legalCase._id}
                to={`/cases/${legalCase._id}`}
                className="py-3 flex items-center justify-between gap-4 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">{legalCase.title}</p>
                  <p className="text-xs text-slate-500">
                    {legalCase.caseNumber} • {legalCase.caseType}
                  </p>
                </div>
                <StatusBadge status={legalCase.status} />
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

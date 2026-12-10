import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search, Pencil, Trash2, X, AlertCircle, UserPlus, Check } from 'lucide-react';
import { casesApi, clientsApi } from '../api/endpoints';
import StatusBadge from '../components/StatusBadge';

const CASE_STATUSES = ['OPEN', 'IN_PROGRESS', 'PENDING', 'CLOSED'];

const EMPTY_FORM = {
  caseNumber: '',
  title: '',
  description: '',
  clientId: '',
  caseType: '',
  status: 'OPEN',
};

export default function CasesPage() {
  const [searchParams] = useSearchParams();
  const initialClientId = searchParams.get('clientId') || '';

  const [cases, setCases] = useState([]);
  const [clients, setClients] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCase, setEditingCase] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  const [clientQuery, setClientQuery] = useState('');
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);
  const [quickClientOpen, setQuickClientOpen] = useState(false);
  const [quickClientForm, setQuickClientForm] = useState({ name: '', email: '', phone: '' });
  const [creatingClient, setCreatingClient] = useState(false);
  const clientBoxRef = useRef(null);

  const fetchCases = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (statusFilter) params.status = statusFilter;
      if (initialClientId) params.clientId = initialClientId;
      const data = await casesApi.list(params);
      setCases(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const refreshClients = async () => {
    try {
      const list = await clientsApi.list();
      setClients(list);
      return list;
    } catch {
      return [];
    }
  };

  useEffect(() => {
    refreshClients();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (clientBoxRef.current && !clientBoxRef.current.contains(event.target)) {
        setClientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCases();
    }, 250);
    return () => clearTimeout(timer);
  }, [search, statusFilter, initialClientId]);

  const openCreateModal = async () => {
    setEditingCase(null);
    setModalError('');
    setQuickClientOpen(false);
    const list = await refreshClients();
    const defaultClient = list.find((c) => c._id === initialClientId) || list[0] || null;
    setForm({
      ...EMPTY_FORM,
      clientId: defaultClient?._id || '',
    });
    setClientQuery(defaultClient ? defaultClient.name : '');
    setModalOpen(true);
  };

  const openEditModal = async (legalCase) => {
    setEditingCase(legalCase);
    setModalError('');
    setQuickClientOpen(false);
    const list = await refreshClients();
    const currentClientId = legalCase.clientId?._id || legalCase.clientId || '';
    const matchedClient = list.find((c) => c._id === currentClientId);
    setForm({
      caseNumber: legalCase.caseNumber || '',
      title: legalCase.title || '',
      description: legalCase.description || '',
      clientId: currentClientId,
      caseType: legalCase.caseType || '',
      status: legalCase.status || 'OPEN',
    });
    setClientQuery(legalCase.clientId?.name || matchedClient?.name || '');
    setModalOpen(true);
  };

  const filteredClients = clients.filter((c) => {
    const q = clientQuery.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q);
  });

  const handleSelectClient = (client) => {
    setForm((prev) => ({ ...prev, clientId: client._id }));
    setClientQuery(client.name);
    setClientDropdownOpen(false);
    setQuickClientOpen(false);
    setModalError('');
  };

  const handleOpenQuickClient = () => {
    setQuickClientForm({
      name: clientQuery.trim(),
      email: '',
      phone: '',
    });
    setQuickClientOpen(true);
    setClientDropdownOpen(false);
    setModalError('');
  };

  const handleCreateQuickClient = async () => {
    if (!quickClientForm.name.trim() || !quickClientForm.email.trim() || !quickClientForm.phone.trim()) {
      setModalError('Enter client name, email, and phone to create a new client.');
      return;
    }
    setCreatingClient(true);
    setModalError('');
    try {
      const created = await clientsApi.create(quickClientForm);
      setClients((prev) => [created, ...prev]);
      setForm((prev) => ({ ...prev, clientId: created._id }));
      setClientQuery(created.name);
      setQuickClientOpen(false);
      setQuickClientForm({ name: '', email: '', phone: '' });
    } catch (err) {
      setModalError(err.message);
    } finally {
      setCreatingClient(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.clientId) {
      setModalError('Please select an existing client or create a new client first.');
      return;
    }
    setSaving(true);
    setModalError('');
    try {
      const payload = { ...form };
      if (!payload.caseNumber.trim()) {
        delete payload.caseNumber;
      }

      if (editingCase) {
        await casesApi.update(editingCase._id, payload);
      } else {
        await casesApi.create(payload);
      }
      setModalOpen(false);
      await fetchCases();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this case and its associated documents?')) return;
    setError('');
    try {
      await casesApi.remove(id);
      setCases((prev) => prev.filter((c) => c._id !== id));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Cases</h1>
          <p className="text-sm text-slate-500">
            Track legal matters, client assignments, and uploaded evidence
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer self-start"
        >
          <Plus className="h-4 w-4" />
          New Case
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by case number, title, or type..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-4 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All Statuses</option>
          {CASE_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status.replace('_', ' ')}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-6 text-sm text-slate-500">Loading cases...</div>
        ) : cases.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No cases found. Create a client first if needed, then add a case.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Case #</th>
                  <th className="px-5 py-3 font-medium">Title</th>
                  <th className="px-5 py-3 font-medium">Client</th>
                  <th className="px-5 py-3 font-medium">Type</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cases.map((legalCase) => (
                  <tr key={legalCase._id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-600">
                      {legalCase.caseNumber}
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      <Link
                        to={`/cases/${legalCase._id}`}
                        className="text-indigo-600 hover:text-indigo-700 hover:underline"
                      >
                        {legalCase.title}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {legalCase.clientId?.name || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{legalCase.caseType}</td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={legalCase.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(legalCase)}
                        className="inline-flex items-center p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                        title="Edit case"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(legalCase._id)}
                        className="inline-flex items-center p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Delete case"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingCase ? 'Edit Case' : 'Create New Case'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              {modalError && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Case Number (optional)
                  </label>
                  <input
                    type="text"
                    value={form.caseNumber}
                    onChange={(e) => setForm({ ...form, caseNumber: e.target.value })}
                    placeholder="Auto-generated if blank"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Case Type
                  </label>
                  <input
                    type="text"
                    required
                    value={form.caseType}
                    onChange={(e) => setForm({ ...form, caseType: e.target.value })}
                    placeholder="e.g. Contract Dispute"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Case Title
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Acme Corp vs. Northstar Logistics"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div ref={clientBoxRef} className="relative">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-sm font-medium text-slate-700">
                      Client
                    </label>
                    <button
                      type="button"
                      onClick={handleOpenQuickClient}
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      New Client
                    </button>
                  </div>

                  <input
                    type="text"
                    value={clientQuery}
                    onFocus={() => setClientDropdownOpen(true)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setClientQuery(val);
                      setClientDropdownOpen(true);
                      if (form.clientId) {
                        const selected = clients.find((c) => c._id === form.clientId);
                        if (!selected || selected.name !== val) {
                          setForm((prev) => ({ ...prev, clientId: '' }));
                        }
                      }
                    }}
                    placeholder="Type client name or email..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-indigo-500 focus:outline-none"
                  />

                  {clientDropdownOpen && (
                    <div className="absolute left-0 right-0 mt-1 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg z-20">
                      {filteredClients.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-slate-500">
                          No matching clients found.
                        </div>
                      ) : (
                        filteredClients.map((client) => {
                          const isSelected = client._id === form.clientId;
                          return (
                            <button
                              key={client._id}
                              type="button"
                              onClick={() => handleSelectClient(client)}
                              className={`w-full text-left px-3 py-2 text-sm flex items-center justify-between hover:bg-indigo-50 cursor-pointer ${
                                isSelected ? 'bg-indigo-50 text-indigo-700 font-medium' : 'text-slate-700'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="truncate">{client.name}</p>
                                <p className="text-xs text-slate-400 truncate">{client.email}</p>
                              </div>
                              {isSelected && <Check className="h-4 w-4 text-indigo-600 shrink-0" />}
                            </button>
                          );
                        })
                      )}

                      <button
                        type="button"
                        onClick={handleOpenQuickClient}
                        className="w-full text-left px-3 py-2 text-xs font-semibold text-indigo-600 border-t border-slate-100 hover:bg-indigo-50 flex items-center gap-1.5 cursor-pointer"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        {clientQuery.trim()
                          ? `Create client "${clientQuery.trim()}"`
                          : 'Create a new client'}
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-indigo-500 focus:outline-none"
                  >
                    {CASE_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status.replace('_', ' ')}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {quickClientOpen && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-indigo-900">Quick Add New Client</p>
                    <button
                      type="button"
                      onClick={() => setQuickClientOpen(false)}
                      className="text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={quickClientForm.name}
                      onChange={(e) =>
                        setQuickClientForm((prev) => ({ ...prev, name: e.target.value }))
                      }
                      placeholder="Client name"
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                    <input
                      type="email"
                      value={quickClientForm.email}
                      onChange={(e) =>
                        setQuickClientForm((prev) => ({ ...prev, email: e.target.value }))
                      }
                      placeholder="Client email"
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={quickClientForm.phone}
                      onChange={(e) =>
                        setQuickClientForm((prev) => ({ ...prev, phone: e.target.value }))
                      }
                      placeholder="Phone number"
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={creatingClient}
                    onClick={handleCreateQuickClient}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                  >
                    {creatingClient ? 'Adding Client...' : 'Save & Select Client'}
                  </button>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Summary of the matter and key objectives..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingCase ? 'Save Changes' : 'Create Case'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

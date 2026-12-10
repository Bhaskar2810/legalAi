import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Upload,
  FileText,
  Trash2,
  ExternalLink,
  Bot,
  AlertCircle,
  User,
} from 'lucide-react';
import { casesApi, documentsApi } from '../api/endpoints';
import StatusBadge from '../components/StatusBadge';

export default function CaseDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [legalCase, setLegalCase] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const loadCase = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await casesApi.getById(id);
      setLegalCase(data.legalCase);
      setDocuments(data.documents || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCase();
  }, [id]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) return;

    setUploading(true);
    setUploadError('');
    try {
      await documentsApi.upload(selectedFile, id);
      setSelectedFile(null);
      e.target.reset();
      await loadCase();
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleOpenDocument = async (docId) => {
    try {
      const doc = await documentsApi.getById(docId);
      if (doc.signedUrl) {
        window.open(doc.signedUrl, '_blank', 'noopener,noreferrer');
      } else {
        setUploadError('Signed document link is unavailable. Check Cloudinary configuration.');
      }
    } catch (err) {
      setUploadError(err.message);
    }
  };

  const handleDeleteDocument = async (docId) => {
    if (!window.confirm('Delete this document and its indexed chunks?')) return;
    try {
      await documentsApi.remove(docId);
      setDocuments((prev) => prev.filter((d) => d._id !== docId));
    } catch (err) {
      setUploadError(err.message);
    }
  };

  if (loading) {
    return <div className="text-sm text-slate-500 py-8">Loading case details...</div>;
  }

  if (error || !legalCase) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate('/cases')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Cases
        </button>
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 flex items-center gap-2 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error || 'Case not found'}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <Link
          to="/cases"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Cases
        </Link>

        <Link
          to={`/ai-assistant?caseId=${legalCase._id}`}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 self-start"
        >
          <Bot className="h-4 w-4" />
          Ask AI About This Case
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-mono text-slate-500">{legalCase.caseNumber}</span>
              <h1 className="text-2xl font-bold text-slate-900 mt-0.5">{legalCase.title}</h1>
            </div>
            <StatusBadge status={legalCase.status} />
          </div>

          <div className="text-sm text-slate-600 space-y-2">
            <p>
              <span className="font-medium text-slate-800">Case Type:</span> {legalCase.caseType}
            </p>
            <p>
              <span className="font-medium text-slate-800">Assigned Lawyer:</span>{' '}
              {legalCase.assignedLawyerId?.name || '—'}
            </p>
            <div>
              <p className="font-medium text-slate-800 mb-1">Description:</p>
              <p className="text-slate-600 whitespace-pre-line">
                {legalCase.description || 'No description provided.'}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
          <div className="flex items-center gap-2 text-slate-900 font-semibold">
            <User className="h-4 w-4 text-indigo-600" />
            <h2>Client Information</h2>
          </div>
          {legalCase.clientId ? (
            <div className="text-sm space-y-1.5 text-slate-600">
              <p className="font-medium text-slate-900">
                <Link
                  to={`/clients/${legalCase.clientId._id}`}
                  className="text-indigo-600 hover:underline"
                >
                  {legalCase.clientId.name}
                </Link>
              </p>
              <p>{legalCase.clientId.email}</p>
              <p>{legalCase.clientId.phone}</p>
              <p className="text-xs text-slate-500">{legalCase.clientId.address || 'No address'}</p>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Client details unavailable.</p>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Case Documents</h2>
          <p className="text-xs text-slate-500">
            Upload PDF or DOCX documents (max 10MB). Text is extracted and indexed for RAG search.
          </p>
        </div>

        {uploadError && (
          <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        <form
          onSubmit={handleUpload}
          className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300"
        >
          <input
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
            className="text-sm text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 flex-1"
          />
          <button
            type="submit"
            disabled={!selectedFile || uploading}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            {uploading ? 'Uploading & Indexing...' : 'Upload Document'}
          </button>
        </form>

        {documents.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">
            No documents uploaded for this case yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {documents.map((doc) => (
              <div
                key={doc._id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <FileText className="h-5 w-5 text-indigo-600 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{doc.fileName}</p>
                    <p className="text-xs text-slate-500">
                      {(doc.fileSize / 1024).toFixed(1)} KB • {doc.chunkCount || 0} indexed chunks •{' '}
                      {new Date(doc.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center">
                  <StatusBadge status={doc.processingStatus} />
                  <button
                    type="button"
                    onClick={() => handleOpenDocument(doc._id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Secure View
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteDocument(doc._id)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    title="Delete document"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

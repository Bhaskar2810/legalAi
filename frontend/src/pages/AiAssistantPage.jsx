import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Send,
  Trash2,
  Bot,
  User,
  FileText,
  AlertCircle,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import { aiApi, casesApi, chatApi } from '../api/endpoints';

const SUGGESTED_PROMPTS = [
  'Summarize the uploaded case documents, key parties, and important dates.',
  'What are the key obligations and termination clauses in the uploaded agreement?',
  'Draft a formal client update letter summarizing the current case status.',
];

export default function AiAssistantPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCaseId = searchParams.get('caseId') || '';
  const initialSessionId = searchParams.get('sessionId') || '';

  const [sessions, setSessions] = useState([]);
  const [cases, setCases] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(initialSessionId);
  const [selectedCaseId, setSelectedCaseId] = useState(initialCaseId);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const messagesEndRef = useRef(null);

  const loadSessions = async () => {
    try {
      const data = await chatApi.listSessions();
      setSessions(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingSessions(false);
    }
  };

  useEffect(() => {
    loadSessions();
    casesApi.list().then(setCases).catch(() => {});
  }, []);

  useEffect(() => {
    if (!activeSessionId) {
      setMessages([]);
      return;
    }

    const loadMessages = async () => {
      setLoadingMessages(true);
      setError('');
      try {
        const data = await chatApi.getSessionMessages(activeSessionId);
        setMessages(data.messages || []);
        if (data.session?.caseId?._id) {
          setSelectedCaseId(data.session.caseId._id);
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoadingMessages(false);
      }
    };

    loadMessages();
  }, [activeSessionId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleNewChat = () => {
    setActiveSessionId('');
    setMessages([]);
    setError('');
    setSearchParams(selectedCaseId ? { caseId: selectedCaseId } : {});
  };

  const handleSelectSession = (session) => {
    setActiveSessionId(session._id);
    setSelectedCaseId(session.caseId?._id || '');
    setSearchParams({ sessionId: session._id });
  };

  const handleDeleteSession = async (e, sessionId) => {
    e.stopPropagation();
    if (!window.confirm('Delete this conversation?')) return;
    try {
      await chatApi.deleteSession(sessionId);
      setSessions((prev) => prev.filter((s) => s._id !== sessionId));
      if (activeSessionId === sessionId) {
        handleNewChat();
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const sendMessageText = async (textToSend) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    setError('');
    setSending(true);

    const optimisticUserMsg = {
      _id: `temp-${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);
    setInput('');

    try {
      const result = await aiApi.chat({
        message: trimmed,
        sessionId: activeSessionId || null,
        caseId: selectedCaseId || null,
      });

      setMessages((prev) => [
        ...prev.filter((m) => m._id !== optimisticUserMsg._id),
        result.userMessage,
        result.assistantMessage,
      ]);

      if (!activeSessionId && result.session?._id) {
        setActiveSessionId(result.session._id);
        setSearchParams({ sessionId: result.session._id });
      }

      await loadSessions();
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m._id !== optimisticUserMsg._id));
      setInput(trimmed);
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessageText(input);
  };

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col lg:flex-row gap-4">
      <aside className="w-full lg:w-72 bg-white rounded-xl border border-slate-200 flex flex-col shrink-0 max-h-64 lg:max-h-full">
        <div className="p-3.5 border-b border-slate-200">
          <button
            type="button"
            onClick={handleNewChat}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            New Chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {loadingSessions ? (
            <p className="text-xs text-slate-500 p-3">Loading conversations...</p>
          ) : sessions.length === 0 ? (
            <p className="text-xs text-slate-500 p-3 text-center">
              No previous conversations yet.
            </p>
          ) : (
            sessions.map((session) => {
              const isActive = session._id === activeSessionId;
              return (
                <div
                  key={session._id}
                  onClick={() => handleSelectSession(session)}
                  className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                      : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <MessageSquare className="h-4 w-4 mt-0.5 shrink-0 opacity-70" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{session.title}</p>
                      {session.caseId && (
                        <p className="text-[11px] text-slate-400 truncate">
                          {session.caseId.caseNumber}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => handleDeleteSession(e, session._id)}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="Delete conversation"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      <section className="flex-1 bg-white rounded-xl border border-slate-200 flex flex-col min-h-0">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-indigo-600" />
            <div>
              <h1 className="text-sm font-semibold text-slate-900">
                LegalFlow AI Assistant
              </h1>
              <p className="text-xs text-slate-500">
                LangGraph multi-agent routing with RAG document citations
              </p>
            </div>
          </div>

          <select
            value={selectedCaseId}
            onChange={(e) => setSelectedCaseId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none max-w-xs"
          >
            <option value="">No specific case selected</option>
            {cases.map((legalCase) => (
              <option key={legalCase._id} value={legalCase._id}>
                {legalCase.caseNumber} — {legalCase.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {error && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loadingMessages ? (
            <p className="text-sm text-slate-500 text-center py-8">Loading messages...</p>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto py-8">
              <div className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">
                Ask about your legal cases or draft a document
              </h2>
              <p className="text-xs text-slate-500 mt-1 mb-5">
                Select a case above to enable RAG search over uploaded PDF/DOCX documents.
              </p>
              <div className="w-full space-y-2">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessageText(prompt)}
                    className="w-full text-left text-xs px-3.5 py-2.5 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 text-slate-700 transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg._id}
                  className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <div className="h-8 w-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0 mt-1">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm ${
                      isUser
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-800 border border-slate-200'
                    }`}
                  >
                    {!isUser && msg.selectedAgent && (
                      <div className="mb-1.5">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-100 text-indigo-700">
                          {msg.selectedAgent}
                        </span>
                      </div>
                    )}

                    <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>

                    {!isUser && msg.citations?.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-slate-200/80 space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Sources Cited
                        </p>
                        {msg.citations.map((cite, idx) => (
                          <div
                            key={`${cite.fileName}-${cite.chunkIndex}-${idx}`}
                            className="rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 text-xs"
                          >
                            <div className="flex items-center gap-1.5 font-medium text-slate-700">
                              <FileText className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                              <span>
                                {cite.fileName} (Chunk #{cite.chunkIndex})
                              </span>
                            </div>
                            {cite.excerpt && (
                              <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                                &ldquo;{cite.excerpt}...&rdquo;
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {isUser && (
                    <div className="h-8 w-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-1">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <div className="h-8 w-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center">
                <Bot className="h-4 w-4 animate-pulse" />
              </div>
              <span>Analyzing request and routing via LangGraph...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        <form onSubmit={handleSubmit} className="p-3.5 border-t border-slate-200 flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question about case documents, request a summary, or draft a notice..."
            disabled={sending}
            className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            Send
          </button>
        </form>
      </section>
    </div>
  );
}

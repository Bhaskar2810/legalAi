import Client from '../models/Client.js';
import Case, { CASE_STATUSES } from '../models/Case.js';
import Document from '../models/Document.js';
import ChatSession from '../models/ChatSession.js';
import {
  buildClientOwnershipFilter,
  buildCaseOwnershipFilter,
} from '../utils/authorization.js';

export const getDashboardStats = async (user) => {
  const clientFilter = buildClientOwnershipFilter(user);
  const caseFilter = buildCaseOwnershipFilter(user);

  const accessibleCases = await Case.find(caseFilter).select('_id status');
  const accessibleCaseIds = accessibleCases.map((c) => c._id);

  const statusCountsMap = Object.fromEntries(CASE_STATUSES.map((s) => [s, 0]));
  for (const item of accessibleCases) {
    if (statusCountsMap[item.status] !== undefined) {
      statusCountsMap[item.status] += 1;
    }
  }

  const [
    totalClients,
    totalDocuments,
    recentCases,
    recentDocs,
    recentChats,
  ] = await Promise.all([
    Client.countDocuments(clientFilter),
    Document.countDocuments({ caseId: { $in: accessibleCaseIds } }),
    Case.find(caseFilter)
      .populate('clientId', 'name email')
      .populate('assignedLawyerId', 'name')
      .sort({ createdAt: -1 })
      .limit(5),
    Document.find({ caseId: { $in: accessibleCaseIds } })
      .select('fileName processingStatus createdAt caseId')
      .populate('caseId', 'caseNumber title')
      .sort({ createdAt: -1 })
      .limit(5),
    ChatSession.find({ userId: user._id })
      .select('title updatedAt caseId')
      .populate('caseId', 'caseNumber title')
      .sort({ updatedAt: -1 })
      .limit(5),
  ]);

  const recentActivity = [
    ...recentCases.map((c) => ({
      id: `case-${c._id}`,
      type: 'CASE',
      title: `Case ${c.caseNumber}: ${c.title}`,
      subtitle: `Status: ${c.status}${c.clientId?.name ? ` • Client: ${c.clientId.name}` : ''}`,
      timestamp: c.createdAt,
      link: `/cases/${c._id}`,
    })),
    ...recentDocs.map((d) => ({
      id: `doc-${d._id}`,
      type: 'DOCUMENT',
      title: `Uploaded ${d.fileName}`,
      subtitle: `${d.caseId?.caseNumber || 'Case'} • ${d.processingStatus}`,
      timestamp: d.createdAt,
      link: d.caseId?._id ? `/cases/${d.caseId._id}` : '/cases',
    })),
    ...recentChats.map((s) => ({
      id: `chat-${s._id}`,
      type: 'CHAT',
      title: `AI Chat: ${s.title}`,
      subtitle: s.caseId ? `Case ${s.caseId.caseNumber}` : 'General Legal Query',
      timestamp: s.updatedAt,
      link: `/ai-assistant?sessionId=${s._id}`,
    })),
  ]
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, 8);

  return {
    totalClients,
    totalCases: accessibleCases.length,
    openCases: statusCountsMap.OPEN,
    inProgressCases: statusCountsMap.IN_PROGRESS,
    pendingCases: statusCountsMap.PENDING,
    closedCases: statusCountsMap.CLOSED,
    totalDocuments,
    casesByStatus: CASE_STATUSES.map((status) => ({
      status,
      count: statusCountsMap[status],
    })),
    recentCases,
    recentActivity,
  };
};

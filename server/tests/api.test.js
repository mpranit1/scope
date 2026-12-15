const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_scopeguard';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/scopeguard_test';

const app = require('../app');
const connectDB = require('../config/db');
const { User } = require('../models/User');
const { Project } = require('../models/Project');
const { Requirement } = require('../models/Requirement');
const { ScopeBaseline } = require('../models/ScopeBaseline');
const { ChangeRequest } = require('../models/ChangeRequest');
const { RequirementVersion } = require('../models/RequirementVersion');
const { Task } = require('../models/Task');
const { Notification } = require('../models/Notification');
const { AuditLog } = require('../models/AuditLog');
const { Comment } = require('../models/Comment');

let server;
let baseUrl;

const api = async (path, { method = 'GET', token = null, body = null } = {}) => {
  const headers = {};
  if (body !== null) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, headers: res.headers, data };
};

test.before(async () => {
  await connectDB(process.env.MONGODB_URI);
  await Promise.all([
    User.deleteMany({}),
    Project.deleteMany({}),
    Requirement.deleteMany({}),
    ScopeBaseline.collection.deleteMany({}),
    ChangeRequest.deleteMany({}),
    RequirementVersion.deleteMany({}),
    Task.deleteMany({}),
    Notification.deleteMany({}),
    AuditLog.collection.deleteMany({}),
    Comment.deleteMany({})
  ]);

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}/api`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

test('End-to-End ScopeGuard PRD Acceptance Workflow', async () => {
  // 1. Register & login PM, Developer, Client, and Outsider Client
  const pmReg = await api('/auth/register', {
    method: 'POST',
    body: { name: 'PM Tester', email: 'pm@test.dev', password: 'Password123!', role: 'Project Manager' }
  });
  assert.equal(pmReg.status, 201);
  const pmToken = pmReg.data.token;
  const pmId = pmReg.data.user._id;

  const devReg = await api('/auth/register', {
    method: 'POST',
    body: { name: 'Dev Tester', email: 'dev@test.dev', password: 'Password123!', role: 'Developer' }
  });
  assert.equal(devReg.status, 201);
  const devToken = devReg.data.token;
  const devId = devReg.data.user._id;

  const clientReg = await api('/auth/register', {
    method: 'POST',
    body: { name: 'Client Tester', email: 'client@test.dev', password: 'Password123!', role: 'Client' }
  });
  assert.equal(clientReg.status, 201);
  const clientToken = clientReg.data.token;
  const clientId = clientReg.data.user._id;

  const outsiderReg = await api('/auth/register', {
    method: 'POST',
    body: { name: 'Outsider', email: 'outsider@test.dev', password: 'Password123!', role: 'Client' }
  });
  assert.equal(outsiderReg.status, 201);
  const outsiderToken = outsiderReg.data.token;

  // 2. Role-based permissions: Client cannot create projects
  const forbiddenProj = await api('/projects', {
    method: 'POST',
    token: clientToken,
    body: { name: 'Unauthorized', description: 'Nope', clientId, startDate: '2026-01-01', deadline: '2026-03-01', originalBudget: 10000 }
  });
  assert.equal(forbiddenProj.status, 403);

  // 3. PM creates project
  const projRes = await api('/projects', {
    method: 'POST',
    token: pmToken,
    body: {
      name: 'Alpha FinTech Portal',
      description: 'Secure enterprise ledger portal',
      clientId,
      teamMembers: [devId],
      startDate: '2026-01-01',
      deadline: '2026-04-01',
      originalBudget: 20000,
      hourlyRate: 100
    }
  });
  assert.equal(projRes.status, 201);
  const projectId = projRes.data.data._id;

  // Outsider cannot access project
  const outsiderAccess = await api(`/projects/${projectId}`, { token: outsiderToken });
  assert.equal(outsiderAccess.status, 403);

  // 4. PM defines initial requirements (total 100 hours)
  const req1 = await api(`/projects/${projectId}/requirements`, {
    method: 'POST',
    token: pmToken,
    body: {
      title: 'Role-Based Auth',
      description: 'Users must authenticate with JWT and enforce RBAC across endpoints.',
      category: 'Technical',
      priority: 'Critical',
      estimatedEffort: 60,
      acceptanceCriteria: ['Invalid tokens return 401'],
      status: 'Approved'
    }
  });
  assert.equal(req1.status, 201);

  const req2 = await api(`/projects/${projectId}/requirements`, {
    method: 'POST',
    token: pmToken,
    body: {
      title: 'Ledger Summary View',
      description: 'Display real-time account balances and exportable statements.',
      category: 'Functional',
      priority: 'High',
      estimatedEffort: 40,
      acceptanceCriteria: ['Balances match ledger entries'],
      status: 'Draft'
    }
  });
  assert.equal(req2.status, 201);

  // 5. PM locks immutable initial Scope Baseline (100 hrs)
  const lockRes = await api(`/projects/${projectId}/baseline`, {
    method: 'POST',
    token: pmToken,
    body: { notes: 'Signed off v1' }
  });
  assert.equal(lockRes.status, 201);
  assert.equal(lockRes.data.data.totalEstimatedEffort, 100);

  // Re-locking baseline must fail (immutability!)
  const relockRes = await api(`/projects/${projectId}/baseline`, {
    method: 'POST',
    token: pmToken
  });
  assert.equal(relockRes.status, 409);

  // 6. Client submits a new feature Change Request
  const cr1Res = await api('/change-requests', {
    method: 'POST',
    token: clientToken,
    body: {
      projectId,
      title: 'Multi-Currency FX Converter',
      description: 'Support real-time EUR and GBP conversion on ledger summaries.',
      reason: 'Expanding to EU customers',
      justification: 'Required for EU launch',
      changeType: 'New Feature Addition',
      priority: 'High'
    }
  });
  assert.equal(cr1Res.status, 201);
  const cr1Id = cr1Res.data.data._id;

  // Pending CR must NOT increase approved scope!
  let projCheck = await api(`/projects/${projectId}`, { token: pmToken });
  assert.equal(projCheck.data.data.scopeMetrics.baselineEffort, 100);
  assert.equal(projCheck.data.data.scopeMetrics.currentApprovedEffort, 100);
  assert.equal(projCheck.data.data.scopeMetrics.scopeGrowthPercentage, 0);

  // 7. Developer submits effort estimate (30 hrs -> +$3000 @ $100/hr -> 30% scope growth)
  const devEstRes = await api(`/change-requests/${cr1Id}`, {
    method: 'PUT',
    token: devToken,
    body: { estimatedEffort: 30, developerEstimateNotes: 'FX rate cache + UI formatter' }
  });
  assert.equal(devEstRes.status, 200);
  assert.equal(devEstRes.data.data.additionalEffort, 30);
  assert.equal(devEstRes.data.data.estimatedCost, 3000);
  assert.equal(devEstRes.data.data.status, 'Impact Analysis');

  // Client cannot approve CR
  const clientApprove = await api(`/change-requests/${cr1Id}/approve`, {
    method: 'POST',
    token: clientToken
  });
  assert.equal(clientApprove.status, 403);

  // 8. PM approves CR-001 -> scope grows from 100 to 130 hrs (30% growth!), budget increases to 23000
  const approveRes = await api(`/change-requests/${cr1Id}/approve`, {
    method: 'POST',
    token: pmToken,
    body: { reviewNotes: 'Approved for EU expansion' }
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.scopeMetrics.baselineEffort, 100);
  assert.equal(approveRes.data.scopeMetrics.currentApprovedEffort, 130);
  assert.equal(approveRes.data.scopeMetrics.scopeGrowthPercentage, 30);

  // 9. Client submits another CR, Dev estimates 50 hrs, PM rejects -> approved scope stays 130!
  const cr2Res = await api('/change-requests', {
    method: 'POST',
    token: clientToken,
    body: {
      projectId,
      title: 'Crypto Wallet Integration',
      description: 'Accept BTC deposits',
      reason: 'Experimental',
      justification: 'Nice to have',
      changeType: 'New Feature Addition',
      estimatedEffort: 50
    }
  });
  assert.equal(cr2Res.status, 201);
  const cr2Id = cr2Res.data.data._id;

  const rejectRes = await api(`/change-requests/${cr2Id}/reject`, {
    method: 'POST',
    token: pmToken,
    body: { reviewNotes: 'Out of compliance scope' }
  });
  assert.equal(rejectRes.status, 200);

  projCheck = await api(`/projects/${projectId}`, { token: pmToken });
  assert.equal(projCheck.data.data.scopeMetrics.baselineEffort, 100);
  assert.equal(projCheck.data.data.scopeMetrics.currentApprovedEffort, 130);
  assert.equal(projCheck.data.data.currentBudget, 23000);

  // 10. AI requirement analyzer with rule-based fallback
  const aiRes = await api('/ai/analyze-requirement', {
    method: 'POST',
    token: pmToken,
    body: {
      projectId,
      title: 'Fast dashboard',
      description: 'Make it fast and user-friendly etc.',
      estimatedEffort: 0
    }
  });
  assert.equal(aiRes.status, 200);
  assert.equal(aiRes.data.data.analysisMode, 'rule-based-fallback');
  assert.ok(aiRes.data.data.clarity.vagueTermsFound.includes('fast'));

  // 11. Tasks creation & status update
  const taskRes = await api(`/projects/${projectId}/tasks`, {
    method: 'POST',
    token: pmToken,
    body: { title: 'Implement FX Converter', assignedTo: devId, estimatedEffort: 15 }
  });
  assert.equal(taskRes.status, 201);
  const taskId = taskRes.data.data._id;

  const taskUpdate = await api(`/tasks/${taskId}`, {
    method: 'PUT',
    token: devToken,
    body: { status: 'In Progress', actualEffort: 5 }
  });
  assert.equal(taskUpdate.status, 200);
  assert.equal(taskUpdate.data.data.status, 'In Progress');

  // 12. Notifications, Dashboard Analytics, Audit History, and CSV/PDF Reports
  const notifRes = await api('/notifications', { token: devToken });
  assert.equal(notifRes.status, 200);
  assert.ok(notifRes.data.data.length >= 1);

  const dashRes = await api('/dashboard/summary', { token: pmToken });
  assert.equal(dashRes.status, 200);
  assert.equal(dashRes.data.data.kpis.totalProjects, 1);
  assert.equal(dashRes.data.data.kpis.approvedChanges, 1);
  assert.equal(dashRes.data.data.kpis.rejectedChanges, 1);

  const auditRes = await api('/audit-logs', { token: pmToken });
  assert.equal(auditRes.status, 200);
  assert.ok(auditRes.data.data.length >= 4);

  const csvRes = await api(`/projects/${projectId}/reports/scope?format=csv`, { token: pmToken });
  assert.equal(csvRes.status, 200);
  assert.ok(csvRes.headers.get('content-type').includes('text/csv'));
  assert.ok(csvRes.data.includes('Multi-Currency FX Converter'));

  const pdfRes = await fetch(`${baseUrl}/projects/${projectId}/reports/summary?format=pdf`, {
    headers: { Authorization: `Bearer ${pmToken}` }
  });
  assert.equal(pdfRes.status, 200);
  assert.ok(pdfRes.headers.get('content-type').includes('application/pdf'));
  const pdfBuf = await pdfRes.arrayBuffer();
  assert.ok(pdfBuf.byteLength > 500);
});

require('dotenv').config();
const mongoose = require('mongoose');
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
const { SystemSetting } = require('../models/SystemSetting');
const { computeChangeRequestImpact } = require('../services/impactAnalysisService');

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'DemoPass123!';

const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

async function seed() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run development seeder in production environment.');
  }

  await connectDB();

  // Clear existing collections safely via native collection drops where immutable/append-only hooks exist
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
    Comment.deleteMany({}),
    SystemSetting.deleteMany({})
  ]);

  // 1. System Settings
  await SystemSetting.create({
    key: 'global',
    defaultHourlyRate: 85,
    highScopeCreepThresholdPct: 25,
    allowSelfRegistration: true,
    organizationName: 'ScopeGuard Enterprise'
  });

  // 2. Users: 1 Admin, 2 PMs, 3 Developers, 2 Clients
  const users = await User.create([
    {
      name: 'Elena Vance',
      email: 'admin@scopeguard.dev',
      password: DEMO_PASSWORD,
      role: 'Admin',
      jobTitle: 'VP of Engineering Operations',
      weeklyCapacityHours: 40
    },
    {
      name: 'Marcus Chen',
      email: 'pm1@scopeguard.dev',
      password: DEMO_PASSWORD,
      role: 'Project Manager',
      jobTitle: 'Senior Technical PM',
      weeklyCapacityHours: 40
    },
    {
      name: 'Priya Nair',
      email: 'pm2@scopeguard.dev',
      password: DEMO_PASSWORD,
      role: 'Project Manager',
      jobTitle: 'Delivery Lead',
      weeklyCapacityHours: 40
    },
    {
      name: 'Liam OConnor',
      email: 'dev1@scopeguard.dev',
      password: DEMO_PASSWORD,
      role: 'Developer',
      jobTitle: 'Full-Stack Engineer',
      weeklyCapacityHours: 40
    },
    {
      name: 'Sofia Rodriguez',
      email: 'dev2@scopeguard.dev',
      password: DEMO_PASSWORD,
      role: 'Developer',
      jobTitle: 'Backend & Systems Engineer',
      weeklyCapacityHours: 40
    },
    {
      name: 'Arjun Patel',
      email: 'dev3@scopeguard.dev',
      password: DEMO_PASSWORD,
      role: 'Developer',
      jobTitle: 'Frontend & UI Engineer',
      weeklyCapacityHours: 36
    },
    {
      name: 'Claire Sterling',
      email: 'client1@scopeguard.dev',
      password: DEMO_PASSWORD,
      role: 'Client',
      jobTitle: 'Product Owner, Retail & Health',
      weeklyCapacityHours: 40
    },
    {
      name: 'David Kim',
      email: 'client2@scopeguard.dev',
      password: DEMO_PASSWORD,
      role: 'Client',
      jobTitle: 'Director of Digital Learning',
      weeklyCapacityHours: 40
    }
  ]);

  const [admin, pm1, pm2, dev1, dev2, dev3, client1, client2] = users;

  // 3. Three Projects
  const ecomProject = await Project.create({
    name: 'E-commerce Application',
    code: 'ECOM',
    description:
      'Omnichannel B2C retail storefront with catalog search, cart/checkout, order fulfillment, and customer loyalty tiers.',
    clientId: client1._id,
    clientOrganization: 'Sterling Retail Group',
    managerId: pm1._id,
    teamMembers: [pm1._id, dev1._id, dev2._id, dev3._id, client1._id],
    startDate: daysFromNow(-45),
    deadline: daysFromNow(49),
    originalDeadline: daysFromNow(40),
    originalBudget: 48000,
    currentBudget: 52760,
    hourlyRate: 85,
    priority: 'High',
    objectives: [
      'Launch responsive product catalog and checkout within Q2',
      'Maintain checkout latency below 400ms',
      'Control post-baseline feature additions to <= 25% scope growth'
    ],
    status: 'Active',
    highCreepThresholdPct: 25
  });

  const hospitalProject = await Project.create({
    name: 'Hospital Management System',
    code: 'HMS',
    description:
      'Clinical patient intake, EHR appointment scheduling, pharmacy inventory, and role-based billing portal.',
    clientId: client1._id,
    clientOrganization: 'MetroHealth Clinics',
    managerId: pm2._id,
    teamMembers: [pm2._id, dev1._id, dev2._id, client1._id],
    startDate: daysFromNow(-30),
    deadline: daysFromNow(60),
    originalDeadline: daysFromNow(60),
    originalBudget: 62000,
    currentBudget: 64550,
    hourlyRate: 85,
    priority: 'Critical',
    objectives: [
      'Ensure strict role-based patient privacy controls',
      'Digitize appointment triage and lab results',
      'Deliver audit-compliant billing reports'
    ],
    status: 'Active',
    highCreepThresholdPct: 20
  });

  const lmsProject = await Project.create({
    name: 'Online Learning Platform',
    code: 'OLP',
    description:
      'Interactive course authoring, video progress tracking, quizzes, certificates, and instructor analytics.',
    clientId: client2._id,
    clientOrganization: 'EduForward Academy',
    managerId: pm1._id,
    teamMembers: [pm1._id, dev2._id, dev3._id, client2._id],
    startDate: daysFromNow(-20),
    deadline: daysFromNow(75),
    originalDeadline: daysFromNow(75),
    originalBudget: 38000,
    currentBudget: 38000,
    hourlyRate: 80,
    priority: 'Medium',
    objectives: [
      'Support 5,000 concurrent learners per cohort',
      'Automate quiz grading and completion certificates'
    ],
    status: 'Active',
    highCreepThresholdPct: 25
  });

  // 4. 20 Requirements across the 3 projects (8 in ECOM, 6 in HMS, 6 in OLP)
  const ecomReqs = await Requirement.create([
    {
      projectId: ecomProject._id,
      requirementCode: 'REQ-001',
      title: 'Product Catalog & Faceted Search',
      description: 'Users must browse and filter products by category, brand, price range, and rating with <300ms response.',
      category: 'Functional',
      priority: 'High',
      estimatedEffort: 40,
      acceptanceCriteria: ['Filter results update within 300ms', 'Supports pagination and sorting'],
      assignedDeveloper: dev3._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: true,
      createdBy: pm1._id
    },
    {
      projectId: ecomProject._id,
      requirementCode: 'REQ-002',
      title: 'Shopping Cart & Promo Code Engine',
      description: 'Customers must add/remove SKUs, persist cart across sessions, and apply validated promo codes.',
      category: 'Functional',
      priority: 'High',
      estimatedEffort: 32,
      acceptanceCriteria: ['Expired promo codes return clear validation errors', 'Cart recalculates tax and subtotal'],
      assignedDeveloper: dev1._id,
      version: 2,
      status: 'Modified',
      isBaselineItem: true,
      createdBy: pm1._id
    },
    {
      projectId: ecomProject._id,
      requirementCode: 'REQ-003',
      title: 'PCI-Compliant Checkout Flow',
      description: 'Integrate tokenized card payment gateway with idempotent order creation and confirmation email.',
      category: 'Technical',
      priority: 'Critical',
      estimatedEffort: 48,
      acceptanceCriteria: ['Duplicate submits do not double-charge', 'Order confirmation receipt generated'],
      assignedDeveloper: dev2._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: true,
      createdBy: pm1._id
    },
    {
      projectId: ecomProject._id,
      requirementCode: 'REQ-004',
      title: 'Customer Order Tracking Portal',
      description: 'Authenticated customers view shipment tracking milestones and downloadable invoices.',
      category: 'UI/UX',
      priority: 'Medium',
      estimatedEffort: 24,
      acceptanceCriteria: ['Displays carrier status timeline', 'PDF invoice download works'],
      assignedDeveloper: dev3._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: true,
      createdBy: pm1._id
    },
    {
      projectId: ecomProject._id,
      requirementCode: 'REQ-005',
      title: 'Inventory Stock Reservation',
      description: 'Reserve inventory for 15 minutes during checkout to prevent overselling.',
      category: 'Non-functional',
      priority: 'High',
      estimatedEffort: 28,
      acceptanceCriteria: ['Concurrent buyers cannot exceed stock count'],
      assignedDeveloper: dev2._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: true,
      createdBy: pm1._id
    },
    {
      projectId: ecomProject._id,
      requirementCode: 'REQ-006',
      title: 'Admin Merchandising Dashboard',
      description: 'Admins manage SKU pricing, stock adjustments, and featured collections.',
      category: 'Business',
      priority: 'Medium',
      estimatedEffort: 28,
      acceptanceCriteria: ['All price updates record actor and timestamp'],
      assignedDeveloper: dev1._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: true,
      createdBy: pm1._id
    },
    {
      projectId: ecomProject._id,
      requirementCode: 'REQ-007',
      title: 'One-Click Apple Pay & Wallet Express Checkout',
      description: 'Added post-baseline via approved CR-001: enable digital wallet express checkout on product and cart pages.',
      category: 'Functional',
      priority: 'High',
      estimatedEffort: 36,
      acceptanceCriteria: ['Express checkout completes in <=2 clicks', 'Fallback to card checkout when unsupported'],
      assignedDeveloper: dev1._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: false,
      createdBy: client1._id
    },
    {
      projectId: ecomProject._id,
      requirementCode: 'REQ-008',
      title: 'Legacy Fax Order Export',
      description: 'Removed from scope via CR-004.',
      category: 'Business',
      priority: 'Low',
      estimatedEffort: 0,
      acceptanceCriteria: ['Decommissioned'],
      assignedDeveloper: dev2._id,
      version: 2,
      status: 'Removed',
      isBaselineItem: true,
      createdBy: pm1._id
    }
  ]);

  const hmsReqs = await Requirement.create([
    {
      projectId: hospitalProject._id,
      requirementCode: 'REQ-001',
      title: 'Patient Registration & MRN Assignment',
      description: 'Receptionists register new patients and auto-assign unique Medical Record Numbers with duplicate check.',
      category: 'Functional',
      priority: 'Critical',
      estimatedEffort: 40,
      acceptanceCriteria: ['Detects matching SSN/DOB before creating duplicate MRN'],
      assignedDeveloper: dev2._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: true,
      createdBy: pm2._id
    },
    {
      projectId: hospitalProject._id,
      requirementCode: 'REQ-002',
      title: 'Doctor Appointment & Triage Calendar',
      description: 'Manage specialist availability slots, patient bookings, and urgent triage overrides.',
      category: 'UI/UX',
      priority: 'High',
      estimatedEffort: 45,
      acceptanceCriteria: ['Prevents double booking of same physician slot'],
      assignedDeveloper: dev1._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: true,
      createdBy: pm2._id
    },
    {
      projectId: hospitalProject._id,
      requirementCode: 'REQ-003',
      title: 'Electronic Prescription & Pharmacy Queue',
      description: 'Physicians issue prescriptions routed directly to in-house pharmacy queue with allergy warnings.',
      category: 'Functional',
      priority: 'Critical',
      estimatedEffort: 50,
      acceptanceCriteria: ['Flags known patient drug allergies before submission'],
      assignedDeveloper: dev2._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: true,
      createdBy: pm2._id
    },
    {
      projectId: hospitalProject._id,
      requirementCode: 'REQ-004',
      title: 'Role-Based Clinical Access & Audit Compliance',
      description: 'Enforce strict RBAC separating doctors, nurses, billing clerks, and admins with immutable access logs.',
      category: 'Non-functional',
      priority: 'Critical',
      estimatedEffort: 35,
      acceptanceCriteria: ['Unauthorized chart reads return 403 and log event'],
      assignedDeveloper: dev2._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: true,
      createdBy: pm2._id
    },
    {
      projectId: hospitalProject._id,
      requirementCode: 'REQ-005',
      title: 'Insurance Claims & Patient Billing Ledger',
      description: 'Generate itemized hospital invoices and track insurance claim adjudication statuses.',
      category: 'Business',
      priority: 'High',
      estimatedEffort: 40,
      acceptanceCriteria: ['Supports partial payments and insurer adjustment codes'],
      assignedDeveloper: dev1._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: true,
      createdBy: pm2._id
    },
    {
      projectId: hospitalProject._id,
      requirementCode: 'REQ-006',
      title: 'HL7 Lab Result HL7/FHIR Import Connector',
      description: 'Approved via CR-006: automated ingestion of diagnostic lab PDFs and structured HL7 observations.',
      category: 'Technical',
      priority: 'High',
      estimatedEffort: 30,
      acceptanceCriteria: ['Parses lab observation codes and links to patient MRN'],
      assignedDeveloper: dev2._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: false,
      createdBy: client1._id
    }
  ]);

  const lmsReqs = await Requirement.create([
    {
      projectId: lmsProject._id,
      requirementCode: 'REQ-001',
      title: 'Course Builder & Module Sequencing',
      description: 'Instructors create courses with modules, lesson ordering, and prerequisite locks.',
      category: 'Functional',
      priority: 'High',
      estimatedEffort: 42,
      acceptanceCriteria: ['Drag-and-drop lesson ordering saves cleanly'],
      assignedDeveloper: dev3._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: true,
      createdBy: pm1._id
    },
    {
      projectId: lmsProject._id,
      requirementCode: 'REQ-002',
      title: 'Adaptive Video Player & Watch Progress',
      description: 'Track per-lesson completion milestones and resume playback across devices.',
      category: 'Technical',
      priority: 'High',
      estimatedEffort: 36,
      acceptanceCriteria: ['Progress checkpoints sync every 15 seconds'],
      assignedDeveloper: dev2._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: true,
      createdBy: pm1._id
    },
    {
      projectId: lmsProject._id,
      requirementCode: 'REQ-003',
      title: 'Timed Quiz Engine & Question Bank',
      description: 'Auto-graded multiple-choice and short-answer assessments with randomized pools.',
      category: 'Functional',
      priority: 'Medium',
      estimatedEffort: 34,
      acceptanceCriteria: ['Auto-submits on timer expiration'],
      assignedDeveloper: dev2._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: true,
      createdBy: pm1._id
    },
    {
      projectId: lmsProject._id,
      requirementCode: 'REQ-004',
      title: 'Verifiable PDF Completion Certificates',
      description: 'Generate signed PDF certificates with unique verification ID upon 100% course pass.',
      category: 'Business',
      priority: 'Medium',
      estimatedEffort: 22,
      acceptanceCriteria: ['Public verification URL confirms certificate authenticity'],
      assignedDeveloper: dev3._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: true,
      createdBy: pm1._id
    },
    {
      projectId: lmsProject._id,
      requirementCode: 'REQ-005',
      title: 'Learner Cohort Discussion Forum',
      description: 'Threaded Q&A per lesson with instructor endorsement badges.',
      category: 'UI/UX',
      priority: 'Low',
      estimatedEffort: 26,
      acceptanceCriteria: ['Instructors can pin accepted answers'],
      assignedDeveloper: dev3._id,
      version: 1,
      status: 'Approved',
      isBaselineItem: true,
      createdBy: pm1._id
    },
    {
      projectId: lmsProject._id,
      requirementCode: 'REQ-006',
      title: 'SCORM 1.2 Package Importer',
      description: 'Draft requirement awaiting baseline inclusion or CR approval.',
      category: 'Technical',
      priority: 'Medium',
      estimatedEffort: 40,
      acceptanceCriteria: ['Validates manifest XML before import'],
      assignedDeveloper: dev2._id,
      version: 1,
      status: 'Pending Approval',
      isBaselineItem: false,
      createdBy: client2._id
    }
  ]);

  // 5. Immutable Scope Baselines for all 3 projects
  // Note: For ECOM baseline, REQ-002 originally was 20 hrs (expanded +12 -> 32), REQ-008 was 12 hrs (removed -> 0)
  // Baseline total for ECOM = 40 + 20 + 48 + 24 + 28 + 28 + 12 = 200 hrs!
  // Current Approved Effort for ECOM = 40 + 32 + 48 + 24 + 28 + 28 + 36 + 0 = 236 hrs -> +18% scope growth!
  const ecomBaselineSnapshot = [
    { requirementId: ecomReqs[0]._id, requirementCode: 'REQ-001', title: ecomReqs[0].title, description: ecomReqs[0].description, category: ecomReqs[0].category, priority: ecomReqs[0].priority, estimatedEffort: 40, acceptanceCriteria: ecomReqs[0].acceptanceCriteria, version: 1 },
    { requirementId: ecomReqs[1]._id, requirementCode: 'REQ-002', title: ecomReqs[1].title, description: 'Customers add/remove SKUs and persist cart across sessions.', category: ecomReqs[1].category, priority: ecomReqs[1].priority, estimatedEffort: 20, acceptanceCriteria: ['Cart recalculates subtotal'], version: 1 },
    { requirementId: ecomReqs[2]._id, requirementCode: 'REQ-003', title: ecomReqs[2].title, description: ecomReqs[2].description, category: ecomReqs[2].category, priority: ecomReqs[2].priority, estimatedEffort: 48, acceptanceCriteria: ecomReqs[2].acceptanceCriteria, version: 1 },
    { requirementId: ecomReqs[3]._id, requirementCode: 'REQ-004', title: ecomReqs[3].title, description: ecomReqs[3].description, category: ecomReqs[3].category, priority: ecomReqs[3].priority, estimatedEffort: 24, acceptanceCriteria: ecomReqs[3].acceptanceCriteria, version: 1 },
    { requirementId: ecomReqs[4]._id, requirementCode: 'REQ-005', title: ecomReqs[4].title, description: ecomReqs[4].description, category: ecomReqs[4].category, priority: ecomReqs[4].priority, estimatedEffort: 28, acceptanceCriteria: ecomReqs[4].acceptanceCriteria, version: 1 },
    { requirementId: ecomReqs[5]._id, requirementCode: 'REQ-006', title: ecomReqs[5].title, description: ecomReqs[5].description, category: ecomReqs[5].category, priority: ecomReqs[5].priority, estimatedEffort: 28, acceptanceCriteria: ecomReqs[5].acceptanceCriteria, version: 1 },
    { requirementId: ecomReqs[7]._id, requirementCode: 'REQ-008', title: ecomReqs[7].title, description: 'Export daily orders for fax fulfillment.', category: ecomReqs[7].category, priority: ecomReqs[7].priority, estimatedEffort: 12, acceptanceCriteria: ['Daily batch file'], version: 1 }
  ];

  const ecomBaseline = await ScopeBaseline.create({
    projectId: ecomProject._id,
    baselineVersion: 1,
    approvedRequirementsSnapshot: ecomBaselineSnapshot,
    totalEstimatedEffort: 200,
    baselineBudget: 48000,
    baselineDeadline: ecomProject.originalDeadline,
    approvedBy: pm1._id,
    approvedAt: daysFromNow(-40),
    notes: 'Signed off initial E-commerce MVP scope.'
  });

  const hmsBaselineSnapshot = hmsReqs.slice(0, 5).map((r) => ({
    requirementId: r._id,
    requirementCode: r.requirementCode,
    title: r.title,
    description: r.description,
    category: r.category,
    priority: r.priority,
    estimatedEffort: r.estimatedEffort,
    acceptanceCriteria: r.acceptanceCriteria,
    version: 1
  }));

  const hmsBaseline = await ScopeBaseline.create({
    projectId: hospitalProject._id,
    baselineVersion: 1,
    approvedRequirementsSnapshot: hmsBaselineSnapshot,
    totalEstimatedEffort: 210,
    baselineBudget: 62000,
    baselineDeadline: hospitalProject.originalDeadline,
    approvedBy: pm2._id,
    approvedAt: daysFromNow(-25),
    notes: 'Clinical Phase 1 baseline approved by MetroHealth board.'
  });

  const lmsBaselineSnapshot = lmsReqs.slice(0, 5).map((r) => ({
    requirementId: r._id,
    requirementCode: r.requirementCode,
    title: r.title,
    description: r.description,
    category: r.category,
    priority: r.priority,
    estimatedEffort: r.estimatedEffort,
    acceptanceCriteria: r.acceptanceCriteria,
    version: 1
  }));

  const lmsBaseline = await ScopeBaseline.create({
    projectId: lmsProject._id,
    baselineVersion: 1,
    approvedRequirementsSnapshot: lmsBaselineSnapshot,
    totalEstimatedEffort: 160,
    baselineBudget: 38000,
    baselineDeadline: lmsProject.originalDeadline,
    approvedBy: pm1._id,
    approvedAt: daysFromNow(-15),
    notes: 'Online Learning Platform Phase 1 baseline.'
  });

  ecomProject.baselineId = ecomBaseline._id;
  hospitalProject.baselineId = hmsBaseline._id;
  lmsProject.baselineId = lmsBaseline._id;
  await Promise.all([ecomProject.save(), hospitalProject.save(), lmsProject.save()]);

  // Requirement Version Histories
  await RequirementVersion.create([
    {
      requirementId: ecomReqs[1]._id,
      projectId: ecomProject._id,
      versionNumber: 1,
      previousData: null,
      updatedData: { title: ecomReqs[1].title, estimatedEffort: 20, status: 'Approved' },
      changeSummary: 'Initial baseline requirement',
      modifiedBy: pm1._id,
      modifiedAt: daysFromNow(-40)
    },
    {
      requirementId: ecomReqs[1]._id,
      projectId: ecomProject._id,
      versionNumber: 2,
      previousData: { title: ecomReqs[1].title, estimatedEffort: 20, status: 'Approved' },
      updatedData: { title: ecomReqs[1].title, estimatedEffort: 32, status: 'Modified' },
      changeSummary: 'Expanded with promo code stacking rules via CR-002',
      modifiedBy: pm1._id,
      modifiedAt: daysFromNow(-18)
    },
    {
      requirementId: ecomReqs[7]._id,
      projectId: ecomProject._id,
      versionNumber: 1,
      previousData: null,
      updatedData: { title: ecomReqs[7].title, estimatedEffort: 12, status: 'Approved' },
      changeSummary: 'Initial baseline requirement',
      modifiedBy: pm1._id,
      modifiedAt: daysFromNow(-40)
    },
    {
      requirementId: ecomReqs[7]._id,
      projectId: ecomProject._id,
      versionNumber: 2,
      previousData: { title: ecomReqs[7].title, estimatedEffort: 12, status: 'Approved' },
      updatedData: { title: ecomReqs[7].title, estimatedEffort: 0, status: 'Removed' },
      changeSummary: 'Removed via CR-004 after warehouse migrated to REST webhooks',
      modifiedBy: pm1._id,
      modifiedAt: daysFromNow(-12)
    }
  ]);

  // 6. 10 Change Requests with varied statuses & types
  const crSpecs = [
    {
      changeCode: 'CR-001',
      project: ecomProject,
      requirement: ecomReqs[6],
      requestedBy: client1,
      title: 'One-Click Apple Pay & Wallet Express Checkout',
      description: 'Add digital wallet express checkout directly on product detail and cart drawer views.',
      reason: 'Mobile conversion rate dropped 14% due to multi-step form checkout.',
      justification: 'Projected +18% mobile checkout conversion for Q2 launch.',
      expectedOutcome: 'Express checkout integrated with payment gateway.',
      priority: 'High',
      changeType: 'New Feature Addition',
      originalEstimatedEffort: 0,
      estimatedEffort: 36,
      status: 'Approved',
      developerEstimateBy: dev1,
      developerEstimateNotes: 'Requires tokenization SDK integration and webhook idempotency.',
      estimatedByDevAt: daysFromNow(-24),
      reviewedBy: pm1,
      reviewNotes: 'Approved; high ROI for mobile conversion.',
      reviewedAt: daysFromNow(-22),
      createdAt: daysFromNow(-26)
    },
    {
      changeCode: 'CR-002',
      project: ecomProject,
      requirement: ecomReqs[1],
      requestedBy: client1,
      title: 'Tiered Promo Code & BOGO Discount Engine',
      description: 'Expand shopping cart promo support to handle buy-one-get-one rules and VIP exclusions.',
      reason: 'Marketing campaign requires tiered promotional discounting at launch.',
      justification: 'Supports Q2 seasonal promotional calendar.',
      priority: 'High',
      changeType: 'Requirement Expansion',
      originalEstimatedEffort: 20,
      estimatedEffort: 32,
      status: 'Implemented',
      developerEstimateBy: dev1,
      developerEstimateNotes: 'Added rule precedence engine and unit tests (+12 hrs).',
      estimatedByDevAt: daysFromNow(-20),
      reviewedBy: pm1,
      reviewNotes: 'Approved and deployed to staging.',
      reviewedAt: daysFromNow(-18),
      createdAt: daysFromNow(-21)
    },
    {
      changeCode: 'CR-003',
      project: ecomProject,
      requirement: null,
      requestedBy: client1,
      title: 'AI Visual Similarity Outfit Recommender',
      description: 'Add real-time computer vision outfit matching carousel on every SKU page.',
      reason: 'Competitor launched visual recommendations.',
      justification: 'Potential cross-sell lift.',
      priority: 'Medium',
      changeType: 'New Feature Addition',
      originalEstimatedEffort: 0,
      estimatedEffort: 85,
      status: 'Rejected',
      developerEstimateBy: dev2,
      developerEstimateNotes: 'Requires vector indexing pipeline and image embeddings (~85 hrs).',
      estimatedByDevAt: daysFromNow(-15),
      reviewedBy: pm1,
      reviewNotes: 'Rejected for Phase 1 to protect launch timeline and budget; deferred to Phase 2 backlog.',
      reviewedAt: daysFromNow(-14),
      createdAt: daysFromNow(-16)
    },
    {
      changeCode: 'CR-004',
      project: ecomProject,
      requirement: ecomReqs[7],
      requestedBy: pm1,
      title: 'Deprecate Legacy Fax Order Export',
      description: 'Remove obsolete fax batch export since fulfillment partner upgraded to JSON webhooks.',
      reason: 'Eliminate dead integration maintenance.',
      justification: 'Frees 12 development hours.',
      priority: 'Low',
      changeType: 'Requirement Removal',
      originalEstimatedEffort: 12,
      estimatedEffort: 0,
      status: 'Approved',
      developerEstimateBy: dev2,
      developerEstimateNotes: 'Safe removal; no downstream dependencies.',
      estimatedByDevAt: daysFromNow(-13),
      reviewedBy: pm1,
      reviewNotes: 'Approved removal.',
      reviewedAt: daysFromNow(-12),
      createdAt: daysFromNow(-14)
    },
    {
      changeCode: 'CR-005',
      project: ecomProject,
      requirement: ecomReqs[3],
      requestedBy: client1,
      title: 'SMS Carrier Webhook Alerts on Delivery',
      description: 'Send real-time SMS alerts when parcel status changes to Out for Delivery or Delivered.',
      reason: 'Reduce customer support "Where is my order" tickets.',
      justification: 'Estimated 25% drop in WISMO support volume.',
      priority: 'Medium',
      changeType: 'Requirement Modification',
      originalEstimatedEffort: 24,
      estimatedEffort: 38,
      status: 'Impact Analysis',
      developerEstimateBy: dev3,
      developerEstimateNotes: 'Twilio webhook adapter + user opt-in toggle (+14 hrs).',
      estimatedByDevAt: daysFromNow(-2),
      createdAt: daysFromNow(-4)
    },
    {
      changeCode: 'CR-006',
      project: hospitalProject,
      requirement: hmsReqs[5],
      requestedBy: client1,
      title: 'HL7/FHIR Diagnostic Lab Result Connector',
      description: 'Ingest automated HL7 lab observations directly into patient charts.',
      reason: 'Eliminate manual PDF re-entry by nursing staff.',
      justification: 'Saves ~18 nursing hours/week and reduces transcription errors.',
      priority: 'Critical',
      changeType: 'New Feature Addition',
      originalEstimatedEffort: 0,
      estimatedEffort: 30,
      status: 'Approved',
      developerEstimateBy: dev2,
      developerEstimateNotes: 'HL7 parser service and chart attachment handler (30 hrs).',
      estimatedByDevAt: daysFromNow(-10),
      reviewedBy: pm2,
      reviewNotes: 'Approved with budget allocation of $2,550.',
      reviewedAt: daysFromNow(-9),
      createdAt: daysFromNow(-11)
    },
    {
      changeCode: 'CR-007',
      project: hospitalProject,
      requirement: hmsReqs[1],
      requestedBy: client1,
      title: 'Video Telehealth Consultation Room',
      description: 'Embed WebRTC video consultations inside the appointment calendar.',
      reason: 'Outpatient clinics want remote follow-up visits.',
      justification: 'Expands outpatient capacity.',
      priority: 'High',
      changeType: 'New Feature Addition',
      originalEstimatedEffort: 0,
      estimatedEffort: 72,
      status: 'Under Review',
      developerEstimateBy: dev1,
      developerEstimateNotes: 'Signaling server, TURN relay config, HIPAA recording opt-out (72 hrs).',
      estimatedByDevAt: daysFromNow(-3),
      createdAt: daysFromNow(-5)
    },
    {
      changeCode: 'CR-008',
      project: hospitalProject,
      requirement: null,
      requestedBy: pm2,
      title: 'Extend Compliance Pen-Test Window by 10 Days',
      description: 'Shift target completion date to accommodate external HIPAA penetration testing.',
      reason: 'Third-party security vendor availability.',
      justification: 'Mandatory pre-launch security sign-off.',
      priority: 'High',
      changeType: 'Deadline Extension',
      requestedCompletionDate: daysFromNow(70),
      originalEstimatedEffort: 0,
      estimatedEffort: 0,
      status: 'Submitted',
      createdAt: daysFromNow(-1)
    },
    {
      changeCode: 'CR-009',
      project: lmsProject,
      requirement: null,
      requestedBy: client2,
      title: 'SCORM 1.2 & xAPI Package Importer',
      description: 'Allow corporate instructors to upload existing SCORM 1.2 zip bundles.',
      reason: 'Enterprise client onboarding brings legacy SCORM content.',
      justification: 'Unlocks $45k annual enterprise license.',
      priority: 'High',
      changeType: 'New Feature Addition',
      originalEstimatedEffort: 0,
      estimatedEffort: 40,
      status: 'Submitted',
      createdAt: daysFromNow(-2)
    },
    {
      changeCode: 'CR-010',
      project: lmsProject,
      requirement: lmsReqs[3],
      requestedBy: client2,
      title: 'LinkedIn One-Click Certificate Sharing',
      description: 'Add OpenBadges metadata and direct LinkedIn Add-to-Profile button on certificates.',
      reason: 'Boost organic academy referrals.',
      justification: 'Low effort, high marketing visibility.',
      priority: 'Low',
      changeType: 'Requirement Expansion',
      originalEstimatedEffort: 22,
      estimatedEffort: 28,
      status: 'Rejected',
      developerEstimateBy: dev3,
      developerEstimateNotes: '6 hrs for OpenBadges JSON-LD and LinkedIn deep link.',
      estimatedByDevAt: daysFromNow(-6),
      reviewedBy: pm1,
      reviewNotes: 'Rejected from MVP sprint; scheduled for post-launch enhancement.',
      reviewedAt: daysFromNow(-5),
      createdAt: daysFromNow(-7)
    }
  ];

  for (const spec of crSpecs) {
    const cr = new ChangeRequest({
      changeCode: spec.changeCode,
      projectId: spec.project._id,
      requirementId: spec.requirement ? spec.requirement._id : null,
      requestedBy: spec.requestedBy._id,
      title: spec.title,
      description: spec.description,
      reason: spec.reason,
      justification: spec.justification,
      expectedOutcome: spec.expectedOutcome || '',
      priority: spec.priority,
      requestedCompletionDate: spec.requestedCompletionDate || null,
      changeType: spec.changeType,
      originalEstimatedEffort: spec.originalEstimatedEffort,
      estimatedEffort: spec.estimatedEffort,
      status: spec.status,
      developerEstimateBy: spec.developerEstimateBy?._id || null,
      developerEstimateNotes: spec.developerEstimateNotes || '',
      estimatedByDevAt: spec.estimatedByDevAt || null,
      reviewedBy: spec.reviewedBy?._id || null,
      reviewNotes: spec.reviewNotes || '',
      reviewedAt: spec.reviewedAt || null,
      createdAt: spec.createdAt
    });

    const impact = await computeChangeRequestImpact({
      changeRequest: cr,
      project: spec.project,
      requirement: spec.requirement
    });

    cr.additionalEffort = impact.additionalEffort;
    cr.estimatedCost = impact.additionalCost;
    cr.impactLevel = impact.impactLevel;
    cr.impactAnalysis = impact.impactAnalysis;
    await cr.save();
  }

  // 7. 15 Tasks across all 5 statuses
  await Task.create([
    { projectId: ecomProject._id, requirementId: ecomReqs[0]._id, assignedTo: dev3._id, createdBy: pm1._id, title: 'Build Faceted Category Sidebar & URL Sync', priority: 'High', status: 'Completed', dueDate: daysFromNow(-10), estimatedEffort: 16, actualEffort: 15 },
    { projectId: ecomProject._id, requirementId: ecomReqs[1]._id, assignedTo: dev1._id, createdBy: pm1._id, title: 'Implement Promo Code Stacking Validation', priority: 'High', status: 'Completed', dueDate: daysFromNow(-5), estimatedEffort: 14, actualEffort: 14 },
    { projectId: ecomProject._id, requirementId: ecomReqs[2]._id, assignedTo: dev2._id, createdBy: pm1._id, title: 'Stripe PaymentIntent Webhook Idempotency', priority: 'Critical', status: 'In Review', dueDate: daysFromNow(4), estimatedEffort: 20, actualEffort: 18 },
    { projectId: ecomProject._id, requirementId: ecomReqs[6]._id, assignedTo: dev1._id, createdBy: pm1._id, title: 'Apple Pay Domain Verification & Express Sheet', priority: 'High', status: 'In Progress', dueDate: daysFromNow(8), estimatedEffort: 18, actualEffort: 8 },
    { projectId: ecomProject._id, requirementId: ecomReqs[4]._id, assignedTo: dev2._id, createdBy: pm1._id, title: 'Redis TTL Stock Lock Worker', priority: 'High', status: 'Blocked', dueDate: daysFromNow(6), estimatedEffort: 12, actualEffort: 4, blockerReason: 'Waiting on staging Redis cluster credentials from DevOps.' },
    { projectId: ecomProject._id, requirementId: ecomReqs[3]._id, assignedTo: dev3._id, createdBy: pm1._id, title: 'Customer Order Timeline & PDF Invoice View', priority: 'Medium', status: 'To Do', dueDate: daysFromNow(14), estimatedEffort: 16, actualEffort: 0 },

    { projectId: hospitalProject._id, requirementId: hmsReqs[0]._id, assignedTo: dev2._id, createdBy: pm2._id, title: 'Patient MRN Generator & Fuzzy Duplicate Match', priority: 'Critical', status: 'Completed', dueDate: daysFromNow(-8), estimatedEffort: 20, actualEffort: 19 },
    { projectId: hospitalProject._id, requirementId: hmsReqs[1]._id, assignedTo: dev1._id, createdBy: pm2._id, title: 'Specialist Slot Locking & Triage Queue UI', priority: 'High', status: 'In Progress', dueDate: daysFromNow(7), estimatedEffort: 24, actualEffort: 12 },
    { projectId: hospitalProject._id, requirementId: hmsReqs[2]._id, assignedTo: dev2._id, createdBy: pm2._id, title: 'Drug Allergy Cross-Check Middleware', priority: 'Critical', status: 'In Review', dueDate: daysFromNow(5), estimatedEffort: 22, actualEffort: 20 },
    { projectId: hospitalProject._id, requirementId: hmsReqs[3]._id, assignedTo: dev2._id, createdBy: pm2._id, title: 'HIPAA Audit Middleware for Chart Endpoints', priority: 'Critical', status: 'To Do', dueDate: daysFromNow(12), estimatedEffort: 18, actualEffort: 0 },
    { projectId: hospitalProject._id, requirementId: hmsReqs[5]._id, assignedTo: dev2._id, createdBy: pm2._id, title: 'HL7 ORU^R01 Lab Observation Parser', priority: 'High', status: 'To Do', dueDate: daysFromNow(18), estimatedEffort: 24, actualEffort: 0 },

    { projectId: lmsProject._id, requirementId: lmsReqs[0]._id, assignedTo: dev3._id, createdBy: pm1._id, title: 'Drag-and-Drop Module Curriculum Editor', priority: 'High', status: 'Completed', dueDate: daysFromNow(-3), estimatedEffort: 20, actualEffort: 21 },
    { projectId: lmsProject._id, requirementId: lmsReqs[1]._id, assignedTo: dev2._id, createdBy: pm1._id, title: 'HLS Video Heartbeat Checkpoint API', priority: 'High', status: 'In Progress', dueDate: daysFromNow(9), estimatedEffort: 18, actualEffort: 10 },
    { projectId: lmsProject._id, requirementId: lmsReqs[2]._id, assignedTo: dev2._id, createdBy: pm1._id, title: 'Quiz Timer State Persistence & Auto-Submit', priority: 'Medium', status: 'To Do', dueDate: daysFromNow(16), estimatedEffort: 16, actualEffort: 0 },
    { projectId: lmsProject._id, requirementId: lmsReqs[3]._id, assignedTo: dev3._id, createdBy: pm1._id, title: 'Signed PDF Certificate Template', priority: 'Medium', status: 'Blocked', dueDate: daysFromNow(15), estimatedEffort: 14, actualEffort: 3, blockerReason: 'Awaiting final EduForward Academy brand crest SVG from client.' }
  ]);

  // 8. Comments & Discussions
  await Comment.create([
    {
      projectId: ecomProject._id,
      userId: client1._id,
      message: 'Please prioritize Apple Pay express checkout before the Q2 flash sale campaign.'
    },
    {
      projectId: ecomProject._id,
      userId: pm1._id,
      message: 'CR-001 has been approved and added to the revised scope (+36 hrs). Baseline v1 remains preserved for variance tracking.'
    },
    {
      projectId: hospitalProject._id,
      userId: dev2._id,
      message: 'HL7 connector work is scoped cleanly; let us confirm sample XML/ER7 payloads from the lab vendor.'
    }
  ]);

  // 9. Audit Logs (append-only history)
  await AuditLog.insertMany([
    {
      projectId: ecomProject._id,
      userId: pm1._id,
      action: 'PROJECT_CREATED',
      entityType: 'Project',
      entityId: ecomProject._id,
      newValue: { name: ecomProject.name, originalBudget: 48000 },
      details: 'Created E-commerce Application project',
      timestamp: daysFromNow(-45)
    },
    {
      projectId: ecomProject._id,
      userId: pm1._id,
      action: 'SCOPE_BASELINE_LOCKED',
      entityType: 'ScopeBaseline',
      entityId: ecomBaseline._id,
      newValue: { baselineVersion: 1, totalEstimatedEffort: 200, baselineBudget: 48000 },
      details: 'Locked immutable Scope Baseline v1 (7 requirements, 200 hrs)',
      timestamp: daysFromNow(-40)
    },
    {
      projectId: ecomProject._id,
      userId: pm1._id,
      action: 'CHANGE_REQUEST_APPROVED',
      entityType: 'ChangeRequest',
      newValue: { changeCode: 'CR-001', additionalEffort: 36, estimatedCost: 3060 },
      details: 'Approved CR-001 ("One-Click Apple Pay & Wallet Express Checkout")',
      timestamp: daysFromNow(-22)
    },
    {
      projectId: ecomProject._id,
      userId: pm1._id,
      action: 'CHANGE_REQUEST_REJECTED',
      entityType: 'ChangeRequest',
      newValue: { changeCode: 'CR-003', status: 'Rejected' },
      details: 'Rejected CR-003 ("AI Visual Similarity Outfit Recommender") — approved scope unchanged',
      timestamp: daysFromNow(-14)
    },
    {
      projectId: hospitalProject._id,
      userId: pm2._id,
      action: 'SCOPE_BASELINE_LOCKED',
      entityType: 'ScopeBaseline',
      entityId: hmsBaseline._id,
      newValue: { baselineVersion: 1, totalEstimatedEffort: 210, baselineBudget: 62000 },
      details: 'Locked immutable Scope Baseline v1 for Hospital Management System',
      timestamp: daysFromNow(-25)
    },
    {
      projectId: lmsProject._id,
      userId: pm1._id,
      action: 'SCOPE_BASELINE_LOCKED',
      entityType: 'ScopeBaseline',
      entityId: lmsBaseline._id,
      newValue: { baselineVersion: 1, totalEstimatedEffort: 160, baselineBudget: 38000 },
      details: 'Locked immutable Scope Baseline v1 for Online Learning Platform',
      timestamp: daysFromNow(-15)
    }
  ]);

  // 10. Notifications
  await Notification.insertMany([
    {
      userId: pm1._id,
      projectId: ecomProject._id,
      message: 'Developer Sofia Rodriguez reported a blocker on task "Redis TTL Stock Lock Worker".',
      type: 'TASK_BLOCKED',
      isRead: false
    },
    {
      userId: pm1._id,
      projectId: ecomProject._id,
      message: 'Arjun Patel submitted effort estimate (+14 hrs) for CR-005 ("SMS Carrier Webhook Alerts on Delivery").',
      type: 'CHANGE_ESTIMATED',
      isRead: false
    },
    {
      userId: pm1._id,
      projectId: lmsProject._id,
      message: 'New Change Request CR-009 ("SCORM 1.2 & xAPI Package Importer") submitted by David Kim.',
      type: 'CHANGE_SUBMITTED',
      isRead: false
    },
    {
      userId: client1._id,
      projectId: ecomProject._id,
      message: 'Your Change Request CR-001 ("One-Click Apple Pay & Wallet Express Checkout") was APPROVED.',
      type: 'CHANGE_APPROVED',
      isRead: true
    },
    {
      userId: dev1._id,
      projectId: ecomProject._id,
      message: 'You were assigned task "Apple Pay Domain Verification & Express Sheet" in E-commerce Application.',
      type: 'TASK_ASSIGNED',
      isRead: false
    }
  ]);

  console.log('ScopeGuard seed completed successfully.');
  console.log('Seeded: 8 users, 3 projects, 3 immutable baselines, 20 requirements, 10 change requests, 15 tasks.');
  await mongoose.connection.close();
}

seed().catch((err) => {
  console.error('Seed error:', err);
  process.exit(1);
});

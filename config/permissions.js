const ROLES = [
  'Super Admin',
  'Admin',
  'Manager',
  'Teacher',
  'Student',
  'Accountant',
  'Librarian',
  'Receptionist',
  'Peon',
  'Chowkidar',
  'Parent',
];

const ROLE_RANK = {
  'Super Admin': 100,
  Admin: 80,
  Manager: 60,
  Teacher: 40,
  Accountant: 40,
  Librarian: 40,
  Receptionist: 40,
  Peon: 20,
  Chowkidar: 20,
  Parent: 10,
  Student: 10,
};

const FEE_COLLECTOR_ROLES = ['Super Admin', 'Admin', 'Teacher', 'Manager'];

const getRoleRank = (role) => ROLE_RANK[role] || 0;

/**
 * Strict downward hierarchy check:
 * An actor can only create/manage users or role permissions strictly below their own role rank.
 */
const canManageRole = (actorRole, targetRole) => {
  if (!ROLES.includes(actorRole) || !ROLES.includes(targetRole)) return false;
  return getRoleRank(actorRole) > getRoleRank(targetRole);
};

const MODULES = [
  'dashboard',
  'users',
  'students',
  'teachers',
  'classes',
  'subjects',
  'attendance',
  'timetable',
  'fees',
  'exams',
  'library',
  'staff',
  'payroll',
  'complaints',
  'parents',
  'homework',
  'transport',
  'admissions',
  'notices',
  'inventory',
  'accounts',
  'events',
  'reports',
  'settings',
  'website',
  'audit',
];

const fullAccess = () =>
  MODULES.reduce((acc, mod) => {
    acc[mod] = { view: true, create: true, edit: true, delete: true };
    return acc;
  }, {});

const makePerms = (rules) => {
  const base = {};
  for (const mod of MODULES) {
    base[mod] = { view: false, create: false, edit: false, delete: false };
  }
  for (const [mod, actions] of Object.entries(rules)) {
    base[mod] = {
      view: Boolean(actions.view),
      create: Boolean(actions.create),
      edit: Boolean(actions.edit),
      delete: Boolean(actions.delete),
    };
  }
  return base;
};

const DEFAULT_ROLE_PERMISSIONS = {
  'Super Admin': fullAccess(),
  Admin: (() => {
    const p = fullAccess();
    // Settings is strictly Super Admin only
    p.settings = { view: false, create: false, edit: false, delete: false };
    return p;
  })(),
  Manager: makePerms({
    dashboard: { view: true },
    students: { view: true, create: true, edit: true },
    teachers: { view: true, edit: true },
    classes: { view: true, edit: true },
    subjects: { view: true },
    attendance: { view: true, create: true, edit: true },
    timetable: { view: true, create: true, edit: true },
    staff: { view: true, create: true, edit: true },
    complaints: { view: true, create: true, edit: true },
    notices: { view: true, create: true, edit: true },
    transport: { view: true, create: true, edit: true },
    inventory: { view: true, create: true, edit: true },
    events: { view: true, create: true, edit: true },
    admissions: { view: true, create: true, edit: true },
    reports: { view: true },
  }),
  Teacher: makePerms({
    dashboard: { view: true },
    students: { view: true },
    classes: { view: true },
    subjects: { view: true },
    attendance: { view: true, create: true, edit: true },
    timetable: { view: true },
    exams: { view: true, create: true, edit: true },
    homework: { view: true, create: true, edit: true, delete: true },
    fees: { view: true, create: true },
    library: { view: true },
    complaints: { view: true, create: true },
    notices: { view: true },
    events: { view: true },
    parents: { view: true, edit: true },
  }),
  Student: makePerms({
    dashboard: { view: true },
    attendance: { view: true },
    timetable: { view: true },
    fees: { view: true },
    exams: { view: true },
    homework: { view: true, create: true },
    library: { view: true },
    notices: { view: true },
    events: { view: true },
    complaints: { view: true, create: true },
    transport: { view: true },
  }),
  Accountant: makePerms({
    dashboard: { view: true },
    students: { view: true },
    fees: { view: true },
    payroll: { view: true, create: true, edit: true },
    accounts: { view: true, create: true, edit: true, delete: true },
    reports: { view: true },
    notices: { view: true },
  }),
  Librarian: makePerms({
    dashboard: { view: true },
    students: { view: true },
    teachers: { view: true },
    library: { view: true, create: true, edit: true, delete: true },
    reports: { view: true },
    notices: { view: true },
  }),
  Receptionist: makePerms({
    dashboard: { view: true },
    students: { view: true, create: true, edit: true },
    admissions: { view: true, create: true, edit: true },
    parents: { view: true, create: true, edit: true },
    notices: { view: true, create: true },
    events: { view: true },
    complaints: { view: true, create: true },
    fees: { view: true },
  }),
  Peon: makePerms({
    dashboard: { view: true },
    staff: { view: true, edit: true },
    attendance: { view: true },
    notices: { view: true },
    events: { view: true },
  }),
  Chowkidar: makePerms({
    dashboard: { view: true },
    staff: { view: true, edit: true },
    attendance: { view: true },
    notices: { view: true },
    complaints: { view: true, create: true },
  }),
  Parent: makePerms({
    dashboard: { view: true },
    parents: { view: true },
    students: { view: true },
    attendance: { view: true },
    timetable: { view: true },
    fees: { view: true },
    exams: { view: true },
    homework: { view: true },
    notices: { view: true },
    events: { view: true },
    complaints: { view: true, create: true },
    transport: { view: true },
  }),
};

module.exports = {
  ROLES,
  MODULES,
  ROLE_RANK,
  FEE_COLLECTOR_ROLES,
  getRoleRank,
  canManageRole,
  DEFAULT_ROLE_PERMISSIONS,
};

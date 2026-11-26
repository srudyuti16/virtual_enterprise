export type AppRoute =
  | 'DASHBOARD'
  | 'VIRTUAL_HQ'
  | 'ORGANIZATION'
  | 'EMPLOYEES'
  | 'TASKS'
  | 'COMMUNICATIONS'
  | 'REPORTS'
  | 'APPROVALS'
  | 'SETTINGS';

export interface RouteMeta {
  id: AppRoute;
  label: string;
  title: string;
  description: string;
  section: 'CORE' | 'OPERATIONS' | 'GOVERNANCE';
}

export const APP_ROUTES: Record<AppRoute, RouteMeta> = {
  DASHBOARD: {
    id: 'DASHBOARD',
    label: 'Dashboard',
    title: 'Executive Dashboard',
    description: 'Command center, workforce telemetry, project health, and AI operations.',
    section: 'CORE',
  },
  VIRTUAL_HQ: {
    id: 'VIRTUAL_HQ',
    label: 'Virtual Headquarters',
    title: 'Virtual Headquarters',
    description: 'Interactive 2D isometric office workspace and real-time agent simulation.',
    section: 'CORE',
  },
  ORGANIZATION: {
    id: 'ORGANIZATION',
    label: 'Organization',
    title: 'Organization & Strategy',
    description: 'Reporting hierarchy visualization and AI strategic enterprise blueprint.',
    section: 'CORE',
  },
  EMPLOYEES: {
    id: 'EMPLOYEES',
    label: 'AI Employees',
    title: 'AI Workforce Directory',
    description: 'Persistent AI employees, capability profiles, permissions, and cognitive memory.',
    section: 'CORE',
  },
  TASKS: {
    id: 'TASKS',
    label: 'Projects & Tasks',
    title: 'Projects & Tasks',
    description: 'Cross-functional initiatives, dependency execution board, and deliverables.',
    section: 'OPERATIONS',
  },
  APPROVALS: {
    id: 'APPROVALS',
    label: 'Approvals',
    title: 'Executive Approvals',
    description: 'Pending decisions, budget thresholds, and task deliverable sign-offs.',
    section: 'OPERATIONS',
  },
  COMMUNICATIONS: {
    id: 'COMMUNICATIONS',
    label: 'Communications',
    title: 'Enterprise Communications',
    description: 'Founder directives, department broadcast channels, and direct agent threads.',
    section: 'OPERATIONS',
  },
  REPORTS: {
    id: 'REPORTS',
    label: 'Reports',
    title: 'Analytics & Reports',
    description: 'Department performance, project delivery metrics, and exportable audit reports.',
    section: 'GOVERNANCE',
  },
  SETTINGS: {
    id: 'SETTINGS',
    label: 'Settings',
    title: 'Workspace Settings',
    description: 'Enterprise configuration, founder security profile, and system health.',
    section: 'GOVERNANCE',
  },
};

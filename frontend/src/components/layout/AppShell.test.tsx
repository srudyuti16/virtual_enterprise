import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AppShell } from './AppShell';
import { Enterprise, User } from '../../types/auth';
import { PendingApprovalItem } from '../../types/commandCenter';

const mockUser: User = {
  id: 'u-1',
  email: 'ceo@veos.ai',
  full_name: 'Elena Rostova',
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const mockBiz: Enterprise = {
  id: 'biz-1',
  owner_id: 'u-1',
  name: 'Apex Sound AI',
  slug: 'apex-sound-ai',
  industry: 'Audio AI',
  stage: 'MVP',
  goals: ['Launch model'],
  primary_currency: 'USD',
  global_budget_cap: 10000,
  current_burn: 1200,
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const mockApprovals: PendingApprovalItem[] = [
  {
    id: 'apr-1',
    approval_type: 'TASK_REVIEW',
    title: 'Approve Audio DSP Pipeline',
    description: 'Ready for review',
    priority: 'HIGH',
    requested_by: 'DSP-LEAD',
    proposed_payload: {},
    created_at: '2026-01-01T00:00:00Z',
  },
];

describe('AppShell Layout & Navigation', () => {
  it('renders sidebar links, breadcrumb, approval badge, and opens Command Palette', () => {
    const onNavigate = vi.fn();

    render(
      <AppShell
        activeRoute="DASHBOARD"
        onNavigate={onNavigate}
        businesses={[mockBiz]}
        activeBusiness={mockBiz}
        user={mockUser}
        pendingApprovals={mockApprovals}
        realtimeStatus="CONNECTED"
        agents={[]}
        tasks={[]}
        onSelectBusiness={vi.fn()}
        onOpenNewBusiness={vi.fn()}
        onOpenCreateTask={vi.fn()}
        onOpenGenerateAnalysis={vi.fn()}
        onOpenProfile={vi.fn()}
        onLogout={vi.fn()}
      >
        <div>Workspace Content</div>
      </AppShell>
    );

    // Core navigation items present
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Virtual Headquarters')).toBeInTheDocument();
    expect(screen.getByText('Organization')).toBeInTheDocument();
    expect(screen.getByText('AI Employees')).toBeInTheDocument();
    expect(screen.getByText('Projects & Tasks')).toBeInTheDocument();
    expect(screen.getByText('Communications')).toBeInTheDocument();
    expect(screen.getByText('Reports')).toBeInTheDocument();
    expect(screen.getByText('Approvals')).toBeInTheDocument();
    expect(screen.getByText('Settings')).toBeInTheDocument();

    // Workspace content & breadcrumb
    expect(screen.getByText('Workspace Content')).toBeInTheDocument();
    expect(screen.getByText('Executive Dashboard')).toBeInTheDocument();

    // Clicking sidebar link triggers route navigation
    fireEvent.click(screen.getByText('Reports'));
    expect(onNavigate).toHaveBeenCalledWith('REPORTS');

    // Open Command Palette via search bar trigger
    fireEvent.click(screen.getByText('Search or jump to...'));
    expect(
      screen.getByPlaceholderText('Search pages, AI employees, tasks, or quick commands...')
    ).toBeInTheDocument();
  });
});

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Button, Badge, EmptyState, ProgressBar, Tabs } from './index';
import { getAgentStatusMeta } from '../../utils/status';
import { Bot } from 'lucide-react';

describe('Design System Components', () => {
  it('renders Button variants and triggers click handlers', () => {
    const onClick = vi.fn();
    render(
      <Button variant="primary" onClick={onClick}>
        Create Task
      </Button>
    );
    const btn = screen.getByRole('button', { name: 'Create Task' });
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders EmptyState with primary CTA action', () => {
    const onCta = vi.fn();
    render(
      <EmptyState
        icon={<Bot className="w-5 h-5" />}
        title="No AI employees"
        description="Provision agents to begin."
        primaryAction={{ label: 'Generate Organization', onClick: onCta }}
      />
    );
    expect(screen.getByText('No AI employees')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Generate Organization' }));
    expect(onCta).toHaveBeenCalledTimes(1);
  });

  it('renders ProgressBar with clamped value label', () => {
    render(<ProgressBar value={75} label="Completion" showLabel />);
    expect(screen.getByText('Completion')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();
  });

  it('switches Tabs cleanly', () => {
    const onChange = vi.fn();
    render(
      <Tabs
        value="GRID"
        onChange={onChange}
        options={[
          { id: 'GRID', label: 'Grid' },
          { id: 'LIST', label: 'List', badge: 5 },
        ]}
      />
    );
    fireEvent.click(screen.getByText('List'));
    expect(onChange).toHaveBeenCalledWith('LIST');
  });

  it('maps agent statuses to green/gray/amber/red tones consistently', () => {
    expect(getAgentStatusMeta('ACTIVE').tone).toBe('success');
    expect(getAgentStatusMeta('EXECUTING_TOOL').tone).toBe('success');
    expect(getAgentStatusMeta('IDLE').tone).toBe('neutral');
    expect(getAgentStatusMeta('AWAITING_APPROVAL').tone).toBe('warning');
    expect(getAgentStatusMeta('PAUSED').tone).toBe('warning');
    expect(getAgentStatusMeta('BLOCKED').tone).toBe('danger');
    expect(getAgentStatusMeta('FAILED').tone).toBe('danger');
  });

  it('renders Badge label', () => {
    render(
      <Badge tone="indigo" dot>
        Active Stream
      </Badge>
    );
    expect(screen.getByText('Active Stream')).toBeInTheDocument();
  });
});

import React from 'react';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AdminConsole from './components/AdminConsole';

const ADMIN_USER = {
  _id: 'admin-1',
  fullName: 'Dr. Admin',
  role: 'admin',
  verificationStatus: 'verified'
};

function mockAdminFetch() {
  global.fetch = vi.fn(async (url) => {
    const u = String(url);
    if (u.includes('/api/admin/metrics')) {
      return {
        ok: true,
        json: async () => ({
          success: true,
          metrics: {
            totalStudents: 120,
            verifiedStudents: 96,
            verificationRate: 80,
            pendingVerifications: 2,
            pendingReports: 1
          }
        })
      };
    }
    if (u.includes('/api/admin/verifications')) {
      return {
        ok: true,
        json: async () => ({
          success: true,
          requests: [
            {
              _id: 'ver-1',
              documentType: 'UNILAG ID Card',
              fileName: 'id_1.png',
              documentUrl: '/uploads/id_1.png',
              status: 'pending',
              user: { fullName: 'Ada Obi', level: '300L', matricNumber: '190805001' }
            },
            {
              _id: 'ver-2',
              documentType: 'Course Form',
              fileName: 'form_2.pdf',
              documentUrl: '/uploads/form_2.pdf',
              status: 'pending',
              user: { fullName: 'Tunde Bello', level: '400L', matricNumber: '190805002' }
            }
          ]
        })
      };
    }
    if (u.includes('/api/admin/users')) {
      return {
        ok: true,
        json: async () => ({
          success: true,
          users: [
            {
              _id: 'stu-1',
              fullName: 'Ada Obi',
              matricNumber: '190805001',
              email: 'ada@unilag.edu.ng',
              level: '300L',
              department: 'CPH',
              role: 'student',
              verificationStatus: 'verified',
              isSuspended: false
            }
          ],
          pagination: { page: 1, totalPages: 1 }
        })
      };
    }
    if (u.includes('/api/support')) {
      return { ok: true, json: async () => ({ success: true, tickets: [] }) };
    }
    if (u.includes('/api/academic/sessions')) {
      return { ok: true, json: async () => ({ success: true, sessions: [] }) };
    }
    if (u.includes('/api/academic/courses')) {
      return { ok: true, json: async () => ({ success: true, courses: [] }) };
    }
    if (u.includes('/api/admin/audit-logs')) {
      return { ok: true, json: async () => ({ success: true, logs: [], pagination: { page: 1, totalPages: 1 } }) };
    }
    return { ok: true, json: async () => ({ success: true }) };
  });
}

describe('Decluttered AdminConsole UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows 4 primary tabs inline and puts secondary tools in the More menu with Escape close', async () => {
    mockAdminFetch();
    render(<AdminConsole token="live-token" currentUser={ADMIN_USER} />);

    await waitFor(() => {
      expect(screen.getByTestId('admin-tab-verifications')).toBeInTheDocument();
    });

    // Only 4 primary tabs inside the tablist
    const tablist = screen.getByRole('tablist', { name: /Admin sections/i });
    expect(within(tablist).getAllByRole('tab')).toHaveLength(4);
    expect(screen.queryByTestId('admin-tab-support')).not.toBeInTheDocument();
    expect(screen.queryByTestId('admin-tab-academic')).not.toBeInTheDocument();
    expect(screen.queryByTestId('admin-tab-broadcast')).not.toBeInTheDocument();
    expect(screen.queryByTestId('admin-tab-audit')).not.toBeInTheDocument();

    // Open More menu -> secondary tools appear
    const moreBtn = screen.getByTestId('admin-tools-menu-btn');
    fireEvent.click(moreBtn);
    expect(screen.getByTestId('admin-tab-support')).toBeInTheDocument();
    expect(screen.getByTestId('admin-tab-academic')).toBeInTheDocument();
    expect(screen.getByTestId('admin-tab-broadcast')).toBeInTheDocument();
    expect(screen.getByTestId('admin-tab-audit')).toBeInTheDocument();

    // Escape closes the menu
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('admin-tab-support')).not.toBeInTheDocument();

    // Selecting a tool activates it, closes the menu, and highlights the trigger label
    fireEvent.click(moreBtn);
    fireEvent.click(screen.getByTestId('admin-tab-support'));
    await waitFor(() => {
      expect(screen.getByTestId('support-tickets-empty')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('admin-tab-audit')).not.toBeInTheDocument();
    expect(moreBtn).toHaveTextContent('Support');
  });

  it('keeps Users filter drawer collapsed by default, shows active filter chips, and resets filters', async () => {
    mockAdminFetch();
    render(<AdminConsole token="live-token" currentUser={ADMIN_USER} />);

    fireEvent.click(screen.getByTestId('admin-tab-users'));
    await waitFor(() => {
      expect(screen.getByTestId('user-item-stu-1')).toBeInTheDocument();
    });

    // Filters collapsed by default
    expect(screen.queryByTestId('user-filter-level')).not.toBeInTheDocument();

    // Expand drawer and select two filters
    fireEvent.click(screen.getByTestId('user-filters-toggle'));
    fireEvent.change(screen.getByTestId('user-filter-level'), { target: { value: '300L' } });
    fireEvent.change(screen.getByTestId('user-filter-dept'), { target: { value: 'CPH' } });

    await waitFor(() => {
      expect(screen.getByTestId('user-filters-toggle')).toHaveTextContent('2');
    });

    // Collapse drawer -> active filter chips stay visible
    fireEvent.click(screen.getByTestId('user-filters-toggle'));
    const chips = screen.getByTestId('user-active-filter-chips');
    expect(chips).toHaveTextContent('Level: 300L');
    expect(chips).toHaveTextContent('Dept: CPH');

    // Clear all resets active count
    fireEvent.click(within(chips).getByText('Clear all'));
    await waitFor(() => {
      expect(screen.queryByTestId('user-active-filter-chips')).not.toBeInTheDocument();
    });
  });

  it('shows contextual bulk action bar on Verifications only when items are selected', async () => {
    mockAdminFetch();
    render(<AdminConsole token="live-token" currentUser={ADMIN_USER} />);

    await waitFor(() => {
      expect(screen.getByTestId('verification-item-ver-1')).toBeInTheDocument();
    });

    expect(screen.queryByTestId('bulk-approve-verifications-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('bulk-reject-verifications-btn')).not.toBeInTheDocument();

    // Select one row
    fireEvent.click(screen.getByLabelText('Select Ada Obi'));
    expect(screen.getByTestId('bulk-approve-verifications-btn')).toHaveTextContent('Approve Selected (1)');
    expect(screen.getByTestId('bulk-reject-verifications-btn')).toHaveTextContent('Reject Selected (1)');
  });

  it('renders numeric 0 KPIs and Analytics cleanly from live zeroed API responses without errors', async () => {
    global.fetch = vi.fn(async (url) => {
      const u = String(url);
      if (u.includes('/api/admin/metrics')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            metrics: {
              totalStudents: 0,
              verifiedStudents: 0,
              verificationRate: 0,
              pendingVerifications: 0,
              pendingReports: 0
            }
          })
        };
      }
      if (u.includes('/api/admin/verifications')) {
        return { ok: true, json: async () => ({ success: true, requests: [] }) };
      }
      if (u.includes('/api/analytics/summary')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            summary: {
              users: { total: 0, suspended: 0 },
              posts: { total: 0, views: 0 },
              materials: { total: 0, downloads: 0 },
              engagement: { comments: 0, likes: 0 },
              reports: { total: 0, byStatus: { pending: 0 } }
            }
          })
        };
      }
      if (u.includes('/api/analytics/timeseries')) {
        return { ok: true, json: async () => ({ success: true, points: [] }) };
      }
      return { ok: true, json: async () => ({ success: true }) };
    });

    render(<AdminConsole token="live-admin-token" currentUser={ADMIN_USER} />);

    await waitFor(() => {
      const banner = screen.getByTestId('admin-metrics-banner');
      expect(banner).toHaveTextContent('Total Students');
      expect(banner).toHaveTextContent('0 verified (0%)');
      expect(banner).toHaveTextContent('Pending Verifications');
      expect(banner).toHaveTextContent('Open Reports');
    });

    fireEvent.click(screen.getByTestId('admin-tab-analytics'));
    await waitFor(() => {
      const panel = screen.getByTestId('analytics-panel');
      expect(panel).toBeInTheDocument();
      expect(panel).toHaveTextContent('No time-series data available yet.');
    });
    expect(screen.queryByTestId('admin-error')).not.toBeInTheDocument();
  });
});

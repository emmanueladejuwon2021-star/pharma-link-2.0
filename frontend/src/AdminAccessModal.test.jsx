import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';
import AdminAccessModal from './components/AdminAccessModal';

describe('Secret 7-tap admin access', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    localStorage.clear();
    global.fetch = vi.fn((url) => {
      if (String(url).includes('/api/health')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({ status: 'ok' })
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({})
      });
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('opens Admin Console preview on the 7th tap of the PANS logo badge and offers Admin Sign-In', async () => {
    render(<App />);
    const badge = screen.getByTestId('logo-badge');

    for (let i = 0; i < 6; i += 1) {
      fireEvent.click(badge);
    }
    expect(screen.queryByTestId('admin-console')).not.toBeInTheDocument();

    fireEvent.click(badge);
    expect(screen.getByTestId('admin-console')).toBeInTheDocument();
    expect(screen.getByTestId('admin-preview-banner')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sign In as Admin/i }));
    expect(screen.getByTestId('admin-access-modal')).toBeInTheDocument();
  });

  it('rejects valid non-admin credentials from entering admin portal', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        success: true,
        token: 'student-token',
        user: { _id: 'u1', fullName: 'Student', role: 'student', verificationStatus: 'verified' }
      })
    });

    const onAdminAuthSuccess = vi.fn();
    const onClose = vi.fn();

    render(
      <AdminAccessModal
        isOpen={true}
        onClose={onClose}
        onAdminAuthSuccess={onAdminAuthSuccess}
      />
    );

    fireEvent.change(screen.getByLabelText(/Admin Email or Matric Number/i), {
      target: { value: 'student@live.unilag.edu.ng' }
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'password123' }
    });
    fireEvent.click(screen.getByTestId('admin-access-submit-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('admin-access-error')).toHaveTextContent(
        'This account does not have admin privileges.'
      );
    });
    expect(onAdminAuthSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('authenticates valid admin credentials and closes the modal', async () => {
    const adminUser = {
      _id: 'a1',
      fullName: 'PANS Admin',
      email: 'admin@unilag.edu.ng',
      role: 'admin',
      verificationStatus: 'verified'
    };
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        success: true,
        token: 'admin-token',
        user: adminUser
      })
    });

    const onAdminAuthSuccess = vi.fn();
    const onClose = vi.fn();

    render(
      <AdminAccessModal
        isOpen={true}
        onClose={onClose}
        onAdminAuthSuccess={onAdminAuthSuccess}
      />
    );

    fireEvent.change(screen.getByLabelText(/Admin Email or Matric Number/i), {
      target: { value: 'admin@unilag.edu.ng' }
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'strongpass123' }
    });
    fireEvent.click(screen.getByTestId('admin-access-submit-btn'));

    await waitFor(() => {
      expect(onAdminAuthSuccess).toHaveBeenCalledWith('admin-token', adminUser);
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('closes on Escape key press', () => {
    const onClose = vi.fn();
    render(
      <AdminAccessModal
        isOpen={true}
        onClose={onClose}
        onAdminAuthSuccess={vi.fn()}
      />
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});

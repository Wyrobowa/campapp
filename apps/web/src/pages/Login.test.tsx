import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { Login } from './Login';

const { signIn, resend } = vi.hoisted(() => ({ signIn: vi.fn(), resend: vi.fn() }));

vi.mock('../lib/auth-client', () => ({
  authClient: { signIn: { email: signIn }, sendVerificationEmail: resend },
}));
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));

async function openResend() {
  signIn.mockResolvedValue({ error: { code: 'EMAIL_NOT_VERIFIED' } });
  const { container } = render(<Login />);
  const form = container.querySelector('form');
  if (!form) throw new Error('No form');
  fireEvent.submit(form);
  fireEvent.click(await screen.findByRole('button', { name: /resend/i }));
}

describe('resending the verification email', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(cleanup);

  it('says it was sent when it was', async () => {
    resend.mockResolvedValue({ error: null });
    await openResend();
    expect(await screen.findByText(/verification email sent/i)).toBeTruthy();
    expect(resend).toHaveBeenCalledWith(
      expect.objectContaining({ callbackURL: `${window.location.origin}/login` })
    );
  });

  it('says so when it failed', async () => {
    resend.mockResolvedValue({ error: { status: 500 } });
    await openResend();
    expect((await screen.findByRole('alert')).textContent).toMatch(/couldn't send/i);
    expect(screen.queryByText(/verification email sent/i)).toBeNull();
  });
});

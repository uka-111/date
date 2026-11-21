import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, vi } from 'vitest';
import { App } from '../../rebuild/src/App';

const { auth } = vi.hoisted(() => ({
  auth: {
    listener: undefined as ((event: string, session: unknown) => void) | undefined,
    onAuthStateChange: vi.fn(),
    getSession: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    updateUser: vi.fn(),
    signOut: vi.fn(),
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
  },
}));

vi.mock('../lib/supabaseClient', () => ({
  getSupabaseBrowserRuntime: () => ({ client: { auth } }),
}));

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, '', '/');
  window.scrollTo = vi.fn();
  auth.listener = undefined;
  auth.onAuthStateChange.mockReset().mockImplementation((listener) => {
    auth.listener = listener;
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
  auth.getSession.mockReset().mockResolvedValue({ data: { session: null }, error: null });
  auth.resetPasswordForEmail.mockReset().mockResolvedValue({ data: {}, error: null });
  auth.updateUser.mockReset().mockResolvedValue({ data: {}, error: null });
  auth.signOut.mockReset().mockResolvedValue({ error: null });
  auth.signInWithPassword.mockReset().mockResolvedValue({ data: {}, error: null });
  auth.signUp.mockReset().mockResolvedValue({ data: {}, error: null });
});

it('sends a reset email and confirms the request without revealing whether the email is registered', async () => {
  const user = userEvent.setup();
  render(<App />);

  await user.click(screen.getByRole('button', { name: '忘记密码？' }));
  expect(screen.getByRole('heading', { name: '找回密码' })).toBeInTheDocument();
  await user.type(screen.getByLabelText('注册邮箱'), 'me@example.com');
  await user.click(screen.getByRole('button', { name: '发送重置邮件' }));

  await waitFor(() => expect(auth.resetPasswordForEmail).toHaveBeenCalledWith(
    'me@example.com',
    { redirectTo: `${window.location.origin}${window.location.pathname}` },
  ));
  expect(await screen.findByRole('status')).toHaveTextContent('如果这个邮箱已注册，重置邮件会很快送达');
});

it('shows the workspace shell immediately while a remembered session is being restored', () => {
  window.localStorage.setItem('quietly-kept-remember-login', 'true');
  auth.getSession.mockImplementation(() => new Promise(() => undefined));

  render(<App />);

  expect(screen.getByRole('heading', { name: '把时间留给我们' })).toBeInTheDocument();
  expect(screen.getByRole('main', { name: '共享空间' })).toHaveAttribute('aria-busy', 'true');
  expect(screen.queryByText('正在恢复共享空间...')).not.toBeInTheDocument();
  expect(auth.getSession).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('heading', { name: '欢迎回来' })).not.toBeInTheDocument();
});

it('remembers the session choice without storing the email or password', async () => {
  const user = userEvent.setup();
  auth.getSession.mockImplementation(() => new Promise(() => undefined));
  render(<App />);

  await user.type(screen.getByLabelText('邮箱'), 'me@example.com');
  await user.type(screen.getByLabelText('密码'), 'secret123');
  await user.click(screen.getByRole('checkbox', { name: '保持登录，下次自动进入' }));
  await user.click(screen.getByRole('button', { name: '登录' }));

  await waitFor(() => expect(auth.signInWithPassword).toHaveBeenCalledWith({
    email: 'me@example.com',
    password: 'secret123',
  }));
  expect(window.localStorage.getItem('quietly-kept-remember-login')).toBe('true');
  expect(window.localStorage.getItem('quietly-kept-remembered-email')).toBeNull();
  expect(Array.from({ length: window.localStorage.length }, (_, index) => window.localStorage.getItem(window.localStorage.key(index) ?? '')).join(' ')).not.toContain('secret123');
  expect(await screen.findByRole('heading', { name: '把时间留给我们' })).toBeInTheDocument();
});

it('returns to the login form and clears the marker when the remembered session is missing', async () => {
  window.localStorage.setItem('quietly-kept-remember-login', 'true');
  render(<App />);

  expect(await screen.findByRole('heading', { name: '欢迎回来' })).toBeInTheDocument();
  expect(window.localStorage.getItem('quietly-kept-remember-login')).toBeNull();
  expect(window.localStorage.getItem('quietly-kept-remembered-email')).toBeNull();
});

it('keeps password-recovery callbacks on the reset flow with remembered login enabled', async () => {
  window.localStorage.setItem('quietly-kept-remember-login', 'true');
  window.history.replaceState({}, '', '/?type=recovery');
  render(<App />);

  await waitFor(() => expect(auth.listener).toBeTypeOf('function'));
  auth.listener?.('PASSWORD_RECOVERY', { user: { id: 'user-1', email: 'me@example.com' } });

  expect(await screen.findByRole('heading', { name: '设置新密码' })).toBeInTheDocument();
  expect(auth.getSession).not.toHaveBeenCalled();
});

it('opens the new-password form when Supabase reports a password recovery session', async () => {
  render(<App />);

  await waitFor(() => expect(auth.listener).toBeTypeOf('function'));
  auth.listener?.('PASSWORD_RECOVERY', { user: { id: 'user-1', email: 'me@example.com' } });

  expect(await screen.findByRole('heading', { name: '设置新密码' })).toBeInTheDocument();
  expect(screen.getByLabelText('确认新密码')).toBeInTheDocument();
});

it('does not update a recovery password when the confirmation differs', async () => {
  const user = userEvent.setup();
  render(<App />);
  await waitFor(() => expect(auth.listener).toBeTypeOf('function'));
  auth.listener?.('PASSWORD_RECOVERY', { user: { id: 'user-1', email: 'me@example.com' } });

  await user.type(await screen.findByLabelText('新密码'), 'secret123');
  await user.type(screen.getByLabelText('确认新密码'), 'different123');
  await user.click(screen.getByRole('button', { name: '保存新密码' }));

  expect(auth.updateUser).not.toHaveBeenCalled();
  expect(await screen.findByRole('alert')).toHaveTextContent('两次输入的密码不一致');
});

it('updates a recovery password, clears the recovery session, and returns to login', async () => {
  const user = userEvent.setup();
  render(<App />);
  await waitFor(() => expect(auth.listener).toBeTypeOf('function'));
  auth.listener?.('PASSWORD_RECOVERY', { user: { id: 'user-1', email: 'me@example.com' } });

  await user.type(await screen.findByLabelText('新密码'), 'secret123');
  await user.type(screen.getByLabelText('确认新密码'), 'secret123');
  await user.click(screen.getByRole('button', { name: '保存新密码' }));

  await waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith({ password: 'secret123' }));
  expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(await screen.findByRole('heading', { name: '欢迎回来' })).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('密码已更新，请使用新密码登录');
});

it('does not report a password update failure if clearing the recovery session fails', async () => {
  const user = userEvent.setup();
  auth.signOut.mockResolvedValue({ error: new Error('sign out failed') });
  render(<App />);
  await waitFor(() => expect(auth.listener).toBeTypeOf('function'));
  auth.listener?.('PASSWORD_RECOVERY', { user: { id: 'user-1', email: 'me@example.com' } });

  await user.type(await screen.findByLabelText('新密码'), 'secret123');
  await user.type(screen.getByLabelText('确认新密码'), 'secret123');
  await user.click(screen.getByRole('button', { name: '保存新密码' }));

  expect(await screen.findByRole('status')).toHaveTextContent('密码已更新，但没有自动退出');
  expect(screen.getByRole('heading', { name: '欢迎回来' })).toBeInTheDocument();
});

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { tables } = vi.hoisted(() => {
  process.env.BETTER_AUTH_SECRET = 'test-only-secret-test-only-secret-test';
  process.env.BETTER_AUTH_URL = 'http://localhost:3000';
  process.env.FRONTEND_URL = 'http://localhost:5173';
  const tables: Record<string, Record<string, unknown>[]> = {
    user: [],
    session: [],
    account: [],
    verification: [],
  };
  return { tables };
});

vi.mock('./db/index.js', () => ({ db: {} }));
// The real auth settings, with the data kept in memory.
vi.mock('better-auth/adapters/drizzle', async () => {
  const { memoryAdapter } = await import('better-auth/adapters/memory');
  return { drizzleAdapter: () => memoryAdapter(tables) };
});

const { auth } = await import('./auth.js');

const credentials = { email: 'new@example.com', password: 'correct-horse-battery' };
const fetchMock = vi.fn<typeof fetch>();

function post(path: string, body: object) {
  return auth.handler(
    new Request(`http://localhost:3000/api/auth${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify(body),
    }),
  );
}

const callbackURL = 'http://localhost:5173/login';
const signUp = () => post('/sign-up/email', { name: 'New', ...credentials, callbackURL });

beforeEach(() => {
  for (const rows of Object.values(tables)) rows.length = 0;
  vi.stubEnv('RESEND_API_KEY', 'test-key');
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset().mockImplementation(async () => new Response('{}'));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('email verification', () => {
  it('sends one email on sign-up, and its link lets the user sign in', async () => {
    expect((await signUp()).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const mail = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string) as {
      to: string;
      html: string;
    };
    expect(mail.to).toBe(credentials.email);

    expect((await post('/sign-in/email', credentials)).status).toBe(403);

    const link = /href="([^"]+)"/.exec(mail.html)?.[1] ?? '';
    const opened = await auth.handler(new Request(link));
    expect(opened.status).toBe(302);
    expect(opened.headers.get('location')).toBe(callbackURL);

    expect((await post('/sign-in/email', credentials)).status).toBe(200);
  });

  it('logs a missing key', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    await signUp();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('RESEND_API_KEY is missing'));
  });

  it('logs a refused email, and resending reports the failure', async () => {
    fetchMock.mockImplementation(async () => new Response('domain not verified', { status: 403 }));
    expect((await signUp()).status).toBe(200);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('domain not verified'));

    const resend = () =>
      post('/send-verification-email', { email: credentials.email, callbackURL });
    expect((await resend()).status).toBeGreaterThanOrEqual(400);

    fetchMock.mockImplementation(async () => new Response('{}'));
    expect((await resend()).status).toBe(200);
  });
});

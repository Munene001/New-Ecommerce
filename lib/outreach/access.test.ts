import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getUser, query } = vi.hoisted(() => ({ getUser: vi.fn(), query: vi.fn() }));
vi.mock('@/lib/supabase-server', () => ({ createSupabaseServerClient: async () => ({ auth: { getUser } }) }));
vi.mock('@/lib/db', () => ({ default: { query } }));

import { verifyOutreachAccess } from './access';

const status = async () => {
  const access = await verifyOutreachAccess();
  return access.authorized ? 200 : access.response.status;
};

describe('verifyOutreachAccess', () => {
  beforeEach(() => {
    getUser.mockResolvedValue({ data: { user: { id: 'uid' } }, error: null });
  });

  it('refuses a visitor who is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    expect(await status()).toBe(401);
  });

  it.each([
    ['super_admin', null, 200],
    ['affiliate', 1, 200],
    ['affiliate', 0, 403],
    ['affiliate', null, 403],
    ['shop_owner', 1, 403],
    ['customer', null, 403],
  ])('%s with the switch at %s answers %i', async (role, can_access_outreach, expected) => {
    query.mockResolvedValue([[{ user_id: 7, role, can_access_outreach }]]);
    expect(await status()).toBe(expected);
  });

  it('refuses an account with no users row', async () => {
    query.mockResolvedValue([[]]);
    expect(await status()).toBe(403);
  });
});

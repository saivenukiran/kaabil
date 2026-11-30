/**
 * Family sign-in, built on Better Auth: email and password, sessions in cookies, and the
 * organization plugin for the care group (a person and their family, with roles). We do not write
 * our own password hashing, session or role code.
 *
 * What the family can do here comes from Better Auth's own endpoints under /api/auth
 * (docs/fsd/09-accounts-pairing-roles.md): list and end sessions, change the password, delete the
 * account, invite a family member by link, change roles, remove a member, leave or delete a group.
 */
import { and, eq, ne } from 'drizzle-orm';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { organization as organizationPlugin } from 'better-auth/plugins';
import { createAccessControl } from 'better-auth/plugins/access';
import { defaultStatements, ownerAc } from 'better-auth/plugins/organization/access';
import { schema } from '@kaabil/db';
import type { Db } from './types';

/**
 * The three family roles of docs/fsd/09. Only the owner manages people (invite, roles, remove,
 * delete the group). What a member or viewer may change in the care data is checked by our own
 * routes (care.ts, requireEditor): a viewer only reads.
 */
const ac = createAccessControl(defaultStatements);
export const ROLES = {
  owner: ownerAc,
  member: ac.newRole({ ac: ['read'] }),
  viewer: ac.newRole({}),
};
export const INVITE_TTL_S = 7 * 24 * 60 * 60;

const isOwner = (role: string) => role.split(',').includes('owner');

/**
 * Before an account is deleted: a group that is only the user's goes with it (its care data
 * cascades); a group shared with others must keep an owner, so the only owner is refused.
 */
async function beforeDeleteUser(db: Db, userId: string): Promise<void> {
  const { member, organization } = schema;
  const mine = await db.select({ org: member.organizationId, role: member.role }).from(member).where(eq(member.userId, userId));
  const alone: string[] = [];
  for (const m of mine) {
    const others = await db.select({ role: member.role }).from(member).where(and(eq(member.organizationId, m.org), ne(member.userId, userId)));
    if (others.length === 0) alone.push(m.org);
    else if (isOwner(m.role) && !others.some((o) => isOwner(o.role))) {
      throw new APIError('BAD_REQUEST', { code: 'LAST_OWNER', message: 'You are the only owner of a care group that others belong to. Make another member an owner first, or delete the group.' });
    }
  }
  for (const org of alone) await db.delete(organization).where(eq(organization.id, org));
}

export interface AuthOptions {
  db: Db;
  secret: string;
  baseUrl: string;
  trustedOrigins: string[];
  /** Better Auth's own rate limiter. Off in tests, on everywhere else. */
  rateLimit?: boolean;
}

export function createAuth(o: AuthOptions) {
  const secure = o.baseUrl.startsWith('https://');
  return betterAuth({
    appName: 'Kaabil',
    baseURL: o.baseUrl,
    secret: o.secret,
    trustedOrigins: [o.baseUrl, ...o.trustedOrigins],
    database: drizzleAdapter(o.db, {
      provider: 'pg',
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
        organization: schema.organization,
        member: schema.member,
        invitation: schema.invitation,
      },
    }),
    emailAndPassword: { enabled: true, minPasswordLength: 10, maxPasswordLength: 128, autoSignIn: true },
    // Its answer carries every session's secret token to the browser; GET /api/care/sessions lists them without.
    disabledPaths: ['/list-sessions'],
    user: { deleteUser: { enabled: true, beforeDelete: (u) => beforeDeleteUser(o.db, u.id) } },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    advanced: {
      useSecureCookies: secure,
      defaultCookieAttributes: { sameSite: 'lax', httpOnly: true, secure },
    },
    rateLimit: { enabled: o.rateLimit ?? true, window: 60, max: 100, customRules: { '/sign-in/email': { window: 60, max: 10 }, '/sign-up/email': { window: 60, max: 10 } } },
    plugins: [
      organizationPlugin({
        ac,
        roles: ROLES,
        // No email service yet: the owner copies the invite link and sends it themselves (the screen says so).
        invitationExpiresIn: INVITE_TTL_S,
        cancelPendingInvitationsOnReInvite: true,
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

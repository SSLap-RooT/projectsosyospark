import { LiveMapService } from '../mobile/map.service.js';
import type { Presence } from '../mobile/map-presence.js';
import { registerMember } from '../auth/test-register-member.js';
import { registerOperator } from '../auth/test-register-operator.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createHash, randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { createApiApp, type CreatedApi } from '../create-app.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `p11${Date.now().toString(36)}`;
const PDF = Buffer.from('%PDF-1.7\nphase 11 acceptance\n');
const HTML = Buffer.from('<html><body>x</body></html>');

type Agent = ReturnType<typeof request.agent>;
type SignedInUser = { agent: Agent; userId: string; username: string; email: string };
type OrganizationManage = {
  publicId: string;
  type: string;
  legalName: string;
  registrationNumber: string | null;
  status: string;
  profiles: Array<{
    publicId: string;
    slug: string;
    status: string;
    viewerRole: string | null;
    followerCount: number;
    followedByViewer: boolean;
    coverUrl: string | null;
  }>;
};
type OrganizationDocument = {
  publicId: string;
  documentType: string;
  mimeType: string;
  status: string;
  sha256: string;
};

let userCounter = 0;
let orgCounter = 0;

function nextId(prefix: string): string {
  userCounter += 1;
  const stable = `${prefix}${RUN_ID}${userCounter}`.replace(/[^a-zA-Z0-9]/g, '').slice(0, 14);
  return `${stable}${randomUUID().replace(/-/g, '').slice(0, 10)}`.toLowerCase();
}

function nextOrgName(prefix: string): string {
  orgCounter += 1;
  return `${prefix} ${RUN_ID} ${orgCounter}`;
}

function registerBody(prefix: string) {
  const username = nextId(prefix).toLowerCase();
  const email = `${username}@example.com`;
  return {
    email,
    password: 'ValidPass12',
    username,
    firstName: 'Phase',
    lastName: 'Eleven',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
  };
}

function pngImage(): Buffer {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWPgEpHjEpFjgFAABk4A8YCCZIUAAAAASUVORK5CYII=',
    'base64',
  );
}

describe('API organizations integration technical acceptance', () => {
  let created: CreatedApi;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;
  let kepezDistrictId: string;
  let izmirProvinceId: string;
  let konakDistrictId: string;

  beforeAll(async () => {
    const env = loadApiEnv({
      ...process.env,
      SESSION_COOKIE_SECURE: 'false',
      PASSWORD_ARGON2_MEMORY_KIB: '4096',
      PASSWORD_ARGON2_TIME_COST: '1',
      AUTH_RATE_LIMIT_REGISTER_IP_MAX: '1000',
      AUTH_RATE_LIMIT_LOGIN_IP_MAX: '1000',
      AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '1000',
      ORGANIZATION_DOCUMENT_MAX_BYTES: '2048',
    });
    created = await createApiApp(env);
    await created.app.init();
    await seedTurkiyeLocations(created.db);

    const rows = await created.db.sql<
      { province_id: string; province_slug: string; district_id: string; district_slug: string }[]
    >`
      select p.id as province_id, p.slug as province_slug, d.id as district_id, d.slug as district_slug
      from provinces p
      join districts d on d.province_id = p.id
      where (p.slug = 'antalya' and d.slug in ('muratpasa', 'kepez'))
         or (p.slug = 'izmir' and d.slug = 'konak')
    `;
    for (const row of rows) {
      if (row.province_slug === 'antalya') {
        antalyaProvinceId = row.province_id;
        if (row.district_slug === 'muratpasa') muratpasaDistrictId = row.district_id;
        if (row.district_slug === 'kepez') kepezDistrictId = row.district_id;
      }
      if (row.province_slug === 'izmir') {
        izmirProvinceId = row.province_id;
        konakDistrictId = row.district_id;
      }
    }
  });

  afterAll(async () => {
    await created.app.close();
    await created.db.close();
  });

  async function signedInAt(
    prefix: string,
    provinceId = antalyaProvinceId,
    districtId = muratpasaDistrictId,
  ): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody(prefix);
    const register = await registerMember(created, agent, body);
    expect(register.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId, districtId });
    expect(location.status).toBe(201);
    return {
      agent,
      userId: register.body.user.id as string,
      username: body.username,
      email: body.email,
    };
  }

  async function signedInWithoutLocation(prefix: string): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody(prefix);
    const register = await registerMember(created, agent, body);
    expect(register.status).toBe(200);
    return {
      agent,
      userId: register.body.user.id as string,
      username: body.username,
      email: body.email,
    };
  }

  async function makePlatformRole(params: {
    userId: string;
    role: 'super_admin' | 'province_admin' | 'district_admin';
    provinceId?: string | null;
    districtId?: string | null;
    active?: boolean;
    revoked?: boolean;
  }) {
    await created.db.sql`
      insert into platform_role_assignments (
        user_id, role, province_id, district_id, active, revoked_at
      )
      values (
        ${params.userId},
        ${params.role},
        ${params.provinceId ?? null},
        ${params.districtId ?? null},
        ${params.revoked ? false : (params.active ?? true)},
        ${params.revoked ? '2026-01-01T00:00:00.000Z' : null}
      )
    `;
  }

  async function createOrganization(
    owner: SignedInUser,
    params: Partial<{
      type: 'business' | 'municipality' | 'university' | 'institution';
      provinceId: string;
      districtId: string;
      displayName: string;
      businessHandle: string;
    }> = {},
  ): Promise<OrganizationManage> {
    const displayName = params.displayName ?? nextOrgName('Organization');
    const response = await owner.agent
      .post('/api/v1/organizations')
      .set('Origin', ORIGIN)
      .send({
        type: params.type ?? 'business',
        ...((params.type ?? 'business') === 'business'
          ? {
              mapLocation:
                params.districtId === konakDistrictId
                  ? { latitude: 38.418, longitude: 27.13, confirmed: true }
                  : { latitude: 36.884, longitude: 30.72, confirmed: true },
            }
          : {}),
        businessHandle: params.businessHandle,
        legalName: `${displayName} Legal`,
        registrationNumber: `REG-${RUN_ID}-${orgCounter}`,
        taxNumber: `99${orgCounter}00`,
        displayName,
        description: `${displayName} public description`,
        provinceId: params.provinceId ?? antalyaProvinceId,
        districtId: params.districtId ?? muratpasaDistrictId,
      });
    expect(response.status).toBe(201);
    expect(response.headers['cache-control']).toContain('no-store');
    expect(response.body.organization.status).toBe('draft');
    return response.body.organization as OrganizationManage;
  }

  async function uploadDocument(
    actor: SignedInUser,
    publicId: string,
    documentType = 'tax_certificate',
    buffer: Buffer<ArrayBufferLike> = PDF,
    contentType = 'application/pdf',
    profilePublicId?: string,
  ): Promise<OrganizationDocument> {
    const response = await actor.agent
      .post(`/api/v1/organizations/${publicId}/documents`)
      .query({ documentType, ...(profilePublicId ? { profilePublicId } : {}) })
      .set('Origin', ORIGIN)
      .set('Content-Type', contentType)
      .send(buffer);
    expect(response.status).toBe(201);
    expect(response.headers['cache-control']).toContain('no-store');
    const documents = response.body.documents as OrganizationDocument[];
    return documents[0]!;
  }

  async function documentRows(publicId: string) {
    return created.db.sql<
      Array<{
        public_id: string;
        document_type: string;
        status: string;
        storage_key: string;
        reviewed_by_user_id: string | null;
        rejection_reason: string | null;
      }>
    >`
      select od.public_id, od.document_type, od.status, od.storage_key,
        od.reviewed_by_user_id, od.rejection_reason
      from organization_documents od
      join organizations o on o.id = od.organization_id
      where o.public_id = ${publicId}
      order by od.created_at desc
    `;
  }

  async function acceptDocument(
    admin: SignedInUser,
    documentPublicId: string,
  ): Promise<OrganizationDocument> {
    const response = await admin.agent
      .post(`/api/v1/admin/organization-documents/${documentPublicId}/accept`)
      .set('Origin', ORIGIN)
      .send({});
    expect(response.status).toBe(201);
    expect(response.headers['cache-control']).toContain('no-store');
    return response.body.document as OrganizationDocument;
  }

  async function submit(owner: SignedInUser, publicId: string): Promise<OrganizationManage> {
    const response = await owner.agent
      .post(`/api/v1/organizations/${publicId}/submit`)
      .set('Origin', ORIGIN);
    expect(response.status).toBe(201);
    return response.body.organization as OrganizationManage;
  }

  async function approveOrganization(
    admin: SignedInUser,
    publicId: string,
  ): Promise<OrganizationManage> {
    const response = await admin.agent
      .post(`/api/v1/admin/organizations/${publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(response.status).toBe(201);
    expect(response.headers['cache-control']).toContain('no-store');
    return response.body.organization as OrganizationManage;
  }

  async function createActiveOrganization(
    owner: SignedInUser,
    admin: SignedInUser,
  ): Promise<OrganizationManage> {
    const org = await createOrganization(owner);
    const doc = await uploadDocument(owner, org.publicId);
    await submit(owner, org.publicId);
    await acceptDocument(admin, doc.publicId);
    return approveOrganization(admin, org.publicId);
  }

  async function invite(
    owner: SignedInUser,
    publicId: string,
    email: string,
    role: 'admin' | 'staff',
  ) {
    const response = await owner.agent
      .post(`/api/v1/organizations/${publicId}/invitations`)
      .set('Origin', ORIGIN)
      .send({ email, role });
    expect(response.status).toBe(201);
    const invitation = response.body.invitations[0]!;
    const token = new URL(`http://example.test${invitation.developmentAcceptUrl}`).searchParams.get(
      'token',
    );
    expect(token).toBeTruthy();
    return { invitation, token: token! };
  }

  it('lists whole active organizations within decision scope and supports suspend/close', async () => {
    const admin = await signedInAt('activeadmin');
    await makePlatformRole({
      userId: admin.userId,
      role: 'province_admin',
      provinceId: antalyaProvinceId,
    });
    const districtAdmin = await signedInAt('activedistrict');
    await makePlatformRole({
      userId: districtAdmin.userId,
      role: 'district_admin',
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
    });
    const owner = await signedInAt('activeowner');
    const first = await createOrganization(owner);
    const branch = await owner.agent
      .post(`/api/v1/organizations/${first.publicId}/profiles`)
      .set('Origin', ORIGIN)
      .send({
        displayName: nextOrgName('Active branch'),
        mapLocation: { latitude: 36.94, longitude: 30.71, confirmed: true },
        provinceId: antalyaProvinceId,
        districtId: kepezDistrictId,
      });
    expect(branch.status).toBe(201);
    const doc = await uploadDocument(owner, first.publicId);
    await submit(owner, first.publicId);
    await acceptDocument(admin, doc.publicId);
    await approveOrganization(admin, first.publicId);
    const secondOwner = await signedInAt('activesecond');
    const second = await createActiveOrganization(secondOwner, admin);
    const draft = await createOrganization(await signedInAt('activedraft'));
    const institutionOwner = await signedInAt('activeinstitution');
    const institution = await createOrganization(institutionOwner, { type: 'institution' });
    const institutionDoc = await uploadDocument(
      institutionOwner,
      institution.publicId,
      'official_authorization',
    );
    await submit(institutionOwner, institution.publicId);
    await acceptDocument(admin, institutionDoc.publicId);
    await approveOrganization(admin, institution.publicId);

    const seen: OrganizationManage[] = [];
    let cursor: string | null = null;
    do {
      const page = await admin.agent
        .get('/api/v1/admin/organizations/active')
        .query({ type: 'business', limit: 1, ...(cursor ? { cursor } : {}) });
      expect(page.status).toBe(200);
      expect(page.headers['cache-control']).toContain('no-store');
      expect(page.body.organizations.length).toBeLessThanOrEqual(1);
      seen.push(...page.body.organizations);
      cursor = page.body.nextCursor;
      expect(seen.length).toBeLessThan(100);
    } while (cursor);
    const ids = seen.map((org) => org.publicId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual([...ids].sort().reverse());
    expect(ids).toEqual(expect.arrayContaining([first.publicId, second.publicId]));
    expect(ids).not.toContain(draft.publicId);
    expect(ids).not.toContain(institution.publicId);
    expect(seen.find((org) => org.publicId === first.publicId)?.profiles).toHaveLength(2);

    const districtList = await districtAdmin.agent
      .get('/api/v1/admin/organizations/active')
      .query({ limit: 50 });
    expect(districtList.status).toBe(200);
    expect(
      districtList.body.organizations.map((org: OrganizationManage) => org.publicId),
    ).not.toContain(first.publicId);
    expect(
      districtList.body.organizations.map((org: OrganizationManage) => org.publicId),
    ).toContain(second.publicId);
    const forbidden = await districtAdmin.agent
      .post(`/api/v1/admin/organizations/${first.publicId}/suspend`)
      .set('Origin', ORIGIN)
      .send({ reason: 'Outside scope' });
    expect(forbidden.status).toBe(404);
    const memberList = await owner.agent.get('/api/v1/admin/organizations/active');
    expect(memberList.body.organizations).toEqual([]);
    const outsider = await signedInAt('activeoutside', izmirProvinceId, konakDistrictId);
    await makePlatformRole({
      userId: outsider.userId,
      role: 'province_admin',
      provinceId: izmirProvinceId,
    });
    const outsideList = await outsider.agent.get('/api/v1/admin/organizations/active');
    expect(
      outsideList.body.organizations.map((org: OrganizationManage) => org.publicId),
    ).not.toContain(first.publicId);

    for (const [org, action, status] of [
      [first, 'suspend', 'suspended'],
      [second, 'close', 'closed'],
    ] as const) {
      const decision = await admin.agent
        .post(`/api/v1/admin/organizations/${org.publicId}/${action}`)
        .set('Origin', ORIGIN)
        .send({ reason: 'Administrative review' });
      expect(decision.status).toBe(201);
      expect(decision.body.organization.status).toBe(status);
      expect(
        decision.body.organization.profiles.every(
          (profile: { status: string }) => profile.status === status,
        ),
      ).toBe(true);
    }
    const after = await admin.agent.get('/api/v1/admin/organizations/active').query({ limit: 50 });
    expect(after.status).toBe(200);
    const afterIds = after.body.organizations.map((org: OrganizationManage) => org.publicId);
    expect(afterIds).not.toContain(first.publicId);
    expect(afterIds).not.toContain(second.publicId);
  });

  it('resumes the saved draft and submits the organization and all profiles atomically into the admin queue', async () => {
    const owner = await signedInAt('resumable');
    const reviewer = await signedInAt('resumereview');
    await makePlatformRole({ userId: reviewer.userId, role: 'super_admin' });
    const org = await createOrganization(owner);
    const profileId = org.profiles[0]!.publicId;
    const path = `/api/v1/organizations/${org.publicId}`;
    const saved = await owner.agent
      .patch(`${path}/profiles/${profileId}`)
      .set('Origin', ORIGIN)
      .send({ addressText: 'Saved application address 42', publicPhone: '+905551112233' });
    expect(saved.status).toBe(200);
    const resumed = await owner.agent.get(`${path}/manage`);
    expect(resumed.status).toBe(200);
    expect(resumed.body.organization).toMatchObject({ publicId: org.publicId, status: 'draft' });
    expect(resumed.body.organization.profiles[0].addressText).toBe('Saved application address 42');
    await uploadDocument(owner, org.publicId, 'tax_certificate');
    const [stored] = await created.db.sql<
      { id: string }[]
    >`select id from organizations where public_id = ${org.publicId}`;
    const trigger = `submit_failure_${RUN_ID}`;
    await created.db.sql.unsafe(
      `create function ${trigger}() returns trigger language plpgsql as $$ begin if NEW.organization_id = '${stored!.id}'::uuid and NEW.status = 'pending_approval' then raise exception 'TEST_SUBMISSION_ROLLBACK'; end if; return NEW; end; $$`,
    );
    await created.db.sql.unsafe(
      `create trigger ${trigger} before update on organization_profiles for each row execute function ${trigger}()`,
    );
    try {
      expect((await owner.agent.post(`${path}/submit`).set('Origin', ORIGIN)).status).toBe(500);
      const unchanged = await owner.agent.get(`${path}/manage`);
      expect(unchanged.body.organization.status).toBe('draft');
      expect(
        unchanged.body.organization.profiles.every(
          (profile: { status: string }) => profile.status === 'draft',
        ),
      ).toBe(true);
    } finally {
      await created.db.sql.unsafe(`drop trigger ${trigger} on organization_profiles`);
      await created.db.sql.unsafe(`drop function ${trigger}()`);
    }
    const submitted = await submit(owner, org.publicId);
    expect(submitted.status).toBe('pending_approval');
    expect(submitted.profiles.every((profile) => profile.status === 'pending_approval')).toBe(true);
    const queue = await reviewer.agent
      .get('/api/v1/admin/organizations/pending')
      .query({ limit: 50, type: 'business' });
    expect(queue.status).toBe(200);
    expect(queue.body.organizations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ publicId: org.publicId, status: 'pending_approval' }),
      ]),
    );
    const history = await created.db.sql<{ count: number; timestamps: number }[]>`
      select count(*)::int as count, count(distinct created_at)::int as timestamps from organization_status_history
      where (organization_id = ${stored!.id} or profile_id in (select id from organization_profiles where organization_id = ${stored!.id})) and to_status = 'pending_approval'
    `;
    expect(history[0]).toMatchObject({ count: org.profiles.length + 1, timestamps: 1 });
  });

  it('1-18. enforces application state transitions, required documents, body claims and history', async () => {
    const owner = await signedInAt('owner');
    const admin = await signedInAt('super');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });

    const forgedCreate = await owner.agent
      .post('/api/v1/organizations')
      .set('Origin', ORIGIN)
      .send({
        type: 'business',
        legalName: `${nextOrgName('Forged')} Legal`,
        registrationNumber: `REG-${RUN_ID}-forged`,
        taxNumber: '990000',
        displayName: nextOrgName('Forged'),
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
        status: 'active',
        ownerUserId: randomUUID(),
        storageKey: 'organization-documents/forged/key.pdf',
      });
    expect(forgedCreate.status).toBe(400);

    const org = await createOrganization(owner);
    const stored = await created.db.sql<
      { status: string; owner_user_id: string; tax_number_hash: string | null }[]
    >`
      select status, owner_user_id, tax_number_hash from organizations where public_id = ${org.publicId}
    `;
    expect(stored[0]).toMatchObject({ status: 'draft', owner_user_id: owner.userId });
    expect(stored[0]?.tax_number_hash).toMatch(/^[a-f0-9]{64}$/);

    const draftApprove = await admin.agent
      .post(`/api/v1/admin/organizations/${org.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(draftApprove.status).toBe(404);

    const missingRequired = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/submit`)
      .set('Origin', ORIGIN);
    expect(missingRequired.status).toBe(400);
    expect(missingRequired.body.code).toBe('ORGANIZATION_REQUIRED_DOCUMENT_MISSING');

    await uploadDocument(owner, org.publicId, 'registration_document');
    const stillMissingRequired = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/submit`)
      .set('Origin', ORIGIN);
    expect(stillMissingRequired.status).toBe(400);

    const required = await uploadDocument(owner, org.publicId, 'tax_certificate');
    const pending = await submit(owner, org.publicId);
    expect(pending.status).toBe('pending_approval');
    expect(pending.profiles.every((profile) => profile.status === 'pending_approval')).toBe(true);

    const unacceptedApprove = await admin.agent
      .post(`/api/v1/admin/organizations/${org.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(unacceptedApprove.status).toBe(400);
    expect(unacceptedApprove.body.code).toBe('ORGANIZATION_REQUIRED_DOCUMENT_NOT_ACCEPTED');

    // Onay, kabul edilmiş bir zorunlu belgeye bağlı olduğu için yöneticinin
    // belgeleri listeleyebildiği bir uç şarttır; aksi hâlde onay hiç tamamlanamaz.
    const adminDocuments = await admin.agent.get(
      `/api/v1/admin/organizations/${org.publicId}/documents`,
    );
    expect(adminDocuments.status).toBe(200);
    // Yüklenen bütün belgeler listelenir; zorunlu olan henüz kabul edilmemiştir.
    const listedRequired = adminDocuments.body.documents.find(
      (document: { publicId: string }) => document.publicId === required.publicId,
    );
    expect(listedRequired).toMatchObject({ documentType: 'tax_certificate', status: 'pending' });

    // Yönetici ucu kuruluş sahibine açılmaz; yetki arka uçta uygulanır.
    const ownerDocuments = await owner.agent.get(
      `/api/v1/admin/organizations/${org.publicId}/documents`,
    );
    expect(ownerDocuments.status).toBe(404);

    await acceptDocument(admin, required.publicId);
    const active = await approveOrganization(admin, org.publicId);
    expect(active.status).toBe('active');
    const rejectActive = await admin.agent
      .post(`/api/v1/admin/organizations/${org.publicId}/reject`)
      .set('Origin', ORIGIN)
      .send({ reason: 'late reject attempt' });
    expect(rejectActive.status).toBe(404);

    const suspended = await admin.agent
      .post(`/api/v1/admin/organizations/${org.publicId}/suspend`)
      .set('Origin', ORIGIN)
      .send({ reason: 'policy' });
    expect(suspended.status).toBe(201);
    expect(suspended.body.organization.status).toBe('suspended');
    const closedFromSuspended = await admin.agent
      .post(`/api/v1/admin/organizations/${org.publicId}/close`)
      .set('Origin', ORIGIN)
      .send({});
    expect(closedFromSuspended.status).toBe(404);

    const closeTarget = await createActiveOrganization(await signedInAt('closeowner'), admin);
    const closed = await admin.agent
      .post(`/api/v1/admin/organizations/${closeTarget.publicId}/close`)
      .set('Origin', ORIGIN)
      .send({ reason: 'closed' });
    expect(closed.status).toBe(201);
    expect(closed.body.organization.status).toBe('closed');

    for (const type of ['municipality', 'university', 'institution'] as const) {
      const typedOwner = await signedInAt(`typed${type}`);
      const typed = await createOrganization(typedOwner, { type });
      await uploadDocument(typedOwner, typed.publicId, 'tax_certificate');
      const response = await typedOwner.agent
        .post(`/api/v1/organizations/${typed.publicId}/submit`)
        .set('Origin', ORIGIN);
      expect(response.status).toBe(400);
      await uploadDocument(typedOwner, typed.publicId, 'official_authorization');
      const ok = await typedOwner.agent
        .post(`/api/v1/organizations/${typed.publicId}/submit`)
        .set('Origin', ORIGIN);
      expect(ok.status).toBe(201);
    }

    const history = await created.db.sql<{ to_status: string; reason: string | null }[]>`
      select to_status, reason
      from organization_status_history h
      join organizations o on o.id = h.organization_id
      where o.public_id = ${org.publicId}
      order by h.created_at asc
    `;
    expect(history.map((row) => row.to_status)).toEqual([
      'draft',
      'pending_approval',
      'active',
      'suspended',
    ]);
  });

  it('reserves business handles, binds them on approval and keeps all public addresses on the same profile', async () => {
    const owner = await signedInAt('handleowner');
    const other = await signedInAt('otherowner');
    const viewer = await signedInAt('handleviewer');
    const admin = await signedInAt('handleadmin');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const name = nextId('kahve');
    const org = await createOrganization(owner, { businessHandle: '@' + name.toUpperCase() });
    const profile = org.profiles[0]!;
    expect(profile.slug).toBe(name);
    const current = async (member: SignedInUser) =>
      (await member.agent.get('/api/v1/auth/session')).body.user.profile.username;
    expect(await current(owner)).toBe(owner.username);
    const patch = (account: SignedInUser, target: OrganizationManage, businessHandle: string) =>
      account.agent
        .patch(`/api/v1/organizations/${target.publicId}/profiles/${target.profiles[0]!.publicId}`)
        .set('Origin', ORIGIN)
        .send({ businessHandle, displayName: 'Ada Kahve' });
    const doc = await uploadDocument(owner, org.publicId);
    await submit(owner, org.publicId);
    await acceptDocument(admin, doc.publicId);
    await approveOrganization(admin, org.publicId);
    expect(await current(owner)).toBe(name);
    const alt = await createActiveOrganization(other, admin);
    expect((await patch(other, org, nextId('foreign'))).status).toBe(404);
    expect((await patch(owner, org, 'İşletme')).status).toBe(400);
    expect((await patch(owner, org, viewer.username)).status).toBe(409);
    const middle = nextId('orta');
    const latest = nextId('son');
    expect((await patch(owner, org, middle)).status).toBe(200);
    expect((await patch(owner, org, latest)).status).toBe(200);
    expect(await current(owner)).toBe(latest);
    for (const address of [name, middle, latest]) {
      const response = await viewer.agent.get('/api/v1/organizations/' + address);
      expect(response.body.organization).toMatchObject({
        publicId: profile.publicId,
        slug: latest,
      });
      const preview = await viewer.agent.get('/api/v1/public/organizations/' + address);
      expect(preview.body.organization?.slug).toBe(latest);
      expect((await patch(other, alt, address)).body.code).toBe('USERNAME_TAKEN');
      expect(await current(other)).toBe(other.username);
    }
    expect(
      (await viewer.agent.post('/api/v1/organizations/' + name + '/follow').set('Origin', ORIGIN))
        .status,
    ).toBe(201);
    expect((await patch(owner, org, name)).status).toBe(200);
    expect(
      (await viewer.agent.get('/api/v1/organizations/' + latest)).body.organization
        .followedByViewer,
    ).toBe(true);
    const race = nextId('race');
    const results = await Promise.all([patch(owner, org, race), patch(other, alt, race)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('registers the same business handle on the account and address and rejects a duplicate', async () => {
    const handle = nextId('biz');
    const account = request.agent(created.app.getHttpServer());
    const payload = {
      email: handle + '@example.com',
      password: 'ValidPass12',
      legalName: 'Kahve Dünyası',
      mapLocation: { latitude: 36.884, longitude: 30.72, confirmed: true },
      addressText: 'Antalya Test Sokak',
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
      termsAccepted: true,
      privacyAccepted: true,
      businessHandle: '@' + handle.toUpperCase(),
    };
    const registered = await registerOperator(created, account, 'business', payload);
    expect(registered.body.user.profile.username).toBe(handle);
    const managed = await account.get(
      '/api/v1/organizations/' + registered.body.user.managedOrganization.publicId + '/manage',
    );
    expect(managed.body.organization.profiles[0].slug).toBe(handle);
    const duplicate = await request(created.app.getHttpServer())
      .post('/api/v1/auth/register/business')
      .set('Origin', ORIGIN)
      .send({ ...payload, phone: '+905551112233', email: 'second' + handle + '@example.com' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('USERNAME_TAKEN');
  });

  it('promotes the member owner to the operator account kind on approval', async () => {
    const owner = await signedInAt('promoteowner');
    const admin = await signedInAt('promoteadm');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });

    // Başvurudan önce hesap üyedir ve yönetilen kuruluşu yoktur.
    const before = await owner.agent.get('/api/v1/auth/session').set('Origin', ORIGIN);
    expect(before.body.user.accountKind).toBe('member');
    expect(before.body.user.managedOrganization).toBeNull();

    const org = await createOrganization(owner);
    const doc = await uploadDocument(owner, org.publicId);
    await submit(owner, org.publicId);
    await acceptDocument(admin, doc.publicId);

    // Askıya alma türü korumalı: onay öncesi hâlâ üye.
    const pending = await owner.agent.get('/api/v1/auth/session').set('Origin', ORIGIN);
    expect(pending.body.user.accountKind).toBe('member');

    await approveOrganization(admin, org.publicId);

    // Onay, sahibi işletme hesabına yükseltir ve oturum yönetilen kuruluşu taşır;
    // böylece üye, işletme hesabı sahibiyle aynı panele düşer.
    const after = await owner.agent.get('/api/v1/auth/session').set('Origin', ORIGIN);
    expect(after.status).toBe(200);
    expect(after.body.user.accountKind).toBe('business');
    expect(after.body.user.managedOrganization?.publicId).toBe(org.publicId);
    expect(after.body.user.managedOrganization?.status).toBe('active');

    // Askıya alma türü geri düşürmez.
    const suspended = await admin.agent
      .post(`/api/v1/admin/organizations/${org.publicId}/suspend`)
      .set('Origin', ORIGIN)
      .send({ reason: 'policy' });
    expect(suspended.status).toBe(201);
    const afterSuspend = await owner.agent.get('/api/v1/auth/session').set('Origin', ORIGIN);
    expect(afterSuspend.body.user.accountKind).toBe('business');
  });

  it('maps a municipality owner onto the institution account kind on approval', async () => {
    const owner = await signedInAt('promotemuni');
    const admin = await signedInAt('promotemuniadm');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });

    const org = await createOrganization(owner, { type: 'municipality' });
    const doc = await uploadDocument(owner, org.publicId, 'official_authorization');
    await submit(owner, org.publicId);
    await acceptDocument(admin, doc.publicId);
    await approveOrganization(admin, org.publicId);

    // Belediye türü hesap türünde kurum karşılığına eşlenir; paneli kurum panelidir.
    const after = await owner.agent.get('/api/v1/auth/session').set('Origin', ORIGIN);
    expect(after.body.user.accountKind).toBe('institution');
    expect(after.body.user.managedOrganization?.type).toBe('municipality');
  });

  it('19-30. enforces platform admin scope and rejects scope/body bypass', async () => {
    const provinceAdmin = await signedInAt('provinceadmin');
    const districtAdmin = await signedInAt('districtadmin');
    const wrongDistrictAdmin = await signedInAt(
      'wrongdistrict',
      antalyaProvinceId,
      kepezDistrictId,
    );
    const revokedAdmin = await signedInAt('revokedadmin');
    const standard = await signedInAt('standard');
    await makePlatformRole({
      userId: provinceAdmin.userId,
      role: 'province_admin',
      provinceId: antalyaProvinceId,
    });
    await makePlatformRole({
      userId: districtAdmin.userId,
      role: 'district_admin',
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
    });
    await makePlatformRole({
      userId: wrongDistrictAdmin.userId,
      role: 'district_admin',
      provinceId: antalyaProvinceId,
      districtId: kepezDistrictId,
    });
    await makePlatformRole({ userId: revokedAdmin.userId, role: 'super_admin', revoked: true });

    const owner = await signedInAt('scopedowner');
    const org = await createOrganization(owner);
    const doc = await uploadDocument(owner, org.publicId);
    await submit(owner, org.publicId);

    const standardReview = await standard.agent
      .post(`/api/v1/admin/organization-documents/${doc.publicId}/accept`)
      .set('Origin', ORIGIN)
      .send({});
    expect(standardReview.status).toBe(404);
    const wrongReview = await wrongDistrictAdmin.agent
      .post(`/api/v1/admin/organization-documents/${doc.publicId}/accept`)
      .set('Origin', ORIGIN)
      .send({});
    expect(wrongReview.status).toBe(404);
    const revokedReview = await revokedAdmin.agent
      .post(`/api/v1/admin/organization-documents/${doc.publicId}/accept`)
      .set('Origin', ORIGIN)
      .send({});
    expect(revokedReview.status).toBe(404);

    await acceptDocument(districtAdmin, doc.publicId);
    const forgedScope = await wrongDistrictAdmin.agent
      .post(`/api/v1/admin/organizations/${org.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: muratpasaDistrictId });
    expect(forgedScope.status).toBe(400);
    await approveOrganization(provinceAdmin, org.publicId);

    const izmirOwner = await signedInAt('izmirowner', izmirProvinceId, konakDistrictId);
    const izmirOrg = await createOrganization(izmirOwner, {
      provinceId: izmirProvinceId,
      districtId: konakDistrictId,
    });
    const izmirDoc = await uploadDocument(izmirOwner, izmirOrg.publicId);
    await submit(izmirOwner, izmirOrg.publicId);
    const crossProvince = await provinceAdmin.agent
      .post(`/api/v1/admin/organization-documents/${izmirDoc.publicId}/accept`)
      .set('Origin', ORIGIN)
      .send({});
    expect(crossProvince.status).toBe(404);
  });

  it('31-61. enforces profile model, public privacy and private document ACL/storage rules', async () => {
    const owner = await signedInAt('profileowner');
    const admin = await signedInAt('profileadmin');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const org = await createOrganization(owner);

    const branch = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/profiles`)
      .set('Origin', ORIGIN)
      .send({
        displayName: nextOrgName('Branch'),
        mapLocation: { latitude: 36.94, longitude: 30.71, confirmed: true },
        description: 'branch',
        provinceId: antalyaProvinceId,
        districtId: kepezDistrictId,
      });
    expect(branch.status).toBe(201);
    expect(branch.body.organization.profiles).toHaveLength(2);

    const invalidGeo = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/profiles`)
      .set('Origin', ORIGIN)
      .send({
        displayName: nextOrgName('Bad Geo'),
        provinceId: antalyaProvinceId,
        districtId: konakDistrictId,
      });
    expect(invalidGeo.status).toBe(400);

    const municipalOwner = await signedInAt('munprofile');
    const municipal = await createOrganization(municipalOwner, { type: 'municipality' });
    const secondMunicipalProfile = await municipalOwner.agent
      .post(`/api/v1/organizations/${municipal.publicId}/profiles`)
      .set('Origin', ORIGIN)
      .send({
        displayName: nextOrgName('Municipal Branch'),
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
      });
    expect(secondMunicipalProfile.status).toBe(400);

    const pdf = await uploadDocument(
      owner,
      org.publicId,
      'tax_certificate',
      PDF,
      'application/pdf',
    );
    const jpeg = await sharp(pngImage()).jpeg().toBuffer();
    for (const [input, mimeType, documentType] of [
      [jpeg, 'image/jpeg', 'registration_document'],
      [pngImage(), 'image/png', 'other'],
    ] as const) {
      const imageDocument = await uploadDocument(
        owner,
        org.publicId,
        documentType,
        input,
        mimeType,
      );
      expect(imageDocument.mimeType).toBe('image/webp');
      const content = await owner.agent.get(
        `/api/v1/organizations/${org.publicId}/documents/${imageDocument.publicId}`,
      );
      expect(content.status).toBe(200);
      expect(content.headers['content-type']).toContain('image/webp');
      expect(content.headers['cache-control']).toContain('no-store');
      expect((await sharp(content.body as Buffer).metadata()).format).toBe('webp');
      expect(imageDocument.sha256).toBe(
        createHash('sha256')
          .update(content.body as Buffer)
          .digest('hex'),
      );
    }
    for (const [body, mime] of [
      [HTML, 'text/html'],
      [Buffer.from('<svg></svg>'), 'image/svg+xml'],
      [Buffer.from([0x4d, 0x5a, 0x90]), 'application/octet-stream'],
      [Buffer.alloc(2049, 0x25), 'application/pdf'],
    ] as const) {
      const rejected = await owner.agent
        .post(`/api/v1/organizations/${org.publicId}/documents`)
        .query({ documentType: 'other' })
        .set('Origin', ORIGIN)
        .set('Content-Type', mime)
        .send(body);
      expect([400, 413, 415]).toContain(rejected.status);
    }

    const rows = await documentRows(org.publicId);
    expect(rows[0]?.storage_key).toMatch(
      new RegExp(
        `^organization-documents/${org.publicId}/\\d{4}-\\d{2}-\\d{2}/[a-f0-9-]+\\.(pdf|webp)$`,
      ),
    );
    expect(
      JSON.stringify(
        (await owner.agent.get(`/api/v1/organizations/${org.publicId}/documents`)).body,
      ),
    ).not.toContain('storageKey');

    await submit(owner, org.publicId);
    await acceptDocument(admin, pdf.publicId);
    const active = await approveOrganization(admin, org.publicId);
    const publicResponse = await owner.agent.get(
      `/api/v1/organizations/${active.profiles[0]!.slug}`,
    );
    expect(publicResponse.status).toBe(200);
    expect(JSON.stringify(publicResponse.body)).not.toContain('taxNumber');
    expect(JSON.stringify(publicResponse.body)).not.toContain('documents');
    expect(JSON.stringify(publicResponse.body)).not.toContain('storageKey');
    expect(JSON.stringify(publicResponse.body)).not.toContain('rejectionReason');

    const ownerContent = await owner.agent.get(
      `/api/v1/organizations/${org.publicId}/documents/${pdf.publicId}`,
    );
    expect(ownerContent.status).toBe(200);
    expect(ownerContent.headers['cache-control']).toContain('no-store');
    expect(ownerContent.headers['x-organization-document-id']).toBe(pdf.publicId);
    const adminContent = await admin.agent.get(
      `/api/v1/admin/organization-documents/${pdf.publicId}`,
    );
    expect(adminContent.status).toBe(200);
    expect(adminContent.headers['cache-control']).toContain('no-store');

    const staff = await signedInAt('staffdoc');
    const invited = await invite(owner, org.publicId, staff.email, 'staff');
    const accept = await staff.agent
      .post(`/api/v1/organization-invitations/${invited.invitation.publicId}/accept`)
      .set('Origin', ORIGIN)
      .send({ token: invited.token });
    expect(accept.status).toBe(201);
    const staffList = await staff.agent.get(`/api/v1/organizations/${org.publicId}/documents`);
    expect(staffList.status).toBe(200);
    expect(staffList.body.documents).toHaveLength(0);
    const staffContent = await staff.agent.get(
      `/api/v1/organizations/${org.publicId}/documents/${pdf.publicId}`,
    );
    expect(staffContent.status).toBe(404);
  });

  it('62-78. enforces invitation membership role boundaries and token safety', async () => {
    const owner = await signedInAt('memberowner');
    const adminUser = await signedInAt('memberadmin');
    const staff = await signedInAt('memberstaff');
    const reviewer = await signedInAt('membersuper');
    await makePlatformRole({ userId: reviewer.userId, role: 'super_admin' });
    const org = await createActiveOrganization(owner, reviewer);

    const adminInvite = await invite(owner, org.publicId, adminUser.email, 'admin');
    const invitationRows = await created.db.sql<
      { token_hash: string; accepted_at: string | null }[]
    >`
      select token_hash, accepted_at from organization_invitations
      where public_id = ${adminInvite.invitation.publicId}
    `;
    expect(invitationRows[0]?.token_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(invitationRows[0]?.token_hash).not.toBe(adminInvite.token);

    const wrongEmail = await signedInAt('wrongemail');
    const wrongAccept = await wrongEmail.agent
      .post(`/api/v1/organization-invitations/${adminInvite.invitation.publicId}/accept`)
      .set('Origin', ORIGIN)
      .send({ token: adminInvite.token });
    expect(wrongAccept.status).toBe(404);

    const accepted = await adminUser.agent
      .post(`/api/v1/organization-invitations/${adminInvite.invitation.publicId}/accept`)
      .set('Origin', ORIGIN)
      .send({ token: adminInvite.token });
    expect(accepted.status).toBe(201);
    const reused = await adminUser.agent
      .post(`/api/v1/organization-invitations/${adminInvite.invitation.publicId}/accept`)
      .set('Origin', ORIGIN)
      .send({ token: adminInvite.token });
    expect(reused.status).toBe(404);

    const staffInvite = await adminUser.agent
      .post(`/api/v1/organizations/${org.publicId}/invitations`)
      .set('Origin', ORIGIN)
      .send({ email: staff.email, role: 'staff' });
    expect(staffInvite.status).toBe(201);
    const ownerRoleInvite = await adminUser.agent
      .post(`/api/v1/organizations/${org.publicId}/invitations`)
      .set('Origin', ORIGIN)
      .send({ email: staff.email, role: 'owner' });
    expect(ownerRoleInvite.status).toBe(400);

    const staffToken = new URL(
      `http://example.test${staffInvite.body.invitations[0].developmentAcceptUrl}`,
    ).searchParams.get('token')!;
    const staffAccept = await staff.agent
      .post(`/api/v1/organization-invitations/${staffInvite.body.invitations[0].publicId}/accept`)
      .set('Origin', ORIGIN)
      .send({ token: staffToken });
    expect(staffAccept.status).toBe(201);
    const staffEscalate = await staff.agent
      .patch(`/api/v1/organizations/${org.publicId}/members/${staff.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'admin' });
    expect(staffEscalate.status).toBe(404);
    const demoteOwner = await adminUser.agent
      .patch(`/api/v1/organizations/${org.publicId}/members/${owner.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'staff' });
    expect(demoteOwner.status).toBe(404);
    const revokeLastOwner = await adminUser.agent
      .delete(`/api/v1/organizations/${org.publicId}/members/${owner.username}`)
      .set('Origin', ORIGIN);
    expect(revokeLastOwner.status).toBe(409);
    const revokeStaff = await adminUser.agent
      .delete(`/api/v1/organizations/${org.publicId}/members/${staff.username}`)
      .set('Origin', ORIGIN);
    expect(revokeStaff.status).toBe(200);
    const revokedManage = await staff.agent.get(`/api/v1/organizations/${org.publicId}/manage`);
    expect(revokedManage.status).toBe(404);
  });

  it('79-94. enforces follow idempotency, pagination, no-store and ViewerScope isolation', async () => {
    const admin = await signedInAt('followsuper');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const ownerA = await signedInAt('followownera');
    const ownerB = await signedInAt('followownerb');
    const viewer = await signedInAt('follower');
    const noLocation = await signedInWithoutLocation('noloc');
    const izmirViewer = await signedInAt('izmirviewer', izmirProvinceId, konakDistrictId);
    const orgA = await createActiveOrganization(ownerA, admin);
    const orgB = await createActiveOrganization(ownerB, admin);

    const pendingOwner = await signedInAt('pendingfollow');
    const pendingOrg = await createOrganization(pendingOwner);
    const pendingFollow = await viewer.agent
      .post(`/api/v1/organizations/${pendingOrg.profiles[0]!.slug}/follow`)
      .set('Origin', ORIGIN);
    expect(pendingFollow.status).toBe(404);

    const firstFollow = await viewer.agent
      .post(`/api/v1/organizations/${orgA.profiles[0]!.slug}/follow`)
      .set('Origin', ORIGIN);
    expect(firstFollow.status).toBe(201);
    expect(firstFollow.body.organization.followerCount).toBe(1);
    const secondFollow = await viewer.agent
      .post(`/api/v1/organizations/${orgA.profiles[0]!.slug}/follow`)
      .set('Origin', ORIGIN);
    expect(secondFollow.status).toBe(201);
    expect(secondFollow.body.organization.followerCount).toBe(1);
    const unfollow = await viewer.agent
      .delete(`/api/v1/organizations/${orgA.profiles[0]!.slug}/follow`)
      .set('Origin', ORIGIN);
    expect(unfollow.status).toBe(200);
    expect(unfollow.body.organization.followerCount).toBe(0);
    const repeatUnfollow = await viewer.agent
      .delete(`/api/v1/organizations/${orgA.profiles[0]!.slug}/follow`)
      .set('Origin', ORIGIN);
    expect(repeatUnfollow.status).toBe(200);
    expect(repeatUnfollow.body.organization.followerCount).toBe(0);

    await viewer.agent
      .post(`/api/v1/organizations/${orgA.profiles[0]!.slug}/follow`)
      .set('Origin', ORIGIN);
    await viewer.agent
      .post(`/api/v1/organizations/${orgB.profiles[0]!.slug}/follow`)
      .set('Origin', ORIGIN);
    await created.db.sql`
      update organization_follows set created_at = '2026-02-01T00:00:00.000Z'
      where user_id = ${viewer.userId}
    `;
    const followingPage1 = await viewer.agent
      .get('/api/v1/organizations/following')
      .query({ limit: 1 });
    expect(followingPage1.status).toBe(200);
    expect(followingPage1.headers['cache-control']).toContain('no-store');
    expect(followingPage1.body.organizations).toHaveLength(1);
    expect(followingPage1.body.nextCursor).toBeTruthy();
    const followingPage2 = await viewer.agent
      .get('/api/v1/organizations/following')
      .query({ limit: 1, cursor: followingPage1.body.nextCursor });
    expect(followingPage2.status).toBe(200);
    expect(
      followingPage2.body.organizations.map((item: { publicId: string }) => item.publicId),
    ).not.toContain(followingPage1.body.organizations[0].publicId);

    const forgedGeo = await izmirViewer.agent.get('/api/v1/organizations').query({
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
    });
    expect(forgedGeo.status).toBe(200);
    // Other suites or previous runs may have created organizations in the viewer's scope.
    for (const organization of forgedGeo.body.organizations) {
      expect(organization.province.id).toBe(izmirProvinceId);
      if (organization.type === 'business') {
        expect(organization.district.id).toBe(konakDistrictId);
      }
      expect(organization.slug).not.toBe(orgA.profiles[0]!.slug);
      expect(organization.slug).not.toBe(orgB.profiles[0]!.slug);
    }
    const noLocationList = await noLocation.agent.get('/api/v1/organizations');
    expect(noLocationList.status).toBe(409);
    expect(noLocationList.body.code).toBe('LOCATION_REQUIRED');
  });

  it('exposes public business profile tabs and forbids member management', async () => {
    const owner = await signedInAt('bizown');
    const member = await signedInAt('bizmem');
    const admin = await signedInAt('bizadm');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const org = await createActiveOrganization(owner, admin);
    const slug = org.profiles[0]!.slug;

    const profilePath = `/api/v1/organizations/${org.publicId}/profiles/${org.profiles[0]!.publicId}`;
    const contact = {
      description: 'Mahalle buluşmaları için kahve ve sohbet.',
      addressText: 'Test Caddesi 12',
      publicPhone: '+905551112233',
      publicEmail: 'iletisim@example.com',
      websiteUrl: 'https://example.com',
    };
    const savedContact = await owner.agent.patch(profilePath).set('Origin', ORIGIN).send(contact);
    expect(savedContact.status).toBe(200);
    expect(savedContact.body.organization.profiles[0]).toMatchObject(contact);
    const unchangedContact = await owner.agent
      .patch(profilePath)
      .set('Origin', ORIGIN)
      .send({ displayName: 'Mahalle Kahvesi' });
    expect(unchangedContact.status).toBe(200);
    expect(unchangedContact.body.organization.profiles[0]).toMatchObject(contact);
    const clearedContact = Object.fromEntries(Object.keys(contact).map((key) => [key, null]));
    const clearContact = await owner.agent
      .patch(profilePath)
      .set('Origin', ORIGIN)
      .send(clearedContact);
    expect(clearContact.status).toBe(200);
    expect(clearContact.body.organization.profiles[0]).toMatchObject(clearedContact);
    const visibleContact = await member.agent.get(`/api/v1/organizations/${slug}`);
    expect(visibleContact.status).toBe(200);
    expect(visibleContact.body.organization).toMatchObject(clearedContact);

    const category = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/menu/categories`)
      .set('Origin', ORIGIN)
      .send({ name: 'Kahveler' });
    expect(category.status).toBe(201);
    const categoryPublicId = category.body.categories[0]!.publicId as string;
    const item = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/menu/categories/${categoryPublicId}/items`)
      .set('Origin', ORIGIN)
      .send({ name: 'Filtre kahve', priceKurus: 8500 });
    expect(item.status).toBe(201);
    const itemPublicId = item.body.itemPublicId as string;
    expect(itemPublicId).toBe(item.body.categories[0].items[0].publicId);
    const productImage = await sharp({
      create: { width: 1600, height: 1000, channels: 3, background: '#2368ba' },
    })
      .png()
      .toBuffer();
    const productUpload = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/menu-items/${itemPublicId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(productImage);
    expect(productUpload.status).toBe(201);
    const productUrl = productUpload.body.categories[0].items[0].imageUrl as string;
    expect(productUrl).toBe(
      `/api/v1/organizations/${org.publicId}/menu-items/${itemPublicId}/image/manage`,
    );
    expect((await member.agent.get(productUrl)).status).toBe(404);
    const productDownload = await owner.agent.get(productUrl);
    expect(productDownload.status).toBe(200);
    expect(productDownload.headers['content-type']).toContain('image/webp');
    const productMetadata = await sharp(productDownload.body as Buffer).metadata();
    expect(productMetadata.width).toBe(960);
    expect(productMetadata.height).toBe(600);
    const forbiddenImage = await member.agent
      .post(`/api/v1/organizations/${org.publicId}/menu-items/${itemPublicId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(productImage);
    expect(forbiddenImage.status).toBe(404);

    const amenities = await owner.agent
      .put(`/api/v1/organizations/${org.publicId}/amenities`)
      .set('Origin', ORIGIN)
      .send({ slugs: ['wifi', 'parking'] });
    expect(amenities.status).toBe(200);

    const facilities = await owner.agent
      .put(`/api/v1/organizations/${org.publicId}/facilities`)
      .set('Origin', ORIGIN)
      .send({
        maxCapacity: 120,
        hasInternet: true,
        serviceType: 'WAITER_SERVICE',
        smokingAllowed: false,
        hasKidsArea: false,
        hasAlcoholService: false,
        hasAirConditioning: true,
        hasMusic: true,
      });
    expect(facilities.status).toBe(200);
    expect(facilities.body.facilities).toMatchObject({
      declared: true,
      maxCapacity: 120,
      hasInternet: true,
      serviceType: 'WAITER_SERVICE',
      smokingAllowed: false,
      hasKidsArea: false,
      hasAlcoholService: false,
      hasAirConditioning: true,
      hasMusic: true,
    });

    const post = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/posts`)
      .set('Origin', ORIGIN)
      .send({ scope: 'district', body: 'Yeni sezon menümüz yayında.' });
    expect(post.status).toBe(201);
    const postImage = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/posts/media`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(productImage);
    expect(postImage.status).toBe(201);
    const illustrated = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/posts`)
      .set('Origin', ORIGIN)
      .send({ scope: 'district', body: 'Urun gorseli', mediaTokens: [postImage.body.mediaToken] });
    expect(illustrated.status).toBe(201);
    expect(illustrated.body.post.media).toHaveLength(1);
    const edited = await owner.agent
      .patch(`/api/v1/organizations/${org.publicId}/posts/${illustrated.body.post.publicId}`)
      .set('Origin', ORIGIN)
      .send({ body: 'Guncellenen urun aciklamasi' });
    expect(edited.status).toBe(200);
    expect(edited.body.post.body).toBe('Guncellenen urun aciklamasi');
    expect(edited.body.post.media).toHaveLength(1);
    const forbiddenEdit = await member.agent
      .patch(`/api/v1/organizations/${org.publicId}/posts/${illustrated.body.post.publicId}`)
      .set('Origin', ORIGIN)
      .send({ body: 'Yetkisiz duzenleme' });
    expect(forbiddenEdit.status).toBe(404);
    const emptyPost = await owner.agent
      .patch(`/api/v1/organizations/${org.publicId}/posts/${post.body.post.publicId}`)
      .set('Origin', ORIGIN)
      .send({ body: '' });
    expect(emptyPost.status).toBe(400);

    const publicMenu = await member.agent.get(`/api/v1/organizations/${slug}/menu`);
    expect(publicMenu.status).toBe(200);
    expect(publicMenu.body.categories[0]?.items[0]?.name).toBe('Filtre kahve');
    expect(publicMenu.body.categories[0]?.items[0]?.priceKurus).toBe(8500);
    expect(publicMenu.body.categories[0]?.items[0]?.imageUrl).toBe(
      `/api/v1/organizations/${slug}/menu-items/${itemPublicId}/image`,
    );
    expect((await member.agent.get(publicMenu.body.categories[0].items[0].imageUrl)).status).toBe(
      200,
    );

    const publicProfile = await member.agent.get(`/api/v1/organizations/${slug}`);
    expect(publicProfile.status).toBe(200);
    expect(publicProfile.body.organization.viewerCanManage).toBe(false);
    expect(publicProfile.body.organization.amenities).toEqual([]);
    expect(publicProfile.body.organization.facilities).toMatchObject({
      declared: true,
      maxCapacity: 120,
      hasInternet: true,
      serviceType: 'WAITER_SERVICE',
      smokingAllowed: false,
      hasKidsArea: false,
      hasAlcoholService: false,
      hasAirConditioning: true,
      hasMusic: true,
    });

    const publicFacilities = await member.agent.get(`/api/v1/organizations/${slug}/facilities`);
    expect(publicFacilities.status).toBe(200);
    expect(publicFacilities.body.facilities.maxCapacity).toBe(120);
    expect(publicFacilities.body.facilities).not.toHaveProperty('amenities');

    const publicPosts = await member.agent.get(`/api/v1/organizations/${slug}/posts`);
    expect(publicPosts.status).toBe(200);
    expect(
      publicPosts.body.posts.some((row: { body: string }) => row.body.includes('Yeni sezon')),
    ).toBe(true);

    const feed = await member.agent.get('/api/v1/feed');
    expect(feed.status).toBe(200);
    expect(
      (feed.body.posts as { body: string | null }[]).some((row) =>
        row.body?.includes('Yeni sezon'),
      ),
    ).toBe(false);

    expect(
      (
        await member.agent
          .post(`/api/v1/organizations/${org.publicId}/menu/categories`)
          .set('Origin', ORIGIN)
          .send({ name: 'Yetkisiz' })
      ).status,
    ).toBe(404);
    expect(
      (
        await member.agent
          .put(`/api/v1/organizations/${org.publicId}/amenities`)
          .set('Origin', ORIGIN)
          .send({ slugs: ['wifi'] })
      ).status,
    ).toBe(404);
    expect(
      (
        await member.agent
          .put(`/api/v1/organizations/${org.publicId}/facilities`)
          .set('Origin', ORIGIN)
          .send({
            maxCapacity: 10,
            hasInternet: false,
            serviceType: 'SELF_SERVICE',
            smokingAllowed: false,
            hasKidsArea: false,
            hasAlcoholService: false,
            hasAirConditioning: false,
            hasMusic: false,
          })
      ).status,
    ).toBe(404);
    expect(
      (
        await member.agent
          .post(`/api/v1/organizations/${org.publicId}/gallery`)
          .set('Origin', ORIGIN)
          .set('Content-Type', 'image/png')
          .send(pngImage())
      ).status,
    ).toBe(404);
  });

  it('targets cover/gallery by an authorized active profile without crossing profiles or organizations', async () => {
    const owner = await signedInAt('targetown');
    const admin = await signedInAt('targetadm');
    const outsider = await signedInAt('targetout');
    const organizationAdmin = await signedInAt('targetrole');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const org = await createActiveOrganization(owner, admin);
    const foreign = await createActiveOrganization(outsider, admin);
    const first = org.profiles[0]!;
    const create = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/profiles`)
      .set('Origin', ORIGIN)
      .send({
        displayName: nextOrgName('Second Profile'),
        mapLocation: { latitude: 36.884, longitude: 30.72, confirmed: true },
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
      });
    expect(create.status).toBe(201);
    const second = (create.body.organization as OrganizationManage).profiles.find(
      (profile) => profile.publicId !== first.publicId,
    )!;
    const root = `/api/v1/organizations/${org.publicId}`;
    const target = `?profilePublicId=${second.publicId}`;
    const image = await sharp({
      create: { width: 64, height: 48, channels: 3, background: '#2368ba' },
    })
      .png()
      .toBuffer();
    const upload = (actor: SignedInUser, suffix: string) =>
      actor.agent
        .post(root + suffix)
        .set('Origin', ORIGIN)
        .set('Content-Type', 'image/png')
        .send(image);
    expect((await upload(owner, '/cover' + target)).status).toBe(403);
    // Setup only: the separate approval workflow is already covered elsewhere.
    await created.db
      .sql`update organization_profiles set status = 'active' where public_id = ${second.publicId}`;
    await created.db.sql`
      insert into organization_memberships (organization_id, profile_id, user_id, role, status)
      values ((select id from organizations where public_id = ${org.publicId}), (select id from organization_profiles where public_id = ${first.publicId}), ${organizationAdmin.userId}, 'admin', 'active')
    `;
    expect((await upload(outsider, '/cover' + target)).status).toBe(404);
    // Membership roles are organization-wide in the existing authorization model.
    expect((await upload(organizationAdmin, '/cover' + target)).status).toBe(200);
    await created.db
      .sql`update organization_memberships set status = 'revoked', revoked_at = now() where user_id = ${organizationAdmin.userId}`;
    expect((await upload(organizationAdmin, '/cover' + target)).status).toBe(404);
    expect((await owner.agent.get(root + '/gallery/manage?profilePublicId=invalid')).status).toBe(
      400,
    );
    expect((await owner.agent.get(root + '/gallery/manage' + target + '&role=owner')).status).toBe(
      400,
    );
    const missingTarget = '00000000-0000-4000-8000-000000000099';
    expect((await upload(owner, '/cover?profilePublicId=' + missingTarget)).status).toBe(404);
    expect(
      (await upload(owner, '/cover?profilePublicId=' + foreign.profiles[0]!.publicId)).status,
    ).toBe(404);

    const cover = await upload(owner, '/cover' + target);
    expect(cover.status).toBe(200);
    const updated = cover.body.organization as OrganizationManage;
    expect(
      updated.profiles.find((profile) => profile.publicId === first.publicId)?.coverUrl,
    ).toBeNull();
    const secondCover = updated.profiles.find(
      (profile) => profile.publicId === second.publicId,
    )?.coverUrl;
    expect(secondCover).toBeTruthy();
    expect((await owner.agent.get(secondCover!)).status).toBe(200);
    expect((await organizationAdmin.agent.get(secondCover!)).status).toBe(404);
    const gallery = await upload(owner, '/gallery' + target);
    expect(gallery.status).toBe(201);
    expect(gallery.body.images).toHaveLength(1);
    const photo = gallery.body.images[0] as { publicId: string; imageUrl: string };
    expect(photo.imageUrl).toContain('profilePublicId=' + second.publicId);
    expect((await owner.agent.get(photo.imageUrl)).status).toBe(200);
    expect((await organizationAdmin.agent.get(photo.imageUrl)).status).toBe(404);
    expect((await owner.agent.get(root + '/gallery/manage')).body.images).toEqual([]);
    expect((await owner.agent.get(root + '/gallery/manage' + target)).body.images).toHaveLength(1);
    const wrongDelete = await owner.agent
      .delete(root + '/gallery/' + photo.publicId + '?profilePublicId=' + first.publicId)
      .set('Origin', ORIGIN);
    expect(wrongDelete.status).toBe(404);
    expect((await owner.agent.get(root + '/gallery/manage' + target)).body.images).toHaveLength(1);
    const deleted = await owner.agent
      .delete(root + '/gallery/' + photo.publicId + target)
      .set('Origin', ORIGIN);
    expect(deleted.status).toBe(200);
    expect(deleted.body.images).toEqual([]);
  });

  it('notifies followers once on announcement publication and respects notification preferences', async () => {
    const owner = await signedInAt('annown');
    const follower = await signedInAt('annfol');
    const muted = await signedInAt('annmut');
    const late = await signedInAt('annlat');
    const admin = await signedInAt('annadm');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const org = await createActiveOrganization(owner, admin);
    const slug = org.profiles[0]!.slug;
    for (const user of [follower, muted]) {
      expect(
        (await user.agent.post(`/api/v1/organizations/${slug}/follow`).set('Origin', ORIGIN))
          .status,
      ).toBe(201);
    }
    const preferences = await muted.agent
      .patch('/api/v1/notifications/preferences')
      .set('Origin', ORIGIN)
      .send({ organizationUpdates: false });
    expect(preferences.status).toBe(200);
    const draft = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/announcements`)
      .set('Origin', ORIGIN)
      .send({ title: 'Yeni hizmetimiz', body: 'Artik randevu ile hizmet veriyoruz.' });
    expect(draft.status).toBe(201);
    const id = draft.body.announcement.publicId as string;
    const matching = async (user: SignedInUser) => {
      const result = await user.agent.get('/api/v1/notifications');
      expect(result.status).toBe(200);
      return result.body.notifications.filter(
        (item: { entityPublicId: string }) => item.entityPublicId === id,
      );
    };
    expect(await matching(follower)).toHaveLength(0);
    const publish = () =>
      owner.agent
        .post(`/api/v1/organizations/${org.publicId}/announcements/${id}/publish`)
        .set('Origin', ORIGIN);
    expect((await publish()).status).toBe(201);
    const notifications = await matching(follower);
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      type: 'organization_announcement',
      metadata: { organizationSlug: slug, title: 'Yeni hizmetimiz' },
    });
    expect(await matching(muted)).toHaveLength(0);
    expect(
      (await late.agent.post(`/api/v1/organizations/${slug}/follow`).set('Origin', ORIGIN)).status,
    ).toBe(201);
    const edit = await owner.agent
      .patch(`/api/v1/organizations/${org.publicId}/announcements/${id}`)
      .set('Origin', ORIGIN)
      .send({ body: 'Randevu saatlerimiz guncellendi.' });
    expect(edit.status).toBe(200);
    const repeats = await Promise.all([publish(), publish()]);
    expect(repeats.map((response) => response.status)).toEqual([201, 201]);
    expect(await matching(follower)).toHaveLength(1);
    expect(await matching(late)).toHaveLength(0);
    const visible = await follower.agent.get(`/api/v1/organizations/${slug}/announcements`);
    expect(
      visible.body.announcements.find((item: { publicId: string }) => item.publicId === id)?.body,
    ).toBe('Randevu saatlerimiz guncellendi.');
  });

  it('protects public tabs and images by location and application logos by administrative scope', async () => {
    const owner = await signedInAt('geoown');
    const viewer = await signedInAt('geoview');
    const otherDistrict = await signedInAt('geodist', antalyaProvinceId, kepezDistrictId);
    const otherProvince = await signedInAt('geoprov', izmirProvinceId, konakDistrictId);
    const admin = await signedInAt('geoadmin');
    const districtAdmin = await signedInAt('geodadmin');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    await makePlatformRole({
      userId: districtAdmin.userId,
      role: 'district_admin',
      provinceId: antalyaProvinceId,
      districtId: kepezDistrictId,
    });
    const org = await createOrganization(owner);
    const image = await sharp({
      create: { width: 32, height: 24, channels: 3, background: '#2368ba' },
    })
      .png()
      .toBuffer();
    expect(
      (
        await owner.agent
          .post(`/api/v1/organizations/${org.publicId}/logo`)
          .set('Origin', ORIGIN)
          .set('Content-Type', 'image/png')
          .send(image)
      ).status,
    ).toBe(200);
    const logoUrl = `/api/v1/admin/organizations/${org.publicId}/logo`;
    const preview = await admin.agent.get(logoUrl);
    expect(preview.status).toBe(200);
    expect(preview.headers['cache-control']).toContain('no-store');
    for (const actor of [viewer, districtAdmin])
      expect((await actor.agent.get(logoUrl)).status).toBe(404);
    const document = await uploadDocument(owner, org.publicId);
    await submit(owner, org.publicId);
    await acceptDocument(admin, document.publicId);
    await approveOrganization(admin, org.publicId);
    const slug = org.profiles[0]!.slug;
    expect(
      (
        await owner.agent
          .post(`/api/v1/organizations/${org.publicId}/cover`)
          .set('Origin', ORIGIN)
          .set('Content-Type', 'image/png')
          .send(image)
      ).status,
    ).toBe(200);
    const gallery = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/gallery`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(image);
    expect(gallery.status).toBe(201);
    const category = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/menu/categories`)
      .set('Origin', ORIGIN)
      .send({ name: 'Ürünler' });
    expect(category.status).toBe(201);
    const product = await owner.agent
      .post(
        `/api/v1/organizations/${org.publicId}/menu/categories/${category.body.categories[0].publicId}/items`,
      )
      .set('Origin', ORIGIN)
      .send({ name: 'Ürün', priceKurus: 2500 });
    expect(product.status).toBe(201);
    const productId = product.body.itemPublicId as string;
    const productImage = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/menu-items/${productId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(image);
    expect(productImage.status).toBe(201);
    const managedProductUrl = productImage.body.categories[0].items[0].imageUrl as string;
    const publicMenu = await viewer.agent.get(`/api/v1/organizations/${slug}/menu`);
    expect(publicMenu.status).toBe(200);
    const productUrl = publicMenu.body.categories[0].items[0].imageUrl as string;
    const publicGallery = await viewer.agent.get(`/api/v1/organizations/${slug}/gallery`);
    expect(publicGallery.status).toBe(200);
    await created.db.sql`
      insert into promo_campaigns (
        organization_id, organization_profile_id, created_by_user_id,
        province_id, district_id, title, description, benefit_text, terms_text,
        status, starts_at, ends_at
      )
      select op.organization_id, op.id, ${owner.userId}, op.province_id, op.district_id,
        fixture.title, 'Açıklama', 'Yüzde 10 indirim', 'Koşullar',
        fixture.status::promo_campaign_status, fixture.starts_at, fixture.ends_at
      from organization_profiles op
      cross join (values
        ('Aktif kampanya', 'active', now() - interval '1 day', now() + interval '1 day'),
        ('Süresi dolan kampanya', 'active', now() - interval '2 days', now() - interval '1 day'),
        ('Gelecek kampanya', 'active', now() + interval '1 day', now() + interval '2 days'),
        ('Taslak kampanya', 'draft', now() - interval '1 day', now() + interval '1 day')
      ) as fixture(title, status, starts_at, ends_at)
      where op.slug = ${slug}
    `;
    const guest = request(created.app.getHttpServer());
    const catalogUrl = `/api/v1/public/organizations/${slug}/catalog`;
    const catalog = await guest.get(catalogUrl);
    expect(catalog.status).toBe(200);
    expect(catalog.headers['cache-control']).toBe('no-store');
    expect(catalog.body.campaigns.map((campaign: { title: string }) => campaign.title)).toEqual([
      'Aktif kampanya',
    ]);
    expect(catalog.body.menu[0].items[0]).toMatchObject({ name: 'Ürün', priceKurus: 2500 });
    const guestProductUrl = catalog.body.menu[0].items[0].imageUrl as string;
    const guestGalleryUrl = catalog.body.gallery[0].imageUrl as string;
    for (const url of [guestProductUrl, guestGalleryUrl]) {
      const visible = await guest.get(url);
      expect(visible.status, url).toBe(200);
      expect(visible.headers['content-type']).toContain('image/webp');
      expect(visible.headers['cache-control']).toBe('no-store');
      expect((await guest.get(url.replace(slug, 'unknown-business'))).status).toBe(404);
    }
    const urls = [
      ...[
        '',
        '/posts',
        '/announcements',
        '/menu',
        '/facilities',
        '/amenities',
        '/gallery',
        '/media/logo',
        '/media/cover',
      ].map((suffix) => `/api/v1/organizations/${slug}${suffix}`),
      publicGallery.body.images[0].imageUrl as string,
      productUrl,
    ];
    for (const url of urls) {
      const visible = await viewer.agent.get(url);
      expect(visible.status, url).toBe(200);
      if (String(visible.headers['content-type']).startsWith('image/')) {
        expect(visible.headers['cache-control'], url).toContain('private, max-age=300');
        expect(visible.headers.vary, url).toContain('Cookie');
      } else {
        expect(visible.headers['cache-control'], url).toContain('no-store');
      }
      for (const actor of [otherDistrict, otherProvince]) {
        expect((await actor.agent.get(url)).status, url).toBe(404);
      }
    }
    const hidden = await owner.agent
      .patch(`/api/v1/organizations/${org.publicId}/menu-items/${productId}`)
      .set('Origin', ORIGIN)
      .send({ active: false });
    expect(hidden.status).toBe(200);
    expect((await guest.get(catalogUrl)).body.menu[0].items).toEqual([]);
    expect((await guest.get(guestProductUrl)).status).toBe(404);
    expect((await viewer.agent.get(productUrl)).status).toBe(404);
    expect((await owner.agent.get(productUrl)).status).toBe(200);
    expect((await owner.agent.get(managedProductUrl)).status).toBe(200);
  });

  it('reports manual ad activity only to the authorized advertiser', async () => {
    const owner = await signedInAt('adreportown');
    const viewer = await signedInAt('adreportview');
    const admin = await signedInAt('adreportadmin');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const org = await createActiveOrganization(owner, admin);
    const profileId = org.profiles[0]!.publicId;
    const [ad] = await created.db.sql<{ public_id: string }[]>`
      insert into manual_ads (organization_profile_id, title, body, target_scope, province_id, active)
      select id, 'İşletme reklamı', 'Tanıtım metni', 'province', province_id, true
      from organization_profiles where public_id = ${profileId} returning public_id
    `;
    for (const kind of ['impression', 'click']) {
      const tracked = await viewer.agent
        .post(`/api/v1/manual-ads/${ad!.public_id}/delivery`)
        .set('Origin', ORIGIN)
        .send({ kind });
      expect(tracked.status).toBe(201);
    }
    const path = `/api/v1/manual-ads/report/${profileId}`;
    const report = await owner.agent.get(path);
    expect(report.status).toBe(200);
    expect(report.body.ads).toMatchObject([
      { publicId: ad!.public_id, impressions: 1, clicks: 1, trackingStartedAt: expect.any(String) },
    ]);
    expect((await viewer.agent.get(path)).body.ads).toEqual([]);
    expect((await owner.agent.get('/api/v1/ads/mine')).body.totals).toContainEqual({
      profile: profileId,
      active: 1,
      scheduled: 0,
    });
    expect((await owner.agent.get(path + '?period=active')).body.ads).toHaveLength(1);
    expect((await owner.agent.get(path + '?period=scheduled')).body.ads).toEqual([]);
    expect((await viewer.agent.get(path + '?period=active')).body.ads).toEqual([]);
  });

  it('lets out-of-area owners and admins manage posts and images while preserving public scope and membership boundaries', async () => {
    const owner = await signedInAt('remoteown', izmirProvinceId, konakDistrictId);
    const manager = await signedInAt('remotemgr', antalyaProvinceId, kepezDistrictId);
    const staff = await signedInAt('remotestaff');
    const viewer = await signedInAt('remoteview');
    const admin = await signedInAt('remoteadmin');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const org = await createActiveOrganization(owner, admin);
    const slug = org.profiles[0]!.slug;
    const root = `/api/v1/organizations/${org.publicId}`;
    for (const [actor, role] of [
      [manager, 'admin'],
      [staff, 'staff'],
    ] as const) {
      const invitation = await invite(owner, org.publicId, actor.email, role);
      const accepted = await actor.agent
        .post(`/api/v1/organization-invitations/${invitation.invitation.publicId}/accept`)
        .set('Origin', ORIGIN)
        .send({ token: invitation.token });
      expect(accepted.status).toBe(201);
    }
    const image = await sharp({
      create: { width: 80, height: 60, channels: 3, background: '#2368ba' },
    })
      .png()
      .toBuffer();
    const upload = (actor: SignedInUser, path: string) =>
      actor.agent.post(path).set('Origin', ORIGIN).set('Content-Type', 'image/png').send(image);
    expect((await upload(owner, `${root}/logo`)).status).toBe(200);
    const cover = await upload(manager, `${root}/cover`);
    expect(cover.status).toBe(200);
    const profile = cover.body.organization.profiles[0];
    expect(profile.logoUrl).toBe(`${root}/logo`);
    expect(profile.coverUrl).toBe(`${root}/profiles/${org.profiles[0]!.publicId}/cover`);
    const gallery = await upload(manager, `${root}/gallery`);
    expect(gallery.status).toBe(201);
    const category = await manager.agent
      .post(`${root}/menu/categories`)
      .set('Origin', ORIGIN)
      .send({ name: 'Ürünler' });
    expect(category.status).toBe(201);
    const product = await manager.agent
      .post(`${root}/menu/categories/${category.body.categories[0].publicId}/items`)
      .set('Origin', ORIGIN)
      .send({ name: 'Yeni ürün', priceKurus: 2500 });
    expect(product.status).toBe(201);
    const productId = product.body.itemPublicId as string;
    const productImage = await upload(manager, `${root}/menu-items/${productId}/image`);
    expect(productImage.status).toBe(201);
    const postImage = await upload(owner, `${root}/posts/media`);
    expect(postImage.status).toBe(201);
    const post = await owner.agent
      .post(`${root}/posts`)
      .set('Origin', ORIGIN)
      .send({
        scope: 'district',
        body: 'İşletme konumundan haberler',
        mediaTokens: [postImage.body.mediaToken],
      });
    expect(post.status).toBe(201);
    expect(post.body.post).toMatchObject({
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
    });
    const postId = post.body.post.publicId as string;
    const second = await manager.agent
      .post(`${root}/posts`)
      .set('Origin', ORIGIN)
      .send({ scope: 'district', body: 'İkinci haber' });
    expect(second.status).toBe(201);
    const paths = [
      `${root}/posts/manage`,
      `${root}/menu/manage`,
      `${root}/gallery/manage`,
      profile.logoUrl as string,
      profile.coverUrl as string,
      gallery.body.images[0].imageUrl as string,
      productImage.body.categories[0].items[0].imageUrl as string,
      post.body.post.media[0].url as string,
      post.body.post.organization.logoUrl as string,
    ];
    for (const path of paths) {
      for (const actor of [owner, manager]) {
        const response = await actor.agent.get(path);
        expect(response.status, path).toBe(200);
        expect(response.headers['cache-control'], path).toContain('no-store');
      }
      for (const actor of [staff, viewer, admin]) {
        expect((await actor.agent.get(path)).status, path).toBe(404);
      }
    }
    for (const actor of [owner, manager]) {
      for (const suffix of ['/posts', '/menu', '/gallery', '/media/logo', '/media/cover']) {
        expect((await actor.agent.get(`/api/v1/organizations/${slug}${suffix}`)).status).toBe(404);
      }
    }
    const publicFeed = await viewer.agent.get(`/api/v1/organizations/${slug}/posts`);
    expect(publicFeed.status).toBe(200);
    expect(publicFeed.body.posts).toHaveLength(2);
    const publicPost = publicFeed.body.posts.find(
      (row: { publicId: string }) => row.publicId === postId,
    );
    expect(publicPost.media[0].url).toBe(
      `/api/v1/posts/${postId}/media/${post.body.post.media[0].id}`,
    );
    expect((await viewer.agent.get(publicPost.media[0].url)).status).toBe(200);
    const page1 = await manager.agent.get(`${root}/posts/manage`).query({ limit: 1 });
    expect(page1.status).toBe(200);
    expect(page1.body.posts).toHaveLength(1);
    expect(page1.body.nextCursor).toBeTruthy();
    const page2 = await manager.agent
      .get(`${root}/posts/manage`)
      .query({ limit: 1, cursor: page1.body.nextCursor });
    expect(page2.status).toBe(200);
    expect(page2.body.posts).toHaveLength(1);
    expect(page2.body.posts[0].publicId).not.toBe(page1.body.posts[0].publicId);
    const edited = await manager.agent
      .patch(`${root}/posts/${postId}`)
      .set('Origin', ORIGIN)
      .send({ body: 'Yönetici tarafından güncellendi' });
    expect(edited.status).toBe(200);
    expect(edited.body.post.body).toBe('Yönetici tarafından güncellendi');
    expect(edited.body.post.media).toEqual(post.body.post.media);
    for (const actor of [staff, viewer]) {
      expect(
        (
          await actor.agent
            .patch(`${root}/posts/${postId}`)
            .set('Origin', ORIGIN)
            .send({ body: 'Yetkisiz' })
        ).status,
      ).toBe(404);
    }
    // Onay sahibi işletme hesabına yükselttiği için ikinci kuruluş ayrı sahiple açılır.
    const unrelated = await createActiveOrganization(await signedInAt('remoteother'), admin);
    const unrelatedRoot = `/api/v1/organizations/${unrelated.publicId}`;
    for (const path of [
      `${unrelatedRoot}/posts/${postId}/media/${post.body.post.media[0].id}`,
      `${unrelatedRoot}/menu-items/${productId}/image/manage`,
      `${unrelatedRoot}/gallery/${gallery.body.images[0].publicId}/manage`,
      `${unrelatedRoot}/profiles/${org.profiles[0]!.publicId}/cover`,
    ])
      expect((await owner.agent.get(path)).status, path).toBe(404);
    expect(
      (
        await owner.agent
          .patch(`${unrelatedRoot}/posts/${postId}`)
          .set('Origin', ORIGIN)
          .send({ body: 'Yanlış işletme' })
      ).status,
    ).toBe(404);
    const revoked = await owner.agent
      .delete(`${root}/members/${manager.username}`)
      .set('Origin', ORIGIN);
    expect(revoked.status).toBe(200);
    for (const path of paths) expect((await manager.agent.get(path)).status, path).toBe(404);
    expect((await owner.agent.delete(`${root}/posts/${postId}`).set('Origin', ORIGIN)).status).toBe(
      200,
    );
    expect((await owner.agent.get(post.body.post.media[0].url)).status).toBe(404);
  });

  it('enforces organization-action sanctions on publication and media mutations and supports revocation', async () => {
    const owner = await signedInAt('sancown');
    const admin = await signedInAt('sancadm');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const org = await createActiveOrganization(owner, admin);
    const announcement = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/announcements`)
      .set('Origin', ORIGIN)
      .send({ title: 'Hizmet duyurusu', body: 'Yeni hizmetlerimiz yakında.' });
    expect(announcement.status).toBe(201);
    const campaign = await owner.agent
      .post('/api/v1/campaigns')
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: org.profiles[0]!.publicId,
        title: 'Üyelere özel avantaj',
        description: 'SosyoSpark üyeleri için hizmet avantajı.',
        benefitText: 'Yüzde on indirim',
        termsText: 'Bir kez kullanılabilir.',
        category: 'other',
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
        startsAt: new Date(Date.now() - 60_000).toISOString(),
        endsAt: new Date(Date.now() + 86_400_000).toISOString(),
      });
    expect(campaign.status).toBe(201);
    const sanction = await admin.agent
      .post('/api/v1/admin/moderation/sanctions')
      .set('Origin', ORIGIN)
      .send({
        targetUserPublicId: owner.userId,
        sanctionType: 'temporary_restriction',
        restrictionScope: 'organization_actions',
        reasonCode: 'spam',
        adminNote: 'İşletme işlemleri geçici olarak kısıtlandı.',
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      });
    expect(sanction.status).toBe(201);
    const paths = [
      [
        `/api/v1/organizations/${org.publicId}/posts`,
        { scope: 'district', body: 'Kısıtlı gönderi' },
      ],
      [`/api/v1/organizations/${org.publicId}/menu/categories`, { name: 'Kısıtlı kategori' }],
      [
        `/api/v1/organizations/${org.publicId}/announcements/${announcement.body.announcement.publicId}/publish`,
        {},
      ],
      [`/api/v1/campaigns/${campaign.body.campaign.publicId}/submit`, {}],
    ] as const;
    for (const [url, body] of paths) {
      const blocked = await owner.agent.post(url).set('Origin', ORIGIN).send(body);
      expect(blocked.status, url).toBe(403);
      expect(blocked.body.code, url).toBe('MODERATION_SANCTION_ACTIVE');
    }
    const image = await sharp({
      create: { width: 32, height: 24, channels: 3, background: '#2368ba' },
    })
      .png()
      .toBuffer();
    for (const suffix of ['gallery', 'cover', 'posts/media']) {
      const blocked = await owner.agent
        .post(`/api/v1/organizations/${org.publicId}/${suffix}`)
        .set('Origin', ORIGIN)
        .set('Content-Type', 'image/png')
        .send(image);
      expect(blocked.status, suffix).toBe(403);
      expect(blocked.body.code, suffix).toBe('MODERATION_SANCTION_ACTIVE');
    }
    expect(
      (await owner.agent.get(`/api/v1/organizations/${org.publicId}/menu/manage`)).status,
    ).toBe(200);
    expect(
      (
        await admin.agent
          .post(`/api/v1/admin/moderation/sanctions/${sanction.body.sanction.publicId}/revoke`)
          .set('Origin', ORIGIN)
          .send({ reason: 'İnceleme tamamlandı.' })
      ).status,
    ).toBe(201);
    expect(
      (
        await owner.agent
          .post(
            `/api/v1/organizations/${org.publicId}/announcements/${announcement.body.announcement.publicId}/publish`,
          )
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(201);
  });

  it('persists business facilities and forbids other businesses and institutions', async () => {
    const owner = await signedInAt('facown');
    const otherOwner = await signedInAt('facoth');
    const admin = await signedInAt('facadm');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const org = await createActiveOrganization(owner, admin);
    const otherOrg = await createActiveOrganization(otherOwner, admin);

    const payload = {
      maxCapacity: 80,
      hasInternet: true,
      serviceType: 'SELF_SERVICE' as const,
      smokingAllowed: true,
      hasKidsArea: true,
      hasAlcoholService: false,
      hasAirConditioning: true,
      hasMusic: false,
    };

    const saved = await owner.agent
      .put(`/api/v1/organizations/${org.publicId}/facilities`)
      .set('Origin', ORIGIN)
      .send(payload);
    expect(saved.status).toBe(200);

    const reread = await owner.agent.get(`/api/v1/organizations/${org.publicId}/facilities/manage`);
    expect(reread.status).toBe(200);
    expect(reread.body.facilities).toMatchObject({ declared: true, ...payload });

    expect(
      (
        await owner.agent
          .put(`/api/v1/organizations/${org.publicId}/facilities`)
          .set('Origin', ORIGIN)
          .send({ ...payload, maxCapacity: 0 })
      ).status,
    ).toBe(400);
    expect(
      (
        await owner.agent
          .put(`/api/v1/organizations/${org.publicId}/facilities`)
          .set('Origin', ORIGIN)
          .send({ ...payload, maxCapacity: 100001 })
      ).status,
    ).toBe(400);
    expect(
      (
        await owner.agent
          .put(`/api/v1/organizations/${org.publicId}/facilities`)
          .set('Origin', ORIGIN)
          .send({ ...payload, serviceType: 'DELIVERY' })
      ).status,
    ).toBe(400);

    expect(
      (
        await otherOwner.agent
          .put(`/api/v1/organizations/${org.publicId}/facilities`)
          .set('Origin', ORIGIN)
          .send(payload)
      ).status,
    ).toBe(404);
    expect(
      (await otherOwner.agent.get(`/api/v1/organizations/${org.publicId}/facilities/manage`))
        .status,
    ).toBe(404);
    expect(
      (
        await owner.agent
          .put(`/api/v1/organizations/${otherOrg.publicId}/facilities`)
          .set('Origin', ORIGIN)
          .send(payload)
      ).status,
    ).toBe(404);

    const institutionAgent = request.agent(created.app.getHttpServer());
    const institutionBody = registerBody('facins');
    const institution = await registerOperator(created, institutionAgent, 'institution', {
      email: institutionBody.email,
      password: 'ValidPass12',
      legalName: nextOrgName('Institution'),
      addressText: 'Belediye Caddesi 12',
      phone: '+905551112233',
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
      termsAccepted: true,
      privacyAccepted: true,
    });
    expect(institution.status).toBe(200);
    const institutionOrgId = institution.body.user.managedOrganization?.publicId as string;
    expect(institutionOrgId).toBeTruthy();
    expect(
      (
        await institutionAgent
          .put(`/api/v1/organizations/${institutionOrgId}/facilities`)
          .set('Origin', ORIGIN)
          .send(payload)
      ).status,
    ).toBe(404);
    expect(
      (
        await institutionAgent
          .put(`/api/v1/organizations/${org.publicId}/facilities`)
          .set('Origin', ORIGIN)
          .send(payload)
      ).status,
    ).toBe(404);
  });
  it('limits live map pins, revocation and sharing to the authorized session and audience', async () => {
    vi.stubEnv('MOBILE_API_ENABLED', 'true');
    try {
      const admin = await signedInAt('mapadmin'),
        owner = await signedInAt('mapowner'),
        friend = await signedInAt('mapviewer');
      await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
      const org = await createActiveOrganization(owner, admin);
      const profile = org.profiles[0]!.publicId;
      const base = '/api/v1/mobile/map';
      const get = (u: SignedInUser, path = '') =>
        u.agent.get(base + path).set('X-SosyoSpark-Native', '1');
      const post = (u: SignedInUser, path: string, v: object) =>
        u.agent
          .post(base + path)
          .set('Origin', ORIGIN)
          .set('X-SosyoSpark-Native', '1')
          .send(v);
      await owner.agent.get(base).expect(404);
      expect((await get(owner, '/venue/' + profile).expect(200)).body.pin).toMatchObject({
        latitude: 36.884,
        longitude: 30.72,
      });
      // Simulate a legacy active business which has never set a point.
      await created.db
        .sql`delete from mobile_map_venues where profile_id=(select id from organization_profiles where public_id=${profile})`;
      const pin = {
        profile,
        latitude: 36.884,
        longitude: 30.722, // Keep this pin away from the shared organization fixture.
        category: 'cafe',
        confirmed: true,
      };
      await post(friend, '/venue', pin).expect(403);
      await post(owner, '/venue', { ...pin, latitude: 40 }).expect(400);
      await post(owner, '/venue', pin).expect(201);
      await post(friend, '/venue', { profile, icon: 'cafe' }).expect(403);
      await post(owner, '/venue', { profile, icon: 'cafe' }).expect(201);
      const member = await signedInAt('mapmember');
      await post(owner, '/settings', {}).expect(403);
      await created.db
        .sql`insert into friendships(user_low_id,user_high_id) values(least(${member.userId}::uuid,${friend.userId}::uuid),greatest(${member.userId}::uuid,${friend.userId}::uuid))`;
      const consent = {
        showFriends: true,
        share: 'hour',
        count: true,
        countVersion: 2,
        showName: true,
        background: false,
        excluded: [],
        available: 'coffee',
        consent: true,
      };
      const saved = await post(member, '/settings', consent).expect(201);
      const sample = {
        latitude: pin.latitude,
        longitude: pin.longitude,
        accuracy: 11,
        speed: 0,
        mocked: false,
        at: Date.now(),
        revision: saved.body.revision,
      };
      await post(member, '/sample', sample).expect(201, { active: true });
      const map = await get(friend).expect(200);
      expect(map.body.places).toContainEqual(
        expect.objectContaining({ profile, band: null, icon: 'cafe', memberCount: 0, names: [] }),
      );
      const matureVisit = () => {
        const live = (created.app.get(LiveMapService) as unknown as { live: Map<string, Presence> })
          .live;
        const presence = live.get(member.userId)!;
        Object.assign(presence.visit!, { samples: 6, since: presence.at - 600001 });
      };
      matureVisit();
      const venueFor = async (viewer: SignedInUser) =>
        (await get(viewer).expect(200)).body.places.find(
          (p: { profile: string }) => p.profile === profile,
        );
      expect(await venueFor(friend)).toMatchObject({ memberCount: 1, names: [expect.any(String)] });
      expect(await venueFor(admin)).toMatchObject({ memberCount: 1, names: [expect.any(String)] });
      expect(map.body.friends).toHaveLength(1);
      expect(map.body.friends[0].point.latitude).not.toBe(pin.latitude);
      expect((await get(admin)).body.friends).toHaveLength(0);
      const anonymous = await post(member, '/settings', { ...consent, showName: false }).expect(
        201,
      );
      await post(member, '/sample', {
        ...sample,
        revision: anonymous.body.revision,
        at: Date.now(),
      }).expect(201);
      matureVisit();
      expect(await venueFor(friend)).toMatchObject({ memberCount: 1, names: [] });
      const hidden = await post(member, '/settings', {
        ...consent,
        excluded: [friend.userId],
      }).expect(201);
      await post(member, '/sample', { ...sample, revision: hidden.body.revision }).expect(201, {
        active: true,
      });
      matureVisit();
      expect(await venueFor(friend)).toMatchObject({ memberCount: 1, names: [] });
      expect((await get(friend)).body.friends).toHaveLength(0);
      await post(member, '/settings', {
        ...consent,
        share: 'off',
        count: false,
        showName: false,
        available: null,
      }).expect(201);
      await post(member, '/sample', sample).expect(201, { active: false });
      expect(await venueFor(friend)).toMatchObject({ memberCount: 0, names: [] });
      await post(owner, '/venue', { profile, remove: true }).expect(201);
      const queue = '/api/v1/admin/business-locations';
      const path = '/api/v1/business-locations';
      const current = async () => (await owner.agent.get(path + '/' + profile).expect(200)).body;
      expect((await current()).pin).toMatchObject({ latitude: 36.884 });
      await post(owner, '/venue', { ...pin, latitude: 36.885 }).expect(409);
      await friend.agent.get(queue).expect(403);
      const wrong = await signedInAt('wrongmap');
      await makePlatformRole({
        userId: wrong.userId,
        role: 'district_admin',
        provinceId: antalyaProvinceId,
        districtId: kepezDistrictId,
      });
      const requestId = async () => (await admin.agent.get(queue).expect(200)).body[0].id;
      const review = (actor: SignedInUser, id: string, decision = 'approved') =>
        actor.agent
          .post(queue + '/' + id)
          .set('Origin', ORIGIN)
          .send(decision === 'approved' ? { decision } : { decision, reason: 'Yanlış giriş' });
      const removal = await requestId();
      await wrong.agent.get(queue).expect(200, []);
      await review(wrong, removal).expect(403);
      await review(admin, removal, 'rejected').expect(201);
      expect((await current()).change.reason).toBe('Yanlış giriş');
      await owner.agent
        .post(path)
        .set('Origin', ORIGIN)
        .send({ ...pin, latitude: 36.885 })
        .expect(201, { ok: true, pending: true });
      expect((await current()).pin.latitude).toBe(36.884);
      const local = await signedInAt('localmap');
      await makePlatformRole({
        userId: local.userId,
        role: 'district_admin',
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
      });
      const update = await requestId();
      await review(local, update).expect(201);
      await review(admin, update).expect(403);
      expect((await current()).pin.latitude).toBe(36.885);
      await post(owner, '/venue', { profile, remove: true }).expect(201);
      const province = await signedInAt('provmap');
      await makePlatformRole({
        userId: province.userId,
        role: 'province_admin',
        provinceId: antalyaProvinceId,
      });
      await review(province, await requestId()).expect(201);
      expect((await current()).pin).toBeNull();
      await post(owner, '/venue', pin).expect(201, { ok: true, pending: true });
      const restore = await requestId();
      await makePlatformRole({ userId: owner.userId, role: 'super_admin' });
      await review(owner, restore).expect(403);
      expect((await current()).pin).toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

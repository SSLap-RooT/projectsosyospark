import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApiApp, type CreatedApi } from '../create-app.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `p11${Date.now().toString(36)}`;
const PDF = Buffer.from('%PDF-1.7\nphase 11 acceptance\n');
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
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
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0])),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  return Buffer.concat([length, Buffer.from(type, 'ascii'), data, Buffer.alloc(4)]);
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
    }> = {},
  ): Promise<OrganizationManage> {
    const displayName = params.displayName ?? nextOrgName('Organization');
    const response = await owner.agent
      .post('/api/v1/organizations')
      .set('Origin', ORIGIN)
      .send({
        type: params.type ?? 'business',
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
    await uploadDocument(owner, org.publicId, 'registration_document', JPG, 'image/jpeg');
    await uploadDocument(owner, org.publicId, 'other', pngImage(), 'image/png');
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
      expect([400, 413]).toContain(rejected.status);
    }

    const rows = await documentRows(org.publicId);
    expect(rows[0]?.storage_key).toMatch(
      new RegExp(
        `^organization-documents/${org.publicId}/\\d{4}-\\d{2}-\\d{2}/[a-f0-9-]+\\.(pdf|jpg|png)$`,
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

    const publicMenu = await member.agent.get(`/api/v1/organizations/${slug}/menu`);
    expect(publicMenu.status).toBe(200);
    expect(publicMenu.body.categories[0]?.items[0]?.name).toBe('Filtre kahve');
    expect(publicMenu.body.categories[0]?.items[0]?.priceKurus).toBe(8500);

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
    const institution = await institutionAgent
      .post('/api/v1/auth/register/institution')
      .set('Origin', ORIGIN)
      .send({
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
    expect(institution.status).toBe(201);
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
});

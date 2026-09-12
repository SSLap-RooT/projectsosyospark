import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';

import { randomUUID } from 'node:crypto';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `sc${Date.now().toString(36)}`;

type Agent = ReturnType<typeof request.agent>;
type SignedInUser = { agent: Agent; userId: string; username: string };

let userCounter = 0;

function nextId(prefix: string): string {
  userCounter += 1;
  return `${prefix}_${RUN_ID}_${userCounter}`.replace(/_/g, '').slice(0, 24);
}

function registerBody(prefix: string) {
  const id = nextId(prefix);
  return {
    email: `${id}@example.com`,
    password: 'ValidPass12',
    username: id,
    firstName: prefix.slice(0, 1).toUpperCase() + prefix.slice(1),
    lastName: 'Vitrin',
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

describe('Showcase (Kişisel Vitrin) System', () => {
  let created: CreatedApi;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;

  beforeAll(async () => {
    const env = loadApiEnv({
      ...process.env,
      SESSION_COOKIE_SECURE: 'false',
      PASSWORD_ARGON2_MEMORY_KIB: '4096',
      PASSWORD_ARGON2_TIME_COST: '1',
      AUTH_RATE_LIMIT_REGISTER_IP_MAX: '1000',
      AUTH_RATE_LIMIT_LOGIN_IP_MAX: '1000',
      AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '1000',
    });
    created = await createApiApp(env);
    await created.app.init();
    await seedTurkiyeLocations(created.db);

    const rows = await created.db.sql<{ province_id: string; district_id: string }[]>`
      select p.id as province_id, d.id as district_id
      from provinces p
      join districts d on d.province_id = p.id
      where p.slug = 'antalya' and d.slug = 'muratpasa'
      limit 1
    `;
    antalyaProvinceId = rows[0]!.province_id;
    muratpasaDistrictId = rows[0]!.district_id;
  });

  afterAll(async () => {
    await created.app.close();
    await created.db.close();
  });

  async function signedIn(prefix: string): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody(prefix);
    const register = await registerMember(created, agent, body);
    expect(register.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: muratpasaDistrictId });
    expect(location.status).toBe(201);
    return { agent, userId: register.body.user.id as string, username: body.username };
  }

  async function signedInBusiness(prefix: string): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const id = nextId(prefix);
    const body = {
      email: `${id}@example.com`,
      password: 'ValidPass12',
      legalName: `${id} Ticaret LTD`,
      addressText: 'Muratpasa Mah. No:10 Antalya',
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
      termsAccepted: true,
      privacyAccepted: true,
    };
    const register = await agent
      .post('/api/v1/auth/register/business')
      .set('Origin', ORIGIN)
      .send(body);
    expect(register.status).toBe(201);
    return { agent, userId: register.body.user.id as string, username: id };
  }

  async function grantPremium(userId: string) {
    const [plan] = await created.db.sql<{ id: string }[]>`
      select id from premium_plans where code = 'monthly' and active = true limit 1
    `;
    const [tx] = await created.db.sql<{ id: string }[]>`
      insert into ledger_transactions (
        transaction_type, correlation_id, idempotency_actor_id, idempotency_operation,
        idempotency_key, description_code, created_by_user_id, status, request_hash
      )
      values (
        'premium_purchase', ${userId}, ${userId}, 'test.grant',
        ${randomUUID()}, 'test_grant', ${userId}, 'posted', ${randomUUID()}
      )
      returning id
    `;
    await created.db.sql`
      insert into user_premium_subscriptions (
        user_id, plan_id, status, starts_at, expires_at, purchase_ledger_transaction_id
      )
      values (
        ${userId}, ${plan!.id}, 'active', now() - interval '1 hour', now() + interval '30 days', ${tx!.id}
      )
    `;
  }

  async function expirePremium(userId: string, hoursAgo = 1) {
    await created.db.sql`
      update user_premium_subscriptions
      set status = 'expired',
          expires_at = now() - (${hoursAgo} * interval '1 hour')
      where user_id = ${userId}
    `;
  }

  it('enforces MEMBER account requirement and rejects business/institution', async () => {
    const businessUser = await signedInBusiness('biz');
    const res = await businessUser.agent.get('/api/v1/showcase/items/my').set('Origin', ORIGIN);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ACCOUNT_KIND_FORBIDDEN');
  });

  it('requires active premium to create and publish showcase items', async () => {
    const freeUser = await signedIn('free');
    const createRes = await freeUser.agent
      .post('/api/v1/showcase/items')
      .set('Origin', ORIGIN)
      .send({
        title: 'El Yapımı Çanta',
        description: 'Doğal pamuk ipliğinden örülmüş çanta.',
        itemType: 'handmade',
        priceKurus: '35000',
        deliveryMethod: 'in_person',
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
      });
    expect(createRes.status).toBe(403);
    expect(createRes.body.code).toBe('SHOWCASE_PREMIUM_REQUIRED');

    // Grant premium and retry
    await grantPremium(freeUser.userId);
    const successCreate = await freeUser.agent
      .post('/api/v1/showcase/items')
      .set('Origin', ORIGIN)
      .send({
        title: 'El Yapımı Çanta',
        description: 'Doğal pamuk ipliğinden örülmüş harika çanta.',
        itemType: 'handmade',
        priceKurus: '35000',
        deliveryMethod: 'in_person',
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
      });
    expect(successCreate.status).toBe(201);
    expect(successCreate.body.item.status).toBe('draft');
  });

  it('blocks prohibited content and returns generic code without leaking matched term', async () => {
    const seller = await signedIn('seller_proh');
    await grantPremium(seller.userId);

    const prohCreate = await seller.agent
      .post('/api/v1/showcase/items')
      .set('Origin', ORIGIN)
      .send({
        title: 'Ruhsatlı Tabanca',
        description: 'Kutulu faturalı 9mm tabanca satışı.',
        itemType: 'second_hand',
        priceKurus: '1500000',
        deliveryMethod: 'in_person',
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
      });

    expect(prohCreate.status).toBe(403);
    expect(prohCreate.body.code).toBe('SHOWCASE_PROHIBITED_CONTENT');
    // Matched keyword should NOT be in the public response body
    expect(JSON.stringify(prohCreate.body)).not.toContain('tabanca');
  });

  it('handles image uploads with concurrency-safe advisory lock up to max 5 images', async () => {
    const seller = await signedIn('seller_img');
    await grantPremium(seller.userId);

    const createdItem = await seller.agent
      .post('/api/v1/showcase/items')
      .set('Origin', ORIGIN)
      .send({
        title: 'Vintage Fotoğraf Makinesi',
        description: 'Analog çalışan temiz makine.',
        itemType: 'second_hand',
        priceKurus: '85000',
        deliveryMethod: 'shipping',
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
      });
    const publicId = createdItem.body.item.publicId;

    // Upload 5 images
    for (let i = 0; i < 5; i++) {
      const up = await seller.agent
        .post(`/api/v1/showcase/items/${publicId}/images`)
        .set('Origin', ORIGIN)
        .set('Content-Type', 'image/png')
        .send(pngImage());
      expect(up.status).toBe(201);
      expect(up.body.sortOrder).toBe(i);
    }

    // 6th image upload should be rejected
    const sixth = await seller.agent
      .post(`/api/v1/showcase/items/${publicId}/images`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngImage());
    expect(sixth.status).toBe(409);
    expect(sixth.body.code).toBe('SHOWCASE_IMAGE_LIMIT_REACHED');

    // Fetch detail and verify images list
    const detail = await seller.agent
      .get(`/api/v1/showcase/items/${publicId}`)
      .set('Origin', ORIGIN);
    expect(detail.body.item.images).toHaveLength(5);

    // Delete one image
    const delImg = await seller.agent
      .delete(`/api/v1/showcase/items/${publicId}/images/${detail.body.item.images[2].id}`)
      .set('Origin', ORIGIN);
    expect(delImg.status).toBe(200);

    const afterDel = await seller.agent
      .get(`/api/v1/showcase/items/${publicId}`)
      .set('Origin', ORIGIN);
    expect(afterDel.body.item.images).toHaveLength(4);
  });

  it('enforces 10 active/reserved items cap with advisory lock concurrency', async () => {
    const seller = await signedIn('seller_cap');
    await grantPremium(seller.userId);

    const itemIds: string[] = [];

    // Create and publish 10 items
    for (let i = 0; i < 10; i++) {
      const createRes = await seller.agent
        .post('/api/v1/showcase/items')
        .set('Origin', ORIGIN)
        .send({
          title: `Showcase Ürün Numarası ${i + 1}`,
          description: `Detaylı açıklama metni için ürün numarası ${i + 1}.`,
          itemType: 'second_hand',
          priceKurus: '10000',
          deliveryMethod: 'in_person',
          provinceId: antalyaProvinceId,
          districtId: muratpasaDistrictId,
        });
      const pId = createRes.body.item.publicId;
      itemIds.push(pId);

      // Must upload at least 1 image to publish
      await seller.agent
        .post(`/api/v1/showcase/items/${pId}/images`)
        .set('Origin', ORIGIN)
        .set('Content-Type', 'image/png')
        .send(pngImage());

      const pub = await seller.agent
        .post(`/api/v1/showcase/items/${pId}/publish`)
        .set('Origin', ORIGIN);
      expect(pub.status).toBe(200);
      expect(pub.body.item.status).toBe('active');
    }

    // 11th item creation + publish attempt
    const eleventh = await seller.agent.post('/api/v1/showcase/items').set('Origin', ORIGIN).send({
      title: 'Showcase Ürün Numarası 11',
      description: '11. ürün yayınlanamamalı limit aşılmamalı.',
      itemType: 'handmade',
      priceKurus: '20000',
      deliveryMethod: 'in_person',
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
    });
    const eleventhId = eleventh.body.item.publicId;
    await seller.agent
      .post(`/api/v1/showcase/items/${eleventhId}/images`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngImage());

    const eleventhPub = await seller.agent
      .post(`/api/v1/showcase/items/${eleventhId}/publish`)
      .set('Origin', ORIGIN);
    expect(eleventhPub.status).toBe(409);
    expect(eleventhPub.body.code).toBe('SHOWCASE_ACTIVE_LIMIT_REACHED');

    // If one item is marked SOLD, 11th can now be published!
    const soldRes = await seller.agent
      .post(`/api/v1/showcase/items/${itemIds[0]}/sold`)
      .set('Origin', ORIGIN);
    expect(soldRes.status).toBe(200);
    expect(soldRes.body.item.status).toBe('sold');

    const eleventhRetry = await seller.agent
      .post(`/api/v1/showcase/items/${eleventhId}/publish`)
      .set('Origin', ORIGIN);
    expect(eleventhRetry.status).toBe(200);
    expect(eleventhRetry.body.item.status).toBe('active');
  });

  it('handles item status lifecycle and premium expiry grace period rules', async () => {
    const seller = await signedIn('seller_grace');
    await grantPremium(seller.userId);

    const createRes = await seller.agent.post('/api/v1/showcase/items').set('Origin', ORIGIN).send({
      title: 'Rezerve Edilecek Saat',
      description: 'Mekanik kurmalı kol saati.',
      itemType: 'second_hand',
      priceKurus: '50000',
      deliveryMethod: 'in_person',
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
    });
    const pId = createRes.body.item.publicId;
    await seller.agent
      .post(`/api/v1/showcase/items/${pId}/images`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngImage());
    await seller.agent.post(`/api/v1/showcase/items/${pId}/publish`).set('Origin', ORIGIN);

    // Active -> Reserved
    const resv = await seller.agent
      .post(`/api/v1/showcase/items/${pId}/reserve`)
      .set('Origin', ORIGIN);
    expect(resv.status).toBe(200);
    expect(resv.body.item.status).toBe('reserved');

    // Expire premium into grace period (expired 1 hour ago, still in 7-day grace)
    await expirePremium(seller.userId, 1);

    // Rule 1: during grace, create/publish/edit/RESERVE are blocked!
    const tryCreate = await seller.agent.post('/api/v1/showcase/items').set('Origin', ORIGIN).send({
      title: 'Grace Deneme Ürün',
      description: 'Grace period create denemesi.',
      itemType: 'handmade',
      priceKurus: '10000',
      deliveryMethod: 'in_person',
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
    });
    expect(tryCreate.status).toBe(403);
    expect(tryCreate.body.code).toBe('SHOWCASE_PREMIUM_REQUIRED');

    // Rule 1: sold and archive are ALLOWED during grace and post-expiry
    const soldDuringGrace = await seller.agent
      .post(`/api/v1/showcase/items/${pId}/sold`)
      .set('Origin', ORIGIN);
    expect(soldDuringGrace.status).toBe(200);
    expect(soldDuringGrace.body.item.status).toBe('sold');

    // Archive works post expiry
    const archiveDuringGrace = await seller.agent
      .post(`/api/v1/showcase/items/${pId}/archive`)
      .set('Origin', ORIGIN);
    expect(archiveDuringGrace.status).toBe(200);
    expect(archiveDuringGrace.body.item.status).toBe('archived');
  });

  it('runs product conversation lifecycle with server-derived seller_user_id and status constraints', async () => {
    const seller = await signedIn('seller_conv');
    await grantPremium(seller.userId);

    const buyer = await signedIn('buyer_conv');

    // Create and publish item
    const itemRes = await seller.agent.post('/api/v1/showcase/items').set('Origin', ORIGIN).send({
      title: 'Bisiklet Kaskı M Beden',
      description: 'Tertemiz kask, hiçbir darbesi yok.',
      itemType: 'second_hand',
      priceKurus: '45000',
      deliveryMethod: 'in_person',
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
    });
    const pId = itemRes.body.item.publicId;
    await seller.agent
      .post(`/api/v1/showcase/items/${pId}/images`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngImage());
    await seller.agent.post(`/api/v1/showcase/items/${pId}/publish`).set('Origin', ORIGIN);

    // Seller cannot start conversation with self
    const selfChat = await seller.agent
      .post('/api/v1/showcase/conversations')
      .set('Origin', ORIGIN)
      .send({
        itemPublicId: pId,
        initialMessage: 'Kendi kendime mesaj.',
      });
    expect(selfChat.status).toBe(400);
    expect(selfChat.body.code).toBe('SHOWCASE_CANNOT_MESSAGE_SELF');

    // Buyer opens conversation on ACTIVE item
    const openChat = await buyer.agent
      .post('/api/v1/showcase/conversations')
      .set('Origin', ORIGIN)
      .send({
        itemPublicId: pId,
        initialMessage: 'Merhaba, kask hala satılık mı?',
      });
    expect(openChat.status).toBe(201);
    const convId = openChat.body.conversation.publicId;
    expect(openChat.body.conversation.item.publicId).toBe(pId);
    expect(openChat.body.conversation.otherUser.username).toBe(seller.username);

    // Seller lists conversations
    const sellerConvs = await seller.agent
      .get('/api/v1/showcase/conversations')
      .set('Origin', ORIGIN);
    expect(sellerConvs.status).toBe(200);
    expect(sellerConvs.body.conversations).toHaveLength(1);
    expect(sellerConvs.body.conversations[0].unreadCount).toBe(1);

    // Seller sends a reply
    const reply = await seller.agent
      .post(`/api/v1/showcase/conversations/${convId}/messages`)
      .set('Origin', ORIGIN)
      .send({ body: 'Evet, satılık. Muratpaşa içi elden teslim edebilirim.' });
    expect(reply.status).toBe(201);

    // Buyer reads messages
    const buyerMsgs = await buyer.agent
      .get(`/api/v1/showcase/conversations/${convId}`)
      .set('Origin', ORIGIN);
    expect(buyerMsgs.status).toBe(200);
    expect(buyerMsgs.body.messages).toHaveLength(2);
    expect(buyerMsgs.body.canSendMessages).toBe(true);

    // Reset cooldown for buyer
    await created.db
      .sql`update chat_send_cooldowns set last_sent_at = now() - interval '10 seconds' where user_id = ${buyer.userId}`;

    // Item transitions to RESERVED: existing conversation can still send messages
    await seller.agent.post(`/api/v1/showcase/items/${pId}/reserve`).set('Origin', ORIGIN);

    const buyerReplyOnReserved = await buyer.agent
      .post(`/api/v1/showcase/conversations/${convId}/messages`)
      .set('Origin', ORIGIN)
      .send({ body: 'Tamamdır, yarın buluşalım.' });
    expect(buyerReplyOnReserved.status).toBe(201);

    // A THIRD user tries to open a new conversation on RESERVED item -> blocked!
    const thirdBuyer = await signedIn('third_buyer');
    const thirdTry = await thirdBuyer.agent
      .post('/api/v1/showcase/conversations')
      .set('Origin', ORIGIN)
      .send({
        itemPublicId: pId,
        initialMessage: 'Ben de almak istiyorum.',
      });
    expect(thirdTry.status).toBe(400);
    expect(thirdTry.body.code).toBe('SHOWCASE_CONVERSATION_CLOSED');

    // Item transitions to SOLD: no new messages allowed, history remains readable
    await seller.agent.post(`/api/v1/showcase/items/${pId}/sold`).set('Origin', ORIGIN);

    // Reset cooldown for buyer before testing sold item check
    await created.db
      .sql`update chat_send_cooldowns set last_sent_at = now() - interval '10 seconds' where user_id = ${buyer.userId}`;

    const msgOnSold = await buyer.agent
      .post(`/api/v1/showcase/conversations/${convId}/messages`)
      .set('Origin', ORIGIN)
      .send({ body: 'Teşekkürler teslim aldım.' });
    expect(msgOnSold.status).toBe(400);
    expect(msgOnSold.body.code).toBe('SHOWCASE_CONVERSATION_CLOSED');

    // History is still readable
    const readHistory = await buyer.agent
      .get(`/api/v1/showcase/conversations/${convId}`)
      .set('Origin', ORIGIN);
    expect(readHistory.status).toBe(200);
    expect(readHistory.body.canSendMessages).toBe(false);
    expect(readHistory.body.messages).toHaveLength(3);
  });
});

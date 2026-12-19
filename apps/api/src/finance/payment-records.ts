import type { DatabaseClient } from '@sosyospark/database';
import { paymentRecord, paymentResults, type PaymentSearch } from '@sosyospark/contracts';

const limit = 20;
type Filter = PaymentSearch | { ref: string } | { orderId: string };
async function rows(db: DatabaseClient, filter: Filter) {
  const sql = db.sql;
  const query = 'search' in filter ? filter : null;
  const ref = 'ref' in filter ? filter.ref : null;
  const orderId = 'orderId' in filter ? filter.orderId : null;
  const provider = orderId ? 'shopier' : query && query.provider !== 'all' ? query.provider : null;
  const search = query?.search || null;
  // The checking administrator is not a test buyer. Keep just one row per test order.
  return sql`with tests as (
  select distinct on (target_public_id) id,target_public_id,metadata->>'productId' product_id,created_at
  from finance_admin_audit_events where action='shopier.checkTestOrder' and target_public_id is not null
  order by target_public_id,created_at,id
 ), paid as (
  select public_id ref,provider::text provider,provider_payment_id order_id,user_id,organization_profile_id,
  purpose,product_snapshot->>'quantity' quantity,product_snapshot->>'durationDays' days,
  product_snapshot->>'productId' product_id,amount_kurus,currency,created_at,updated_at recorded_at,
  false test,null::timestamptz refunded_at,product_snapshot->'agreements' agreements
  from payment_intents where status='succeeded'
  union all
  select p.id,'google_play',p.order_id,c.user_id,c.organization_profile_id,
  case when c.quantity is null then 'premium_purchase' else 'participation_purchase' end,
  c.quantity::text,c.duration_days::text,c.product_id,p.amount_kurus,p.currency,c.created_at,p.created_at,p.is_test,p.refunded_at,null
  from mobile_store_purchases p join mobile_store_checkouts c on c.id=p.checkout_id
  union all
  select id,'shopier',target_public_id,null,null,'test',null,null,product_id,100,'TRY',created_at,created_at,true,null,null from tests
 )
 select p.ref,p.provider,p.order_id "orderId",p.purpose,p.quantity,p.days "durationDays",
 p.amount_kurus::text "amountKurus",p.currency,p.test,p.refunded_at "refundedAt",p.recorded_at "recordedAt",
 up.username,op.display_name organization
 ${
   query
     ? sql``
     : sql`,p.created_at "createdAt",p.product_id "productId",op.public_id "organizationId",
 nullif(concat_ws(' ',up.first_name,up.last_name),'') name,u.email,
 p.agreements->>'version' version,p.agreements->>'acceptedAt' "acceptedAt"`
 }
 from paid p left join users u on u.id=p.user_id left join user_profiles up on up.user_id=p.user_id
 left join organization_profiles op on op.id=p.organization_profile_id
 where (${ref}::uuid is null or p.ref=${ref}::uuid)
 and (${orderId}::text is null or p.order_id=${orderId})
 and (${provider}::text is null or p.provider=${provider})
 and (${search}::text is null or strpos(lower(concat_ws(' ',p.order_id,p.ref,up.username,up.first_name,up.last_name,u.email,op.display_name)),lower(${search}::text))>0)
 order by p.recorded_at desc,p.ref desc limit ${query ? limit + 1 : 1} offset ${query ? (query.page - 1) * limit : 0}`;
}
function iso(value: unknown) {
  return new Date(String(value instanceof Date ? value.toISOString() : value)).toISOString();
}
export async function listPayments(db: DatabaseClient, query: PaymentSearch) {
  const result = await rows(db, query);
  return paymentResults.parse({
    items: result.slice(0, limit).map((r) => ({
      ...r,
      recordedAt: iso(r.recordedAt),
      refundedAt: r.refundedAt ? iso(r.refundedAt) : null,
    })),
    more: result.length > limit,
  });
}
export async function findPayment(
  db: DatabaseClient,
  filter: { ref: string } | { orderId: string },
) {
  const [r] = await rows(db, filter);
  return r
    ? paymentRecord.parse({
        ...r,
        createdAt: iso(r.createdAt),
        recordedAt: iso(r.recordedAt),
        refundedAt: r.refundedAt ? iso(r.refundedAt) : null,
      })
    : null;
}

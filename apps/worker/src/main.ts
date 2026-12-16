import { buildDatabaseUrl, loadDatabaseEnv, loadWorkerEnv } from '@sosyospark/config';
import {
  archiveExpiredStories,
  createDatabaseClient,
  deactivateExpiredBoosts,
  dispatchEventReminders,
  dispatchPlanAlerts,
  dispatchEventCompletions,
  dispatchCampaignPublications,
} from '@sosyospark/database';
import { Queue, Worker } from 'bullmq';
import { createWorkerLogger } from './logger.js';
import { createRedisConnection, verifyRedisConnection } from './redis.js';

type DatabaseSql = ReturnType<typeof createDatabaseClient>['sql'];
// postgres-js transaction helper overloads are not exported through our database facade.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TransactionSql = any;

async function bootstrap(): Promise<void> {
  const env = loadWorkerEnv();
  const databaseEnv = loadDatabaseEnv();
  const logger = createWorkerLogger(env.LOG_LEVEL);
  const connection = createRedisConnection(env);
  const queueConnection = createRedisConnection(env);
  const database = createDatabaseClient({
    connectionString: buildDatabaseUrl(databaseEnv),
    max: 2,
  });

  connection.on('error', (error: Error) => {
    logger.error({
      msg: 'redis_error',
      error: error.message,
    });
  });

  connection.on('end', () => {
    logger.error({ msg: 'redis_connection_ended' });
  });

  queueConnection.on('error', (error: Error) => {
    logger.error({
      msg: 'redis_queue_error',
      error: error.message,
    });
  });

  queueConnection.on('end', () => {
    logger.error({ msg: 'redis_queue_connection_ended' });
  });

  try {
    await verifyRedisConnection(connection);
  } catch (error) {
    logger.error({
      msg: 'redis_unavailable_at_startup',
      error: error instanceof Error ? error.message : 'unknown',
    });
    connection.disconnect();
    queueConnection.disconnect();
    process.exit(1);
  }

  logger.info({
    msg: 'worker_ready',
    env: env.NODE_ENV,
    concurrency: env.WORKER_CONCURRENCY,
  });

  // Producer: interval işleri kuyruğa bırakır, aynı process'teki Worker tüketir.
  // Böylece BullMQ yolu (retry/backoff/gözlemlenebilirlik) gerçekten kullanılır.
  const auctionQueue = new Queue('sosyospark-auctions', { connection: queueConnection });

  const auctionWorker = new Worker(
    'sosyospark-auctions',
    async (job) => {
      if (job.name === 'auction.close_due') {
        const changed = await closeDueAuctions(database.sql);
        logger.info({ msg: 'auction_close_due_done', changed });
        return { changed };
      }
      if (job.name === 'auction.payment_deadline_due') {
        const changed = await defaultDuePayments(database.sql);
        logger.info({ msg: 'auction_payment_deadline_due_done', changed });
        return { changed };
      }
      logger.info({ msg: 'auction_job_ignored', jobName: job.name });
      return { ignored: true };
    },
    { connection, concurrency: Math.max(1, Math.min(env.WORKER_CONCURRENCY, 4)) },
  );

  const reconciliation = setInterval(() => {
    void Promise.all([
      auctionQueue.add('auction.close_due', {}, { removeOnComplete: true, removeOnFail: true }),
      auctionQueue.add(
        'auction.payment_deadline_due',
        {},
        { removeOnComplete: true, removeOnFail: true },
      ),
      dispatchEventReminders(database.sql),
      dispatchEventCompletions(database.sql),
      dispatchCampaignPublications(database.sql),
      archiveExpiredStories(database.sql),
      deactivateExpiredBoosts(database.sql),
      dispatchPlanAlerts(database.sql),
    ])
      .then(([, , reminders, completions, publications, archivedStories, expiredBoosts]) => {
        if (
          completions > 0 ||
          reminders > 0 ||
          publications.length > 0 ||
          archivedStories > 0 ||
          expiredBoosts > 0
        ) {
          logger.info({
            msg: 'worker_reconciliation_done',
            reminders,
            completions,
            publications: publications.length,
            archivedStories,
            expiredBoosts,
          });
        }
      })
      .catch((error: unknown) => {
        logger.error({
          msg: 'auction_reconciliation_failed',
          error: error instanceof Error ? error.message : 'unknown',
        });
      });
  }, 60_000);

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info({ msg: 'shutdown_started', signal });
    clearInterval(reconciliation);
    await auctionWorker.close();
    await auctionQueue.close();
    await database.close();
    connection.disconnect();
    queueConnection.disconnect();
    logger.info({ msg: 'shutdown_complete' });
    process.exit(0);
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

async function closeDueAuctions(sql: DatabaseSql): Promise<number> {
  const rows = await sql<{ id: string; status: string }[]>`
    update event_auctions
    set status = 'closed', updated_at = now()
    where status = 'open' and closes_at <= now()
    returning id, status
  `;
  for (const row of rows) {
    await sql`
      insert into auction_status_history (auction_id, from_status, to_status, reason)
      values (${row.id}, 'open', 'closed', 'auto_close_due')
    `;
  }
  return rows.length;
}

async function defaultDuePayments(sql: DatabaseSql): Promise<number> {
  return sql.begin(async (tx: TransactionSql) => {
    const rows = await tx<
      { auction_id: string; bid_id: string; organization_profile_id: string }[]
    >`
      update auction_payment_obligations apo
      set status = 'defaulted', defaulted_at = now(), updated_at = now()
      from event_auctions ea
      where apo.auction_id = ea.id
        and apo.status = 'pending'
        and ea.status = 'payment_pending'
        and apo.due_at <= now()
      returning apo.auction_id, apo.bid_id, apo.organization_profile_id
    `;
    for (const row of rows) {
      await tx`update auction_bids set status = 'payment_defaulted', updated_at = now() where id = ${row.bid_id}`;
      // API'deki markPaymentDefault ile aynı: default sonrası seçilmemiş teklifler yeniden
      // seçilebilir olmalı, aksi halde admin select-winner "Offer is not selectable" alır.
      await tx`
        update auction_bids set status = 'submitted', updated_at = now()
        where auction_id = ${row.auction_id} and status = 'not_selected'
      `;
      await tx`update event_auctions set status = 'payment_defaulted', updated_at = now() where id = ${row.auction_id}`;
      await tx`
        update event_host_provisional_winners
        set state = 'cancelled', payment_state = 'failed', cancelled_at = now(), updated_at = now()
        where hosting_round_id = ${row.auction_id}
          and source_bid_id = ${row.bid_id}
          and state = 'payment_pending'
      `;
      await tx`
        insert into auction_penalties (organization_profile_id, auction_id, bid_id, type, reason)
        values (${row.organization_profile_id}, ${row.auction_id}, ${row.bid_id}, 'payment_default', 'Payment deadline defaulted')
      `;
      await tx`
        insert into auction_status_history (auction_id, from_status, to_status, reason)
        values (${row.auction_id}, 'payment_pending', 'payment_defaulted', 'payment_deadline_due')
      `;
    }
    return rows.length;
  });
}

bootstrap().catch((error: unknown) => {
  console.error('Worker failed to start');
  if (error instanceof Error) {
    console.error(error.message);
  }
  process.exit(1);
});

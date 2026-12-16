'use client';

import Link from 'next/link';
import { Metric, MetricRow, Panel, PanelBody, PanelHead } from '../../components/ui';
import { authPath } from '../auth/routes';
import type { AuthRouteKey } from '../auth/routes';
import type { Locale } from '../locale';
import type { fetchAdminDashboard } from './admin-api';
import { adminLabels } from './admin-nav';
import { useIsSuperAdmin } from './admin-role';

const copy = {
  tr: {
    title: 'Öncelikli işler',
    lead: 'Bekleyen kararları doğrudan ilgili bölümden ele alın.',
    review: 'İlgi eşleştirmesi bekleyen gruplar',
    activity: 'Son 24 saat yönetim işlemi',
    failed: 'İncelenebilecek hata / ret',
    assignments: 'Yürürlükteki yönetim atamaları',
    monitor: 'Yönetici aktivitelerini incele',
  },
  en: {
    title: 'Priority work',
    lead: 'Open the relevant queue to handle pending decisions.',
    review: 'Groups awaiting interest review',
    activity: 'Management operations in 24 hours',
    failed: 'Errors / denials to review',
    assignments: 'Active management assignments',
    monitor: 'Review manager activity',
  },
  de: {
    title: 'Prioritäten',
    lead: 'Offene Entscheidungen direkt im zuständigen Bereich bearbeiten.',
    review: 'Gruppen mit offener Interessenprüfung',
    activity: 'Verwaltungsvorgänge in 24 Stunden',
    failed: 'Zu prüfende Fehler / Ablehnungen',
    assignments: 'Aktive Verwaltungsbefugnisse',
    monitor: 'Verwalteraktivitäten prüfen',
  },
};

export function AdminWorkload({
  data,
  locale,
}: {
  data: Awaited<ReturnType<typeof fetchAdminDashboard>>;
  locale: Locale;
}) {
  const text = copy[locale];
  const labels = adminLabels(locale);
  const superAdmin = useIsSuperAdmin();
  const tasks: { key: keyof typeof labels.nav; route: AuthRouteKey; count: number }[] = [
    { key: 'groups', route: 'adminGroups', count: data.summary.pendingGroups },
    { key: 'events', route: 'adminEvents', count: data.summary.pendingEvents },
    { key: 'organizations', route: 'adminOrganizations', count: data.summary.pendingOrganizations },
    { key: 'reports', route: 'adminReports', count: data.summary.openReports },
    { key: 'appeals', route: 'adminAppeals', count: data.summary.pendingAppeals },
  ];
  return (
    <div className="ss-stack">
      <Panel>
        <PanelHead
          title={locale === 'tr' ? 'Bugün işlem bekleyenler' : text.title}
          description={
            locale === 'tr'
              ? 'En eski talebin bulunduğu liste önce gösterilir. Karar için ilgili listeyi açın.'
              : text.lead
          }
        />
        <PanelBody>
          {!tasks.some((task) => task.count > 0) ? (
            <p>Bu kategorilerde bekleyen işlem yok.</p>
          ) : null}
          <div className="adm-workload-grid">
            {tasks
              .filter((task) => task.count > 0)
              .sort(
                (left, right) =>
                  (data.queue?.hours[right.key] ?? 0) - (data.queue?.hours[left.key] ?? 0) ||
                  right.count - left.count,
              )
              .map((task) => (
                <Link
                  key={task.key}
                  href={authPath(locale, task.route)}
                  className="adm-workload-card"
                >
                  <strong>{task.count}</strong>
                  <span>{labels.nav[task.key]}</span>
                  {data.queue && locale === 'tr' ? (
                    <small>
                      {data.queue.area} · En eski talep {data.queue.hours[task.key] ?? 0} saattir
                      bekliyor
                      {task.key === 'events' && data.queue.eventAt
                        ? ' · İlk etkinlik ' +
                          new Date(data.queue.eventAt).toLocaleString('tr-TR', {
                            timeZone: 'Europe/Istanbul',
                          })
                        : ''}
                    </small>
                  ) : null}
                  <span aria-hidden="true">→</span>
                </Link>
              ))}
          </div>
        </PanelBody>
      </Panel>
      {data.management ? (
        <MetricRow>
          <Link href={`${authPath(locale, 'adminGroups')}?reviewRequired=true`}>
            <Metric label={text.review} value={data.management.groupsNeedingInterestReview} />
          </Link>
          <Metric label={text.activity} value={data.management.recentManagementRequests} />
          <Metric label={text.failed} value={data.management.recentFailedRequests} />
        </MetricRow>
      ) : null}
      {superAdmin && data.management ? (
        <Panel>
          <PanelHead title={text.assignments} />
          <PanelBody>
            {!tasks.some((task) => task.count > 0) ? (
              <p>Bu kategorilerde bekleyen işlem yok.</p>
            ) : null}
            <div className="adm-workload-grid">
              <Link
                className="adm-workload-card"
                href={`${authPath(locale, 'adminCommunityProvince')}?tab=assignments`}
              >
                <strong>{data.management.activeProvinceAssignments}</strong>
                <span>{labels.nav.communityProvince}</span>
              </Link>
              <Link
                className="adm-workload-card"
                href={`${authPath(locale, 'adminCommunityDistrict')}?tab=assignments`}
              >
                <strong>{data.management.activeDistrictAssignments}</strong>
                <span>{labels.nav.communityDistrict}</span>
              </Link>
              <Link
                className="adm-workload-card"
                href={`${authPath(locale, 'adminCommunityGroup')}?tab=assignments`}
              >
                <strong>{data.management.activeGroupRepresentatives}</strong>
                <span>{labels.nav.communityGroup}</span>
              </Link>
            </div>
            <Link
              className="ss-button ss-button--secondary"
              href={authPath(locale, 'adminActivity')}
            >
              {text.monitor}
            </Link>
          </PanelBody>
        </Panel>
      ) : null}
    </div>
  );
}

import React, { useState } from 'react';
import { View } from 'react-native';
import {
  createCommunityApplicationRequestSchema,
  createModerationAppealSchema,
} from '@sosyospark/contracts';
import * as moderation from './reference-api/moderation';
import * as governance from './reference-api/governance';
import { fetchMyGroups } from './reference-api/groups';
import { Query, Tabs } from './screen-kit';
import { NativeForm, text, optionalText } from './native-form';
import { Button, Card, Txt } from './ui';
import { useApp } from './app-context';
import { useFeatureCopy } from './locale';

export function ReportForm({
  targetType,
  targetPublicId,
  onSent,
}: {
  targetType: moderation.ModerationTargetType;
  targetPublicId: string;
  onSent?: () => void;
}) {
  const [sent, setSent] = useState(false);
  return sent ? (
    <Card>
      <Txt translateText>Bildirimin moderasyon ekibine iletildi.</Txt>
    </Card>
  ) : (
    <Query
      embedded
      identity={`report-reasons/${targetPublicId}`}
      load={moderation.fetchReportReasons}
    >
      {(reasons) => (
        <NativeForm
          embedded
          title="Şikâyet et"
          fields={[
            {
              name: 'reasonCode',
              label: 'Gerekçe',
              kind: 'select',
              options: reasons.map((id) => ({
                id,
                name: {
                  spam: 'Spam',
                  harassment: 'Taciz',
                  hate_speech: 'Nefret söylemi',
                  violence: 'Şiddet',
                  sexual_content: 'Cinsel içerik',
                  fraud: 'Dolandırıcılık',
                  privacy: 'Gizlilik ihlali',
                  illegal: 'Yasa dışı içerik',
                  other: 'Diğer',
                }[id],
              })),
            },
            { name: 'description', label: 'Açıklama', kind: 'textarea', maxLength: 2000 },
          ]}
          submitLabel="Şikâyeti gönder"
          onSubmit={async (values) => {
            await moderation.createReport({
              targetType,
              targetPublicId,
              reasonCode: text(values, 'reasonCode') as moderation.ModerationReasonCode,
              description: text(values, 'description'),
            });
            setSent(true);
            onSent?.();
          }}
        />
      )}
    </Query>
  );
}
export function MyReportsPage() {
  const t = useFeatureCopy('safety');
  return (
    <Query identity="my-reports" load={() => moderation.fetchMyReports(50)}>
      {(reports) => (
        <>
          <Txt large>{t.reportsTitle}</Txt>
          <Txt muted>{t.reportsLead}</Txt>
          {reports.length ? (
            reports.map((report) => (
              <Card key={report.publicId}>
                <Txt>{report.targetSummary ?? t.unknownType}</Txt>
                <Txt muted>{report.status}</Txt>
                <Txt>{report.description}</Txt>
                {report.resolutionNote ? <Txt>{report.resolutionNote}</Txt> : null}
              </Card>
            ))
          ) : (
            <Card>
              <Txt muted>{t.emptyReports}</Txt>
            </Card>
          )}
        </>
      )}
    </Query>
  );
}
export function MyAppealsPage() {
  const t = useFeatureCopy('safety');
  return (
    <Query identity="my-appeals" load={() => moderation.fetchMyAppeals(50)}>
      {(appeals, refresh) => (
        <>
          <Txt large>{t.appealsTitle}</Txt>
          <Txt muted>{t.appealsLead}</Txt>
          <NativeForm
            embedded
            title={t.newAppeal}
            fields={[
              { name: 'sanctionPublicId', label: t.referenceLabel, hint: t.referenceHint },
              { name: 'message', label: t.messageLabel, kind: 'textarea', maxLength: 2000 },
            ]}
            submitLabel={t.submit}
            onSubmit={async (values) => {
              const body = createModerationAppealSchema.parse({
                sanctionPublicId: text(values, 'sanctionPublicId'),
                message: text(values, 'message'),
              });
              await moderation.createAppeal(body.sanctionPublicId, body.message);
              refresh();
            }}
          />
          {appeals.length ? (
            appeals.map((appeal) => (
              <Card key={appeal.publicId}>
                <Txt>{appeal.message}</Txt>
                <Txt muted>{appeal.status}</Txt>
                {appeal.reviewNote ? <Txt>{appeal.reviewNote}</Txt> : null}
              </Card>
            ))
          ) : (
            <Card>
              <Txt muted>{t.emptyAppeals}</Txt>
            </Card>
          )}
        </>
      )}
    </Query>
  );
}
export function GovernancePage() {
  const { user } = useApp();
  const [tab, setTab] = useState('applications');
  return (
    <Query
      identity="governance"
      load={async () => ({
        applications: await governance.fetchMyCommunityApplications(),
        assignments: await governance.fetchMyCommunityAssignments(),
        groups: (await fetchMyGroups({ limit: 30 })).groups,
      })}
    >
      {(data, refresh) => (
        <>
          <Txt large translateText>
            Yönetici başvuruları
          </Txt>
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { id: 'applications', label: 'Başvurularım' },
              { id: 'assignments', label: 'Görevlerim' },
              { id: 'new', label: 'Başvuru yap' },
            ]}
          />
          {tab === 'new' ? (
            <NativeForm
              embedded
              title="Topluluk görevi başvurusu"
              fields={[
                {
                  name: 'role',
                  label: 'Başvuru türü',
                  kind: 'select',
                  options: [
                    { id: 'group_representative', name: 'Grup temsilcisi' },
                    { id: 'district_representative', name: 'İlçe temsilcisi' },
                    { id: 'province_representative', name: 'İl temsilcisi' },
                  ],
                },
                {
                  name: 'groupSlug',
                  label: 'Grup',
                  kind: 'select',
                  visible: (v) => v.role === 'group_representative',
                  options: data.groups.map((g) => ({ id: g.slug, name: g.name })),
                },
                {
                  name: 'statement',
                  label: 'Başvuru açıklaması',
                  kind: 'textarea',
                  maxLength: 2000,
                },
                { name: 'experience', label: 'Deneyim', kind: 'textarea', maxLength: 2000 },
              ]}
              onSubmit={async (values) => {
                await governance.createCommunityApplication(
                  createCommunityApplicationRequestSchema.parse({
                    role: text(values, 'role'),
                    statement: text(values, 'statement'),
                    experience: optionalText(values, 'experience'),
                    ...(values.role === 'group_representative'
                      ? { groupSlug: text(values, 'groupSlug') }
                      : {
                          provinceId: user.location?.provinceId,
                          ...(values.role === 'district_representative'
                            ? { districtId: user.location?.districtId }
                            : {}),
                        }),
                  }),
                );
                refresh();
              }}
            />
          ) : null}
          {tab === 'applications' ? (
            data.applications.length ? (
              data.applications.map((application) => (
                <Card key={application.publicId}>
                  <Txt>
                    {application.group?.name ??
                      application.district?.name ??
                      application.province?.name}
                  </Txt>
                  <Txt>{application.statement}</Txt>
                  <Txt muted>{application.status}</Txt>
                  <Txt>{application.reviewReason}</Txt>
                </Card>
              ))
            ) : (
              <Card>
                <Txt muted translateText>
                  Henüz bir başvurun yok.
                </Txt>
              </Card>
            )
          ) : null}
          {tab === 'assignments' ? (
            data.assignments.length ? (
              data.assignments.map((assignment) => (
                <Card key={assignment.publicId}>
                  <Txt>
                    {assignment.group?.name ??
                      assignment.district?.name ??
                      assignment.province?.name}
                  </Txt>
                  <Txt muted>{assignment.role}</Txt>
                </Card>
              ))
            ) : (
              <Card>
                <Txt muted translateText>
                  Atanmış bir görevin yok.
                </Txt>
              </Card>
            )
          ) : null}
        </>
      )}
    </Query>
  );
}

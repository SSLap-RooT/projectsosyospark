import {
  WeeklyQuestionRoute,
  weeklyMetadata,
} from '../../../../features/neighborhoods/weekly-route';
export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return weeklyMetadata('de', (await params).id);
}
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <WeeklyQuestionRoute locale="de" id={(await params).id} />;
}

import { redirect } from 'next/navigation';
import { redirectIfAuthenticated } from '../features/auth/require-auth';
import { authPath } from '../features/auth/routes';

export const dynamic = 'force-dynamic';

/** Resolve the public entry point through the existing session-aware auth flow. */
export default async function HomePage() {
  await redirectIfAuthenticated('tr');
  redirect(authPath('tr', 'login'));
}

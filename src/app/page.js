import { redirect } from 'next/navigation';
import { loadSession } from '@/lib/session';
import { BOOKING_PATH } from '@/lib/returnTo';
import { isAdminRole } from './stores/useAuthStore';
import ClientWrapper from './components/ClientWrapper';

// `/` is Protokolle; `/?app=f` opens Finanzen. Booking lives at /booking.
// The session is loaded here and rendered into the HTML, so the client starts
// with it instead of fetching /api/auth/session first.
export default async function Home({ searchParams }) {
  const [{ app }, session] = await Promise.all([searchParams, loadSession()]);

  if (!session.user) redirect('/login');
  // The workspace cookie points at a workspace the user is no longer in.
  if (!session.workspace) redirect('/workspace');
  // Members only have Booking; send them there before anything renders.
  if (!isAdminRole(session.role)) redirect(BOOKING_PATH);

  return (
    <ClientWrapper initialApp={app === 'f' ? 'f' : 'p'} initialSession={session} />
  );
}

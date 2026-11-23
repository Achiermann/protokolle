import { redirect } from 'next/navigation';
import { loadSession } from '@/lib/session';
import { BOOKING_PATH, withNext } from '@/lib/returnTo';
import ClientWrapper from '../components/ClientWrapper';

// Booking app; also the start page of the Booking PWA. The session is
// rendered into the HTML (see page.js).
export default async function BookingPage() {
  const session = await loadSession();

  if (!session.user) redirect(withNext('/login', BOOKING_PATH));
  if (!session.workspace) redirect(withNext('/workspace', BOOKING_PATH));

  return <ClientWrapper initialApp="b" initialSession={session} />;
}

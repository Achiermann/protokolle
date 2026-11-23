import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/db/supabase-server';
import { loadSession } from '@/lib/session';
import { loadBooking } from '@/lib/initialData';
import { BOOKING_PATH, withNext } from '@/lib/returnTo';
import ClientWrapper from '../components/ClientWrapper';

// Booking app; also the start page of the Booking PWA. Session and booking
// data are loaded in parallel and rendered into the HTML (see page.js).
export default async function BookingPage() {
  const workspaceId = (await cookies()).get('workspace_id')?.value;

  const [session, initialBooking] = await Promise.all([
    loadSession(),
    workspaceId
      ? createSupabaseServerClient()
          .then((supabase) => loadBooking(supabase, workspaceId))
          .catch(() => null)
      : null,
  ]);

  if (!session.user) redirect(withNext('/login', BOOKING_PATH));
  if (!session.workspace) redirect(withNext('/workspace', BOOKING_PATH));

  return (
    <ClientWrapper
      initialApp="b"
      initialSession={session}
      initialBooking={initialBooking}
    />
  );
}

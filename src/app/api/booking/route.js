import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/db/supabase-server";
import { cookies } from "next/headers";
import { loadBooking } from "@/lib/initialData";

// Booking app: everything the b-app shows for the active workspace in one
// round trip — venues, booking projects and all their shows.

// GET /api/booking
export async function GET() {
  try {
    const cookieStore = await cookies();
    const workspaceId = cookieStore.get("workspace_id")?.value;

    if (!workspaceId) {
      return NextResponse.json(
        {
          error: { code: "NO_WORKSPACE", message: "Kein Workspace ausgewählt" },
        },
        { status: 400 },
      );
    }

    const supabase = await createSupabaseServerClient();
    return NextResponse.json(await loadBooking(supabase, workspaceId));
  } catch (error) {
    return NextResponse.json(
      {
        error: {
          code: "FETCH_ERROR",
          message: error.message || "Failed to fetch booking data",
        },
      },
      { status: 500 },
    );
  }
}

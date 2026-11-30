// Server-only: event reviews. Guests rate an event after it ends; reviews show
// on the recap page once approved in the dashboard.
import "server-only";
import { db, unwrap } from "@/src/lib/supabase/admin";
import { hmac, safeEqual } from "@/src/lib/signing";
import { type EventReviewPublic, eventUrl } from "@/src/lib/events";

/** The private review link in a guest's follow-up email identifies their RSVP. */
export function reviewToken(rsvpId: string) {
  return `${rsvpId}.${hmac(`event-review|${rsvpId}`).slice(0, 24)}`;
}

export function reviewLink(slug: string, rsvpId: string) {
  return `${eventUrl(slug)}?review=${encodeURIComponent(reviewToken(rsvpId))}#review`;
}

/** The RSVP id inside a valid review token, or null. */
export function rsvpIdFromToken(token?: string | null) {
  const [id, sig] = String(token || "").split(".");
  if (!id || !sig) return null;
  return safeEqual(reviewToken(id), `${id}.${sig}`) ? id : null;
}

/** Approved reviews for the recap page, newest first (first names only). Never throws. */
export async function listApprovedEventReviews(eventId: string): Promise<EventReviewPublic[]> {
  try {
    const rows = unwrap(
      await db()
        .from("event_reviews")
        .select("_id:id, name, rating, comment, createdAt:created_at")
        .eq("event_id", eventId)
        .eq("approved", true)
        .order("created_at", { ascending: false })
        .limit(60),
      "Loading event reviews"
    ) as EventReviewPublic[];
    return rows.map((r) => ({ ...r, name: String(r.name || "").trim().split(/\s+/)[0] || "A guest" }));
  } catch (err) {
    console.error("Event reviews failed to load:", err);
    return [];
  }
}

/** Who a review link belongs to, for pre-filling the form. */
export async function reviewInvite(eventId: string, token?: string | null) {
  const rsvpId = rsvpIdFromToken(token);
  if (!rsvpId) return null;
  try {
    const row = unwrap(
      await db().from("rsvps").select("name, eventId:event_id").eq("id", rsvpId).maybeSingle(),
      "Loading the review invite"
    ) as { name: string | null; eventId: string } | null;
    if (!row || row.eventId !== eventId) return null;
    return { token: String(token), name: String(row.name || "").trim() };
  } catch {
    return null;
  }
}

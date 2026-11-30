"use server";

import { db, isSupabaseConfigured, unwrap } from "@/src/lib/supabase/admin";
import { isEventPast } from "@/src/lib/events";
import { getEventSummaryById } from "@/src/lib/eventsData";
import { rsvpIdFromToken } from "@/src/lib/eventReviews";
import { sendStoreAlert } from "@/src/app/actions/email";

export type EventReviewInput = {
  eventId: string;
  /** From the link in the follow-up email */
  token?: string;
  /** Or the ticket code from their RSVP email */
  ticketCode?: string;
  name: string;
  rating: number;
  comment: string;
};

export async function submitEventReview(input: EventReviewInput): Promise<{ success: boolean; message: string }> {
  const name = String(input.name || "").trim().slice(0, 80);
  const comment = String(input.comment || "").trim().slice(0, 1500);
  const rating = Math.min(5, Math.max(1, Math.round(Number(input.rating) || 0)));
  if (!name) return { success: false, message: "Please add your name." };
  if (!Number(input.rating)) return { success: false, message: "Please choose a star rating." };
  if (comment.length < 3) return { success: false, message: "Please tell us a little about it." };
  if (!isSupabaseConfigured()) return { success: false, message: "Reviews are unavailable right now. Please try again later." };

  try {
    const event = await getEventSummaryById(String(input.eventId || ""));
    if (!event) return { success: false, message: "This event could not be found." };
    if (!isEventPast(event)) return { success: false, message: "Reviews open once the event is over." };

    // Only guests can review: through their email link, or with their ticket code
    let rsvp: { id: string } | null = null;
    const fromToken = rsvpIdFromToken(input.token);
    if (fromToken) {
      rsvp = unwrap(
        await db().from("rsvps").select("id").eq("id", fromToken).eq("event_id", event._id).maybeSingle(),
        "Checking the guest"
      ) as { id: string } | null;
    } else {
      const code = String(input.ticketCode || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
      if (!code) return { success: false, message: "Please enter the ticket code from your RSVP email." };
      rsvp = unwrap(
        await db().from("rsvps").select("id").eq("event_id", event._id).eq("ticket_code", code).limit(1).maybeSingle(),
        "Checking the ticket"
      ) as { id: string } | null;
    }
    if (!rsvp) return { success: false, message: "We couldn't find that ticket for this event. Please check the code in your RSVP email." };

    const { error } = await db().from("event_reviews").insert({ event_id: event._id, rsvp_id: rsvp.id, name, rating, comment, approved: false });
    if (error) {
      if (error.code === "23505") return { success: false, message: "You've already reviewed this event. Thank you!" };
      throw error;
    }

    await sendStoreAlert({
      subject: `New event review to approve: ${event.title}`,
      heading: "A guest reviewed your event",
      rows: [
        ["Event", event.title],
        ["From", name],
        ["Rating", `${rating} out of 5`],
      ],
      quote: comment,
      linkPath: "/admin/reviews?type=events",
      linkLabel: "Review and approve",
      tag: "store-new-event-review",
    });

    return { success: true, message: "Thank you! Your review will appear once we've had a look." };
  } catch (err) {
    console.error("submitEventReview failed:", err);
    return { success: false, message: "Something went wrong. Please try again." };
  }
}

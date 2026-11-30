// Server-only emails about shared wishlists and carts:
//  - "ready to share": a day after the link is created, once per list (daily job)
//  - gift milestones: when the 3rd gift is bought, and when every item is bought
import { db, unwrap } from "@/src/lib/supabase/admin";
import { SITE_URL } from "@/src/lib/events";
import { sendGiftMilestoneEmail, sendListCreatedEmail } from "@/src/lib/mailer";
import { emailManageToken, loadListDoc, type ListDoc } from "@/src/lib/sharedLists";
import type { Budget } from "@/src/lib/automations";

const DAY = 86_400_000;

function links(doc: Pick<ListDoc, "_id" | "publicId">) {
  const shareUrl = `${SITE_URL}/list/${doc.publicId}`;
  return { shareUrl, manageUrl: `${shareUrl}?manage=${emailManageToken(doc._id)}` };
}

/** Claims a "sent" column so two runs can't both send the same email. */
async function claim(listId: string, column: string) {
  const rows = unwrap(
    await db()
      .from("shared_lists")
      .update({ [column]: new Date().toISOString() })
      .eq("id", listId)
      .is(column, null)
      .select("id"),
    "Recording the list email"
  ) as { id: string }[];
  return rows.length > 0;
}

/** Daily: the "your list is ready to share" email, a day after the link was made. */
export async function sendListShareEmails(budget: Budget) {
  const stats = { sent: 0, failed: 0 };
  const due = unwrap(
    await db()
      .from("shared_lists")
      .select("_id:id, kind, publicId:public_id, ownerName:owner_name, ownerEmail:owner_email")
      .is("share_email_sent_at", null)
      .eq("active", true)
      .not("owner_email", "is", null)
      .lt("created_at", new Date(Date.now() - DAY).toISOString())
      .limit(100),
    "Loading lists to email"
  ) as Pick<ListDoc, "_id" | "kind" | "publicId" | "ownerName" | "ownerEmail">[];

  for (const list of due) {
    if (!budget.take()) break;
    if (!(await claim(list._id, "share_email_sent_at"))) continue;
    const ok = await sendListCreatedEmail({
      to: list.ownerEmail!,
      ownerName: list.ownerName || "",
      kind: list.kind,
      ...links(list),
    });
    if (ok) stats.sent++;
    else {
      stats.failed++;
      // Let tomorrow's run try again
      unwrap(await db().from("shared_lists").update({ share_email_sent_at: null }).eq("id", list._id), "Retrying the list email");
    }
  }
  return stats;
}

/** After a gift is bought: celebrate the 3rd gift, and the whole wishlist being bought. Each once. */
export async function sendGiftMilestones(publicId: string) {
  const doc = await loadListDoc(publicId);
  if (!doc || doc.kind !== "wishlist" || !doc.ownerEmail) return;
  const items = doc.items || [];
  const bought = items.filter((i) => i.purchased).length;
  if (!items.length || bought === 0) return;

  const cleared = bought === items.length;
  const { manageUrl } = links(doc);
  const send = async (milestone: "three" | "cleared") => {
    const ok = await sendGiftMilestoneEmail({ to: doc.ownerEmail!, ownerName: doc.ownerName || "", milestone, manageUrl });
    // Not sent: free the slot so the next gift tries again
    if (!ok) {
      const column = milestone === "three" ? "three_gifts_email_at" : "cleared_email_at";
      unwrap(await db().from("shared_lists").update({ [column]: null }).eq("id", doc._id), "Retrying the gift email");
    }
  };

  if (cleared) {
    // Reaching 3 and clearing the list in one go sends just the bigger news
    if (bought >= 3) await claim(doc._id, "three_gifts_email_at");
    if (await claim(doc._id, "cleared_email_at")) await send("cleared");
  } else if (bought >= 3 && (await claim(doc._id, "three_gifts_email_at"))) {
    await send("three");
  }
}

import Link from "next/link";
import { db, unwrap } from "@/src/lib/supabase/admin";
import { formatDate } from "@/src/lib/admin/format";
import { EmptyState, FilterTabs, PageHeader } from "@/src/components/admin/blocks";
import { Badge, Card } from "@/src/components/admin/ui";
import ReviewActions from "./ReviewActions";
import { requireAdmin } from "@/src/lib/admin/auth";

export const metadata = { title: "Reviews" };

type Row = {
  id: string;
  name: string;
  rating: number;
  title: string | null;
  comment: string;
  approved: boolean;
  created_at: string;
  product: { id: string; name: string; slug: string } | null;
};

type EventRow = {
  id: string;
  name: string;
  rating: number;
  comment: string;
  approved: boolean;
  created_at: string;
  event: { id: string; title: string } | null;
};

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<{ show?: string; type?: string }> }) {
  await requireAdmin();
  const { show: raw, type: rawType } = await searchParams;
  const type = rawType === "events" ? "events" : "products";

  // Product reviews and event reviews share one list shape here
  const [productRows, eventRows] = await Promise.all([
    db()
      .from("reviews")
      .select("id, name, rating, title, comment, approved, created_at, product:products(id, name, slug)")
      .order("created_at", { ascending: false })
      .limit(500)
      .then((r) => unwrap(r, "Loading reviews") as unknown as Row[]),
    db()
      .from("event_reviews")
      .select("id, name, rating, comment, approved, created_at, event:events(id, title)")
      .order("created_at", { ascending: false })
      .limit(500)
      .then((r) => (r.error ? [] : (r.data as unknown as EventRow[]))),
  ]);
  const all: (Row & { event?: EventRow["event"] })[] =
    type === "events" ? eventRows.map((r) => ({ ...r, title: null, product: null })) : productRows;
  const waitingProducts = productRows.filter((r) => !r.approved).length;
  const waitingEvents = eventRows.filter((r) => !r.approved).length;
  const base = type === "events" ? "/admin/reviews?type=events" : "/admin/reviews";
  const withShow = (v: string) => (v === "waiting" ? base : `${base}${base.includes("?") ? "&" : "?"}show=${v}`);

  const waiting = all.filter((r) => !r.approved);
  const show = raw === "published" || raw === "all" ? raw : "waiting";
  const reviews = show === "waiting" ? waiting : show === "published" ? all.filter((r) => r.approved) : all;

  return (
    <>
      <PageHeader title="Reviews" description="Reviews only show on the shop or the event page after you approve them." />

      <div className="mb-4 flex flex-col gap-3">
        <FilterTabs
          tabs={[
            { value: "products", label: "Product reviews", count: waitingProducts },
            { value: "events", label: "Event reviews", count: waitingEvents },
          ]}
          current={type}
          hrefFor={(v) => (v === "events" ? "/admin/reviews?type=events" : "/admin/reviews")}
        />
        <FilterTabs
          tabs={[
            { value: "waiting", label: "Waiting for approval", count: waiting.length },
            { value: "published", label: type === "events" ? "On the event page" : "On the shop" },
            { value: "all", label: "All" },
          ]}
          current={show}
          hrefFor={withShow}
        />
      </div>

      <Card padded={false}>
        {reviews.length === 0 ? (
          <EmptyState
            title={show === "waiting" ? "You're all caught up" : "No reviews yet"}
            text={
              show === "waiting"
                ? "New reviews will wait here for you to approve."
                : type === "events"
                  ? "Reviews guests leave on an event's page after it ends will appear here."
                  : "Reviews customers leave on product pages will appear here."
            }
          />
        ) : (
          <ul className="divide-y divide-neutral-100">
            {reviews.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="tracking-tight text-amber-500" aria-label={`${r.rating} out of 5 stars`}>
                      {"★".repeat(r.rating)}
                      <span className="text-neutral-300">{"★".repeat(Math.max(0, 5 - r.rating))}</span>
                    </span>
                    <span className="font-medium text-neutral-900">{r.name}</span>
                    {r.approved ? <Badge tone="green">{type === "events" ? "On the event page" : "On the shop"}</Badge> : <Badge tone="amber">Waiting</Badge>}
                  </p>
                  {r.title && r.title !== "Customer Review" && <p className="mt-1.5 text-sm font-medium text-neutral-800">{r.title}</p>}
                  <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-neutral-700">{r.comment}</p>
                  <p className="mt-2 text-xs text-neutral-500">
                    {formatDate(r.created_at)}
                    {r.product && (
                      <>
                        {" · on "}
                        <Link href={`/admin/products/${r.product.id}`} className="text-brand-beryl hover:underline">
                          {r.product.name}
                        </Link>
                      </>
                    )}
                    {r.event && (
                      <>
                        {" · on "}
                        <Link href={`/admin/events/${r.event.id}`} className="text-brand-beryl hover:underline">
                          {r.event.title}
                        </Link>
                      </>
                    )}
                  </p>
                </div>
                <ReviewActions id={r.id} approved={r.approved} name={r.name} kind={type === "events" ? "event" : "product"} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

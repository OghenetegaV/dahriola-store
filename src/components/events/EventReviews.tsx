"use client";

// Guest reviews on an event's recap page: approved reviews, then a form for
// guests to add theirs (through their email link, or with their ticket code).
import { useState } from "react";
import { motion } from "framer-motion";
import { Check, Loader2, Star } from "lucide-react";
import { submitEventReview } from "@/src/app/actions/eventReviews";
import type { EventReviewPublic } from "@/src/lib/events";

const input =
  "w-full rounded-xl border border-neutral-200 bg-white px-4 py-3 text-sm text-neutral-900 outline-none placeholder:text-neutral-400 focus:border-neutral-400";
const label = "mb-1.5 ml-1 block text-[9px] font-bold uppercase tracking-widest text-neutral-400";

function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} className={n <= value ? "fill-amber-400 text-amber-400" : "text-neutral-300"} />
      ))}
    </span>
  );
}

export default function EventReviews({
  eventId,
  reviews,
  invite,
}: {
  eventId: string;
  reviews: EventReviewPublic[];
  invite?: { token: string; name: string } | null;
}) {
  const [form, setForm] = useState({ name: invite?.name || "", ticketCode: "", rating: 0, comment: "" });
  const [hover, setHover] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const average = reviews.length ? reviews.reduce((n, r) => n + r.rating, 0) / reviews.length : 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const res = await submitEventReview({ eventId, token: invite?.token, ...form });
      if (res.success) setDone(res.message);
      else setError(res.message);
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="review" className="relative scroll-mt-24 pb-24">
      <div className="relative z-10 mx-auto max-w-6xl px-6">
        <div
          className={
            reviews.length > 0
              ? "flex flex-col gap-2 md:flex-row md:items-end md:justify-between"
              : "flex flex-col items-center gap-2 text-center"
          }
        >
          <div>
            <span className="text-[10px] uppercase tracking-[0.45em] text-brand-beryl">From our guests</span>
            <h2 className="mt-3 font-display text-3xl md:text-5xl">How was it?</h2>
          </div>
          {reviews.length > 0 && (
            <p className="flex items-center gap-2 text-sm text-neutral-600">
              <Stars value={Math.round(average)} />
              {average.toFixed(1)} from {reviews.length} review{reviews.length === 1 ? "" : "s"}
            </p>
          )}
        </div>

        {/* No reviews yet: just the form, centred like the rest of the page */}
        <div className={reviews.length > 0 ? "mt-8 grid gap-6 lg:grid-cols-5" : "mx-auto mt-8 max-w-xl"}>
          {reviews.length > 0 && (
            <ul className="space-y-4 lg:col-span-3">
              {reviews.map((r, i) => (
                <motion.li
                  key={r._id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: Math.min(i, 6) * 0.05 }}
                  className="rounded-2xl border border-neutral-200 bg-white p-6"
                >
                  <Stars value={r.rating} />
                  <p className="mt-3 whitespace-pre-line font-display text-lg leading-snug text-neutral-900">“{r.comment}”</p>
                  <p className="mt-3 text-[11px] uppercase tracking-[0.25em] text-neutral-500">{r.name}</p>
                </motion.li>
              ))}
            </ul>
          )}

          <div className={reviews.length > 0 ? "lg:col-span-2" : ""}>
            <div className="rounded-2xl border border-neutral-200 bg-[#F6F4EF] p-6 md:p-8 lg:sticky lg:top-28">
              {done ? (
                <div className="py-6 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-brand-beryl/10 text-brand-beryl">
                    <Check size={20} />
                  </div>
                  <p className="mt-4 text-sm leading-6 text-neutral-700">{done}</p>
                </div>
              ) : (
                <form onSubmit={submit} className="space-y-4">
                  <div>
                    <p className="font-display text-2xl text-neutral-900">Were you there?</p>
                    <p className="mt-1 text-sm text-neutral-500">Tell us how it went. Your review shows here once we&apos;ve had a look.</p>
                  </div>

                  <div>
                    <span className={label}>Your rating</span>
                    <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          aria-label={`${n} star${n > 1 ? "s" : ""}`}
                          onMouseEnter={() => setHover(n)}
                          onClick={() => setForm((f) => ({ ...f, rating: n }))}
                          className="p-0.5"
                        >
                          <Star size={26} className={n <= (hover || form.rating) ? "fill-amber-400 text-amber-400" : "text-neutral-300"} />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="review-name" className={label}>Your name</label>
                    <input id="review-name" required maxLength={80} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className={input} placeholder="Only your first name is shown" />
                  </div>

                  {!invite && (
                    <div>
                      <label htmlFor="review-ticket" className={label}>Ticket code</label>
                      <input
                        id="review-ticket"
                        required
                        maxLength={12}
                        value={form.ticketCode}
                        onChange={(e) => setForm((f) => ({ ...f, ticketCode: e.target.value.toUpperCase() }))}
                        className={`${input} font-mono tracking-[0.2em]`}
                        placeholder="From your RSVP email"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="review-comment" className={label}>Your review</label>
                    <textarea
                      id="review-comment"
                      required
                      rows={4}
                      maxLength={1500}
                      value={form.comment}
                      onChange={(e) => setForm((f) => ({ ...f, comment: e.target.value }))}
                      className={`${input} resize-none`}
                      placeholder="What did you love? What should we do next time?"
                    />
                  </div>

                  {error && <p className="text-sm text-red-600">{error}</p>}

                  <button
                    type="submit"
                    disabled={busy}
                    className="flex h-12 w-full items-center justify-center rounded-full bg-neutral-950 text-[11px] font-bold uppercase tracking-[0.2em] text-white transition hover:bg-neutral-800 disabled:opacity-60"
                  >
                    {busy ? <Loader2 size={16} className="animate-spin" /> : "Send my review"}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

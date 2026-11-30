"use client";

import { useRouter } from "next/navigation";
import { deleteReview, setReviewApproved } from "@/src/app/admin/actions/catalog";
import { deleteEventReview, setEventReviewApproved } from "@/src/app/admin/actions/events";
import ConfirmDelete from "@/src/components/admin/ConfirmDelete";
import { Button, useAction } from "@/src/components/admin/ui";

export default function ReviewActions({
  id,
  approved,
  name,
  kind = "product",
}: {
  id: string;
  approved: boolean;
  name: string;
  kind?: "product" | "event";
}) {
  const router = useRouter();
  const { busy, run } = useAction();
  const where = kind === "event" ? "the event page" : "the shop";
  const approve = kind === "event" ? setEventReviewApproved : setReviewApproved;
  const remove = kind === "event" ? deleteEventReview : deleteReview;
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <Button
        size="sm"
        variant={approved ? "secondary" : "primary"}
        loading={busy}
        onClick={async () => {
          const res = await run(() => approve(id, !approved), approved ? `Review hidden from ${where}.` : `Review approved. It's now on ${where}.`);
          if (res?.ok) router.refresh();
        }}
      >
        {approved ? "Hide" : "Approve"}
      </Button>
      <ConfirmDelete iconOnly action={() => remove(id)} title="Delete this review?" successText="Review deleted." text={<>The review from <strong>{name}</strong> will be removed for good.</>} />
    </div>
  );
}

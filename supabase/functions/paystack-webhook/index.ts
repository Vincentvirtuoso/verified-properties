import { verifySignature } from "../_shared/paystack.ts";
import {
  startSubscription,
  updateBySubscription,
  GRACE_DAYS,
} from "../_shared/subscriptions.ts";
import { activateBoost } from "../_shared/boosts.ts";
import { activateJvPurchase } from "../_shared/jv.ts";

Deno.serve(async (req) => {
  const body = await req.text();
  if (!(await verifySignature(body, req.headers.get("x-paystack-signature")))) {
    return new Response("invalid signature", { status: 401 });
  }

  const event = JSON.parse(body);
  const d = event.data;

  switch (event.event) {
    case "charge.success":
      if (d.metadata?.purpose === "listing_boost") {
        await activateBoost(d);
        break;
      }
      if (d.metadata?.purpose === "jv_access") {
        await activateJvPurchase(d);
        break;
      }
      if (d.metadata?.purpose === "ai_trial") await startSubscription(d, true);
      if (d.metadata?.purpose === "ai_start") await startSubscription(d, false);
      break;

    case "invoice.update":
      if (d.paid !== true || !d.subscription?.subscription_code) break;
      await updateBySubscription(d.subscription.subscription_code, {
        status: "active",
        current_period_end: d.subscription.next_payment_date,
        grace_until: null,
      });
      break;

    case "invoice.payment_failed":
      if (!d.subscription?.subscription_code) break;
      await updateBySubscription(d.subscription.subscription_code, {
        status: "past_due",
        grace_until: new Date(
          Date.now() + GRACE_DAYS * 86_400_000,
        ).toISOString(),
      });
      break;

    case "subscription.disable":
      // Status only. current_period_end stays, so access runs to the end of
      // the paid period. The access check should treat "canceled" with a
      // future period end as still active.
      await updateBySubscription(d.subscription_code, { status: "canceled" });
      break;
  }

  return new Response("ok", { status: 200 });
});

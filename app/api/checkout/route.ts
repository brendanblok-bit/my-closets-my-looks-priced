import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";

export async function POST(req: NextRequest) {
  try {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) {
      return NextResponse.json(
        {
          error:
            "Stripe is not configured yet. Add STRIPE_SECRET_KEY and your Price IDs to .env.local to activate live checkout."
        },
        { status: 503 }
      );
    }

    const stripe = new Stripe(secretKey);
    const body = await req.json();
    const { plan } = body as { plan: "app_unlock" | "credits_25" };

    const priceId =
      plan === "app_unlock"
        ? process.env.STRIPE_PRICE_APP_UNLOCK
        : process.env.STRIPE_PRICE_CREDITS_25;

    if (!priceId) {
      return NextResponse.json(
        { error: `Missing Stripe Price ID in .env.local for plan "${plan}".` },
        { status: 400 }
      );
    }

    const origin = req.headers.get("origin") || "http://localhost:3000";
    const creditsToAdd = plan === "app_unlock" ? "50" : "25";

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{ price: priceId, quantity: 1 }],
      metadata: {
        plan,
        credits_to_add: creditsToAdd
      },
      success_url: `${origin}/pricing?status=success&plan=${plan}`,
      cancel_url: `${origin}/pricing?status=canceled`
    });

    return NextResponse.json({ url: session.url });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
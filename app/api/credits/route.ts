import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export async function GET() {
  try {
    const { rows } = await query<{ credits_remaining: number; monthly_allowance: number }>(
      "SELECT credits_remaining, monthly_allowance FROM account_credits WHERE id = 'default'"
    );
    const row = rows[0];

    return NextResponse.json({
      credits_remaining: row?.credits_remaining ?? 0,
      monthly_allowance: row?.monthly_allowance ?? 25
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
import { NextRequest, NextResponse } from "next/server";

const fallbackRegion = process.env.NEXT_PUBLIC_FIREBASE_FUNCTIONS_REGION || "us-central1";
const fallbackProject = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const computedBaseUrl = fallbackProject ? `https://${fallbackRegion}-${fallbackProject}.cloudfunctions.net` : undefined;
const FUNCTIONS_BASE_URL = process.env.FIREBASE_FUNCTIONS_BASE_URL || process.env.NEXT_PUBLIC_FIREBASE_FUNCTIONS_BASE_URL || computedBaseUrl;

const missingConfigResponse = NextResponse.json(
  { error: "FIREBASE_FUNCTIONS_BASE_URL is not configured." },
  { status: 500 },
);

async function forwardCallable(authorization: string) {
  if (!FUNCTIONS_BASE_URL) {
    return missingConfigResponse;
  }

  const response = await fetch(`${FUNCTIONS_BASE_URL.replace(/\/$/, "")}/createLinkToken`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: authorization,
    },
    body: JSON.stringify({ data: {} }),
    cache: "no-store",
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const errorMessage = (payload as { error?: string } | null)?.error ?? "Failed to reach Plaid function.";
    return NextResponse.json({ error: errorMessage }, { status: response.status });
  }

  return NextResponse.json(payload, { status: 200 });
}

export async function POST(request: NextRequest) {
  const authorization = request.headers.get("authorization");
  if (!authorization) {
    return NextResponse.json({ error: "Missing Authorization header" }, { status: 401 });
  }

  try {
    return await forwardCallable(authorization);
  } catch (error) {
    console.error("Failed to proxy createLinkToken", error);
    return NextResponse.json({ error: "Unable to start Plaid Link right now." }, { status: 500 });
  }
}
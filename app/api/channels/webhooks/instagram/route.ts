import { receiveMetaWebhook, verifyMetaWebhook } from "@/lib/meta-webhook";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return verifyMetaWebhook(request);
}

export async function POST(request: Request) {
  return receiveMetaWebhook(request, "instagram");
}

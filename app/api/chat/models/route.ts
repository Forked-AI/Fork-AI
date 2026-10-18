import { getAvailableChatModels } from "@/lib/ai/available-models";
import { auth } from "@/lib/auth";
import { resolveWorkspaceContext } from "@/lib/organizations/context";
import { resolveSubscriptionEntitlement } from "@/lib/subscription";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

export async function GET() {
	try {
		const session = await auth.api.getSession({ headers: await headers() });
		let tier: "guest" | "free" | "trial" | "pro" = "guest";
		if (session?.user?.id) {
			const context = await resolveWorkspaceContext({
				session,
				requiredPermission: "workspace:read",
			});
			if (!context.ok) return context.response;
			tier = (await resolveSubscriptionEntitlement(context.workspace))
				.tier;
		}
		return NextResponse.json(
			{ models: getAvailableChatModels(tier) },
			{
				headers: { "Cache-Control": "private, no-store" },
			}
		);
	} catch {
		return NextResponse.json(
			{ error: "Unable to load available models." },
			{ status: 503 }
		);
	}
}

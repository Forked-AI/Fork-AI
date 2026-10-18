import { serializeFileObjectForAttachmentClient } from "@/lib/attachments/attachment-service";
import { auth } from "@/lib/auth";
import {
	getUserIdempotencyActorKey,
	withJsonIdempotency,
} from "@/lib/idempotency";
import { prisma } from "@/lib/prisma";
import { enqueueUploadedFileProcessingJob } from "@/lib/queue/file-processing";
import { deleteStoredFileObject } from "@/lib/rag/storage";
import { resolveWorkspaceContext } from "@/lib/organizations/context";
import { logServerError, logServerInfo } from "@/lib/server-safe-log";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(
	_request: Request,
	{ params }: { params: Promise<{ id: string }> }
) {
	let claimed: {
		id: string;
		userId: string;
		organizationId: string | null;
	} | null = null;
	try {
		const session = await auth.api.getSession({ headers: await headers() });
		if (!session?.user?.id)
			return NextResponse.json(
				{ error: "Unauthorized" },
				{ status: 401 }
			);
		const context = await resolveWorkspaceContext({
			session,
			requiredPermission: "workspace:write",
		});
		if (!context.ok) return context.response;
		const { id } = await params;
		const scope = {
			id,
			userId: context.workspace.userId,
			organizationId: context.workspace.organizationId,
		};
		const file = await prisma.fileObject.findFirst({
			where: scope,
			select: { ...ATTACHMENT_SELECT, kind: true },
		});
		if (!file)
			return NextResponse.json(
				{ error: "Attachment not found" },
				{ status: 404 }
			);
		if (file.status !== "failed" || file.kind === "image")
			return NextResponse.json(
				{ error: "Only failed documents can be retried." },
				{ status: 409 }
			);
		const update = await prisma.fileObject.updateMany({
			where: { ...scope, status: "failed" },
			data: { status: "uploaded", errorCode: null, errorMessage: null },
		});
		if (!update.count)
			return NextResponse.json(
				{ error: "This attachment is already being retried." },
				{ status: 409 }
			);
		claimed = scope;
		await enqueueUploadedFileProcessingJob(
			{ fileId: id, userId: scope.userId },
			{ retry: true }
		);
		return NextResponse.json(
			{
				attachment: serializeFileObjectForAttachmentClient({
					...file,
					status: "uploaded",
					errorCode: null,
				}),
			},
			{ status: 202 }
		);
	} catch (error) {
		if (claimed)
			await prisma.fileObject.updateMany({
				where: { ...claimed, status: "uploaded" },
				data: { status: "failed", errorCode: "FILE_QUEUE_UNAVAILABLE" },
			});
		logServerError("attachments", "retry_failed", error);
		return NextResponse.json(
			{
				error: "Could not restart indexing. Try again shortly.",
				errorCode: "FILE_QUEUE_UNAVAILABLE",
			},
			{ status: 503 }
		);
	}
}

const ATTACHMENT_SELECT = {
	id: true,
	filename: true,
	mimeType: true,
	extension: true,
	kind: true,
	purpose: true,
	sizeBytes: true,
	status: true,
	errorCode: true,
	chunkCount: true,
	parsedTextBytes: true,
	createdAt: true,
	updatedAt: true,
	processedAt: true,
} as const;

export async function GET(
	_request: Request,
	{ params }: { params: Promise<{ id: string }> }
) {
	try {
		const session = await auth.api.getSession({ headers: await headers() });
		if (!session?.user?.id) {
			return NextResponse.json(
				{ error: "Unauthorized" },
				{ status: 401 }
			);
		}
		const workspaceResult = await resolveWorkspaceContext({
			session,
			requiredPermission: "workspace:read",
		});
		if (!workspaceResult.ok) return workspaceResult.response;
		const workspace = workspaceResult.workspace;

		const { id } = await params;
		const file = await prisma.fileObject.findFirst({
			where: {
				id,
				userId: workspace.userId,
				organizationId: workspace.organizationId,
			},
			select: ATTACHMENT_SELECT,
		});

		if (!file) {
			return NextResponse.json(
				{
					error: "Attachment not found",
					errorCode: "ATTACHMENT_NOT_FOUND",
				},
				{ status: 404 }
			);
		}

		return NextResponse.json({
			attachment: serializeFileObjectForAttachmentClient(file),
		});
	} catch (error) {
		logServerError("attachments", "fetch_failed", error);
		return NextResponse.json(
			{
				error: "Failed to fetch attachment",
				errorCode: "ATTACHMENT_FETCH_FAILED",
			},
			{ status: 500 }
		);
	}
}

export async function DELETE(
	request: Request,
	{ params }: { params: Promise<{ id: string }> }
) {
	try {
		const session = await auth.api.getSession({ headers: await headers() });
		if (!session?.user?.id) {
			return NextResponse.json(
				{ error: "Unauthorized" },
				{ status: 401 }
			);
		}
		const workspaceResult = await resolveWorkspaceContext({
			session,
			requiredPermission: "workspace:write",
		});
		if (!workspaceResult.ok) return workspaceResult.response;
		const workspace = workspaceResult.workspace;

		const { id } = await params;
		const userId = workspace.userId;

		return await withJsonIdempotency(
			request,
			{
				scope: "attachments:delete",
				actorKey: getUserIdempotencyActorKey(userId),
				requestInput: { id, organizationId: workspace.organizationId },
			},
			async () => {
				const file = await prisma.fileObject.findFirst({
					where: {
						id,
						userId,
						organizationId: workspace.organizationId,
					},
					select: {
						id: true,
						storageProvider: true,
						storageKey: true,
					},
				});

				if (!file) {
					return {
						body: {
							error: "Attachment not found",
							errorCode: "ATTACHMENT_NOT_FOUND",
						},
						status: 404,
					};
				}

				await deleteStoredFileObject(file);
				await prisma.fileObject.delete({
					where: { id: file.id },
				});

				logServerInfo("attachments", "deleted", {
					fileId: file.id,
					userId,
				});

				return {
					body: {
						success: true,
						status: "deleted",
					},
					resourceType: "file_object",
					resourceId: file.id,
				};
			}
		);
	} catch (error) {
		logServerError("attachments", "delete_failed", error);
		return NextResponse.json(
			{
				error: "Failed to delete attachment",
				errorCode: "ATTACHMENT_DELETE_FAILED",
			},
			{ status: 500 }
		);
	}
}

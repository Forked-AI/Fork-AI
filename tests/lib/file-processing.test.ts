import { processUploadedFile } from "@/lib/rag/processing-service";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rag/storage", () => ({
	readStoredFileObject: async () =>
		Buffer.from(
			"The marker is FILE_QA_731. This harmless QA file can be searched."
		),
}));
vi.mock("@/lib/rag/pgvector", () => ({ writeEmbeddingPgvector: vi.fn() }));
vi.mock("@/lib/server-safe-log", () => ({
	logServerInfo: vi.fn(),
	logServerWarning: vi.fn(),
}));
afterEach(() => vi.unstubAllEnvs());

function database() {
	const transaction = {
		documentChunk: {
			deleteMany: vi.fn(),
			create: vi.fn(
				async (_input: { data: { content: string } }) => undefined
			),
		},
		fileObject: { update: vi.fn() },
	};
	return {
		fileObject: {
			findFirst: vi.fn(async () => ({
				id: "qa-file",
				filename: "qa-attachment.txt",
				extension: ".txt",
				storageProvider: "local",
				storageKey: "fixture",
				organizationId: null,
			})),
			updateMany: vi.fn(),
		},
		$transaction: vi.fn(
			async (work: (client: typeof transaction) => unknown) =>
				work(transaction)
		),
		transaction,
	};
}

describe("QA-010 small text file indexing", () => {
	it("extracts and indexes the marker in the report fixture", async () => {
		vi.stubEnv("RAG_EMBEDDING_PROVIDER", "local");
		const db = database();
		const result = await processUploadedFile({
			fileId: "qa-file",
			userId: "qa-user",
			prismaClient: db,
		});
		expect(result.status).toBe("ready");
		expect(result.chunkCount).toBeGreaterThan(0);
		expect(
			db.transaction.documentChunk.create.mock.calls[0][0].data.content
		).toContain("FILE_QA_731");
		expect(db.transaction.fileObject.update).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					status: "ready",
					errorCode: null,
				}),
			})
		);
	});
	it("records provider initialization failure so users can recover instead of remaining stuck", async () => {
		vi.stubEnv("RAG_EMBEDDING_PROVIDER", "unsupported");
		const db = database();
		await expect(
			processUploadedFile({
				fileId: "qa-file",
				userId: "qa-user",
				prismaClient: db,
			})
		).rejects.toThrow("Unsupported RAG_EMBEDDING_PROVIDER");
		expect(db.fileObject.updateMany).toHaveBeenLastCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					status: "failed",
					errorCode: "FILE_PROCESSING_FAILED",
				}),
			})
		);
	});
});

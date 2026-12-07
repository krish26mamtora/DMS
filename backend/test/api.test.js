import { jest } from "@jest/globals";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import request from "supertest";
import { Readable } from "node:stream";

process.env.JWT_SECRET = "test-secret-that-is-long-enough-for-jwt";

const makeModel = (methods) =>
  Object.fromEntries(methods.map((method) => [method, jest.fn()]));

const prisma = {
  user: makeModel(["findUnique", "create"]),
  category: makeModel([
    "findUnique",
    "findMany",
    "create",
    "update",
    "delete",
  ]),
  document: makeModel([
    "count",
    "findMany",
    "findUnique",
    "create",
    "update",
    "delete",
  ]),
  documentShare: makeModel(["upsert", "findMany", "deleteMany"]),
};

const drive = {
  uploadToGoogleDrive: jest.fn(),
  downloadFromGoogleDrive: jest.fn(),
  deleteFromGoogleDrive: jest.fn(),
  GoogleDriveConfigurationError: class GoogleDriveConfigurationError extends Error {},
};

jest.unstable_mockModule("../src/config/database.js", () => ({ prisma }));
jest.unstable_mockModule("../src/services/google-drive.service.js", () => drive);

const { default: app } = await import("../src/app.js");

const regularUser = {
  id: 1,
  email: "owner@example.com",
  role: "USER",
  status: "ACTIVE",
};
const adminUser = {
  id: 2,
  email: "admin@example.com",
  role: "ADMIN",
  status: "ACTIVE",
};
const recipient = {
  id: 3,
  email: "recipient@example.com",
  name: "Recipient",
  status: "ACTIVE",
};

const tokenFor = (user) =>
  jwt.sign({ sub: String(user.id) }, process.env.JWT_SECRET);
const asUser = (user = regularUser) => {
  const withToken = (method, path) =>
    request(app)[method](path).set("Authorization", `Bearer ${tokenFor(user)}`);

  return {
    get: (path) => withToken("get", path),
    post: (path) => withToken("post", path),
    put: (path) => withToken("put", path),
    delete: (path) => withToken("delete", path),
  };
};

const makeDocument = (overrides = {}) => ({
  id: 10,
  name: "Test document",
  description: null,
  originalFileName: "test.pdf",
  mimeType: "application/pdf",
  fileSize: 13,
  categoryId: 5,
  uploadedById: regularUser.id,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  category: { id: 5, name: "Reports" },
  uploadedBy: {
    id: regularUser.id,
    email: regularUser.email,
    name: null,
  },
  shares: [],
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
  const users = new Map([
    [regularUser.id, regularUser],
    [adminUser.id, adminUser],
  ]);
  prisma.user.findUnique.mockImplementation(({ where }) => {
    if (where.id !== undefined) return Promise.resolve(users.get(where.id) ?? null);
    if (where.email === recipient.email) return Promise.resolve(recipient);
    return Promise.resolve(null);
  });
  drive.uploadToGoogleDrive.mockResolvedValue({
    id: "drive-file-10",
    folderId: "drive-folder",
  });
  drive.downloadFromGoogleDrive.mockResolvedValue({
    data: Readable.from([Buffer.from("%PDF test file")]),
  });
  drive.deleteFromGoogleDrive.mockResolvedValue(undefined);
});

describe("health and authentication APIs", () => {
  test("GET /api/health is public", async () => {
    const response = await request(app).get("/api/health");
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  test("POST /api/auth/register creates a regular user", async () => {
    prisma.user.create.mockImplementation(({ data }) =>
      Promise.resolve({
        ...regularUser,
        email: data.email,
        createdAt: new Date(),
      }),
    );
    const response = await request(app)
      .post("/api/auth/register")
      .send({ email: "NEW@example.com", password: "Password123" });
    expect(response.status).toBe(201);
    expect(response.body.data.user.role).toBe("USER");
    expect(response.body.data.token).toBeTruthy();
  });

  test("POST /api/auth/login returns a token for valid credentials", async () => {
    const passwordHash = await bcrypt.hash("Password123", 4);
    prisma.user.findUnique.mockResolvedValue({
      ...regularUser,
      passwordHash,
    });
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: regularUser.email, password: "Password123" });
    expect(response.status).toBe(200);
    expect(response.body.data.user.email).toBe(regularUser.email);
    expect(response.body.data.token).toBeTruthy();
  });

  test("GET /api/auth/me requires and accepts a valid token", async () => {
    const denied = await request(app).get("/api/auth/me");
    expect(denied.status).toBe(401);
    const response = await asUser().get("/api/auth/me");
    expect(response.status).toBe(200);
    expect(response.body.data.user.id).toBe(regularUser.id);
  });
});

describe("category APIs", () => {
  test("GET /api/categories lists categories for an authenticated user", async () => {
    prisma.category.findMany.mockResolvedValue([{ id: 5, name: "Reports" }]);
    const response = await asUser().get("/api/categories");
    expect(response.status).toBe(200);
    expect(response.body.data[0].name).toBe("Reports");
  });

  test("GET /api/categories/:id returns one category", async () => {
    prisma.category.findUnique.mockResolvedValue({ id: 5, name: "Reports" });
    const response = await asUser().get("/api/categories/5");
    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe(5);
  });

  test("POST /api/categories creates a category for admins", async () => {
    prisma.category.create.mockResolvedValue({ id: 6, name: "Legal" });
    const response = await asUser(adminUser)
      .post("/api/categories")
      .send({ name: "Legal" });
    expect(response.status).toBe(201);
    expect(response.body.data.name).toBe("Legal");
  });

  test("PUT /api/categories/:id updates a category", async () => {
    prisma.category.update.mockResolvedValue({ id: 5, name: "Legal" });
    const response = await asUser(adminUser)
      .put("/api/categories/5")
      .send({ name: "Legal" });
    expect(response.status).toBe(200);
    expect(response.body.data.name).toBe("Legal");
  });

  test("DELETE /api/categories/:id deletes a category", async () => {
    prisma.category.delete.mockResolvedValue({});
    const response = await asUser(adminUser).delete("/api/categories/5");
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  test("regular users cannot create categories", async () => {
    const response = await asUser().post("/api/categories").send({ name: "X" });
    expect(response.status).toBe(403);
  });
});

describe("document APIs", () => {
  test("GET /api/documents/upload-policy returns upload limits", async () => {
    const response = await asUser().get("/api/documents/upload-policy");
    expect(response.status).toBe(200);
    expect(response.body.data.maxFileSizeBytes).toBe(20 * 1024 * 1024);
  });

  test("GET /api/documents returns a paginated list", async () => {
    prisma.document.count.mockResolvedValue(1);
    prisma.document.findMany.mockResolvedValue([makeDocument()]);
    const response = await asUser().get("/api/documents?scope=owned&page=1");
    expect(response.status).toBe(200);
    expect(response.body.data[0].canDownload).toBe(true);
    expect(response.body.pagination.total).toBe(1);
  });

  test("POST /api/documents uploads a validated file", async () => {
    prisma.category.findUnique.mockResolvedValue({ id: 5 });
    prisma.document.create.mockResolvedValue(makeDocument());
    const response = await asUser()
      .post("/api/documents")
      .field("categoryId", "5")
      .attach("file", Buffer.from("%PDF-1.7 test"), {
        filename: "test.pdf",
        contentType: "application/pdf",
      });
    expect(response.status).toBe(201);
    expect(drive.uploadToGoogleDrive).toHaveBeenCalledTimes(1);
  });

  test("GET /api/documents/:id returns accessible metadata", async () => {
    prisma.document.findUnique.mockResolvedValue(makeDocument());
    const response = await asUser().get("/api/documents/10");
    expect(response.status).toBe(200);
    expect(response.body.data.name).toBe("Test document");
  });

  test("GET /api/documents/:id/download streams the file", async () => {
    prisma.document.findUnique.mockResolvedValue({
      id: 10,
      uploadedById: regularUser.id,
      originalFileName: "test.pdf",
      mimeType: "application/pdf",
      fileSize: 14,
      storageFileId: "drive-file-10",
      shares: [],
    });
    const response = await asUser().get("/api/documents/10/download");
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("application/pdf");
    expect(response.body.length).toBeGreaterThan(0);
  });

  test("PUT /api/documents/:id updates document metadata", async () => {
    prisma.document.findUnique.mockResolvedValue({
      id: 10,
      uploadedById: regularUser.id,
    });
    prisma.document.update.mockResolvedValue(makeDocument({ name: "Updated" }));
    const response = await asUser()
      .put("/api/documents/10")
      .send({ name: "Updated" });
    expect(response.status).toBe(200);
    expect(response.body.data.name).toBe("Updated");
  });

  test("DELETE /api/documents/:id removes an owned document", async () => {
    prisma.document.findUnique.mockResolvedValue({
      id: 10,
      uploadedById: regularUser.id,
      storageFileId: "drive-file-10",
    });
    prisma.document.delete.mockResolvedValue({});
    const response = await asUser().delete("/api/documents/10");
    expect(response.status).toBe(200);
    expect(drive.deleteFromGoogleDrive).toHaveBeenCalledWith("drive-file-10");
  });

  test("POST /api/documents/:id/share grants recipient access", async () => {
    prisma.document.findUnique.mockResolvedValue({
      id: 10,
      uploadedById: regularUser.id,
    });
    prisma.documentShare.upsert.mockResolvedValue({
      id: 8,
      permission: "VIEW",
      sharedWith: recipient,
    });
    const response = await asUser()
      .post("/api/documents/10/share")
      .send({ email: recipient.email, permission: "VIEW" });
    expect(response.status).toBe(201);
    expect(response.body.data.permission).toBe("VIEW");
  });

  test("GET /api/documents/:id/shares lists document recipients", async () => {
    prisma.document.findUnique.mockResolvedValue({
      id: 10,
      uploadedById: regularUser.id,
    });
    prisma.documentShare.findMany.mockResolvedValue([
      { id: 8, permission: "VIEW", sharedWith: recipient },
    ]);
    const response = await asUser().get("/api/documents/10/shares");
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
  });

  test("DELETE /api/documents/:id/share/:userId revokes recipient access", async () => {
    prisma.document.findUnique.mockResolvedValue({
      id: 10,
      uploadedById: regularUser.id,
    });
    prisma.documentShare.deleteMany.mockResolvedValue({ count: 1 });
    const response = await asUser().delete("/api/documents/10/share/3");
    expect(response.status).toBe(200);
    expect(response.body.message).toBe("Document access revoked");
  });

  test("VIEW-only recipients cannot download a document", async () => {
    prisma.user.findUnique.mockImplementation(({ where }) =>
      Promise.resolve(where.id === recipient.id ? recipient : regularUser),
    );
    prisma.document.findUnique.mockResolvedValue({
      id: 10,
      uploadedById: regularUser.id,
      originalFileName: "test.pdf",
      mimeType: "application/pdf",
      fileSize: 13,
      storageFileId: "drive-file-10",
      shares: [{ permission: "VIEW" }],
    });
    const response = await asUser(recipient).get("/api/documents/10/download");
    expect(response.status).toBe(403);
    expect(drive.downloadFromGoogleDrive).not.toHaveBeenCalled();
  });
});

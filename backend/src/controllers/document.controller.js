import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { prisma } from "../config/database.js";
import {
  deleteFromGoogleDrive,
  downloadFromGoogleDrive,
  GoogleDriveConfigurationError,
  uploadToGoogleDrive,
} from "../services/google-drive.service.js";
import {
  hasAllowedFileSignature,
  MAX_DOCUMENT_SIZE_BYTES,
  SUPPORTED_DOCUMENT_TYPES,
} from "../middleware/document-upload.middleware.js";
import {
  listDocumentsSchema,
  shareDocumentSchema,
  updateDocumentSchema,
  uploadDocumentSchema,
} from "../validators/document.validator.js";

const publicFileName = (fileName) =>
  path
    .posix
    .basename(fileName.replaceAll("\\", "/"))
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .slice(0, 255) || "document";

const documentSelect = (userId) => ({
  id: true,
  name: true,
  description: true,
  originalFileName: true,
  mimeType: true,
  fileSize: true,
  categoryId: true,
  uploadedById: true,
  createdAt: true,
  updatedAt: true,
  category: {
    select: { id: true, name: true },
  },
  uploadedBy: {
    select: { id: true, email: true, name: true },
  },
  shares: {
    where: { sharedWithUserId: userId },
    select: { permission: true },
  },
});

const presentDocument = (document, user) => {
  const permission = document.shares[0]?.permission ?? null;
  const canManage = user.role === "ADMIN" || document.uploadedById === user.id;
  const { shares, ...metadata } = document;

  return {
    ...metadata,
    permission,
    canManage,
    canDelete: canManage,
    canDownload: canManage || permission === "DOWNLOAD",
  };
};

const parseId = (value) => {
  if (!/^[1-9]\d*$/.test(value)) {
    return null;
  }

  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
};

const sendValidationError = (res, error) =>
  res.status(400).json({
    success: false,
    message: "Validation failed",
    errors: error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  });

const findManageableDocument = async (id, user) => {
  const document = await prisma.document.findUnique({
    where: { id },
    select: { id: true, uploadedById: true },
  });

  if (
    !document ||
    (user.role !== "ADMIN" && document.uploadedById !== user.id)
  ) {
    return null;
  }

  return document;
};

export const getUploadPolicy = (req, res) =>
  res.status(200).json({
    success: true,
    data: {
      maxFileSizeBytes: MAX_DOCUMENT_SIZE_BYTES,
      maxFileSizeLabel: "20 MB",
      allowedTypes: SUPPORTED_DOCUMENT_TYPES,
    },
  });

export const uploadDocument = async (req, res, next) => {
  const validation = uploadDocumentSchema.safeParse(req.body);

  if (!validation.success) {
    return sendValidationError(res, validation.error);
  }

  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: "A supported document file is required",
    });
  }

  if (!hasAllowedFileSignature(req.file)) {
    return res.status(400).json({
      success: false,
      message: "File content does not match a supported document type",
    });
  }

  try {
    const category = await prisma.category.findUnique({
      where: { id: validation.data.categoryId },
      select: { id: true },
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    const originalFileName = publicFileName(req.file.originalname);
    const extension = path.extname(req.file.originalname).toLowerCase();
    const storageFileName = `${randomUUID()}${extension}`;
    const uploadedFile = await uploadToGoogleDrive({
      buffer: req.file.buffer,
      fileName: storageFileName,
      mimeType: req.file.mimetype,
    });

    try {
      const document = await prisma.document.create({
        data: {
          name: validation.data.name || originalFileName,
          description: validation.data.description || null,
          originalFileName,
          mimeType: req.file.mimetype,
          fileSize: req.file.size,
          fileHash: createHash("sha256").update(req.file.buffer).digest("hex"),
          storageFileId: uploadedFile.id,
          storageFolderId: uploadedFile.folderId,
          storageFileName,
          categoryId: category.id,
          uploadedById: req.user.id,
        },
        select: documentSelect(req.user.id),
      });

      return res.status(201).json({
        success: true,
        message: "Document uploaded successfully",
        data: presentDocument(document, req.user),
      });
    } catch (error) {
      try {
        await deleteFromGoogleDrive(uploadedFile.id);
      } catch (cleanupError) {
        console.error(
          "Failed to remove Drive file after database error:",
          cleanupError
        );
      }

      throw error;
    }
  } catch (error) {
    if (error instanceof GoogleDriveConfigurationError) {
      return res.status(503).json({
        success: false,
        message: error.message,
      });
    }

    return next(error);
  }
};

export const getDocuments = async (req, res, next) => {
  const validation = listDocumentsSchema.safeParse(req.query);

  if (!validation.success) {
    return sendValidationError(res, validation.error);
  }

  const {
    categoryId,
    page: requestedPage,
    pageSize: requestedPageSize,
    search,
    sort,
    scope: requestedScope,
  } = validation.data;
  const scope =
    requestedScope ?? (req.user.role === "ADMIN" ? "all" : "owned");

  if (scope === "all" && req.user.role !== "ADMIN") {
    return res.status(403).json({
      success: false,
      message: "Only administrators can view all documents",
    });
  }

  const conditions = [];

  if (scope === "owned") {
    conditions.push({ uploadedById: req.user.id });
  } else if (scope === "shared") {
    conditions.push({
      shares: { some: { sharedWithUserId: req.user.id } },
    });
  }

  if (categoryId) {
    conditions.push({ categoryId });
  }

  if (search) {
    conditions.push({
      OR: [
        { name: { contains: search } },
        { originalFileName: { contains: search } },
        { description: { contains: search } },
        { category: { name: { contains: search } } },
        { uploadedBy: { email: { contains: search } } },
      ],
    });
  }

  const where = conditions.length ? { AND: conditions } : {};
  const page = requestedPage ?? 1;
  const pageSize = requestedPageSize ?? 20;

  try {
    const [total, records] = await Promise.all([
      prisma.document.count({ where }),
      prisma.document.findMany({
        where,
        select: documentSelect(req.user.id),
        orderBy: { createdAt: sort === "oldest" ? "asc" : "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: records.map((document) => presentDocument(document, req.user)),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getDocumentById = async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({
      success: false,
      message: "Invalid document ID",
    });
  }

  try {
    const document = await prisma.document.findUnique({
      where: { id },
      select: documentSelect(req.user.id),
    });

    if (
      !document ||
      (req.user.role !== "ADMIN" &&
        document.uploadedById !== req.user.id &&
        document.shares.length === 0)
    ) {
      return res.status(404).json({
        success: false,
        message: "Document not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: presentDocument(document, req.user),
    });
  } catch (error) {
    return next(error);
  }
};

export const downloadDocument = async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({
      success: false,
      message: "Invalid document ID",
    });
  }

  try {
    const document = await prisma.document.findUnique({
      where: { id },
      select: {
        id: true,
        uploadedById: true,
        originalFileName: true,
        mimeType: true,
        fileSize: true,
        storageFileId: true,
        shares: {
          where: { sharedWithUserId: req.user.id },
          select: { permission: true },
        },
      },
    });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found",
      });
    }

    const isAdmin = req.user.role === "ADMIN";
    const isOwner = document.uploadedById === req.user.id;
    const share = document.shares[0];

    if (!isAdmin && !isOwner && !share) {
      return res.status(404).json({
        success: false,
        message: "Document not found",
      });
    }

    if (!isAdmin && !isOwner && share.permission !== "DOWNLOAD") {
      return res.status(403).json({
        success: false,
        message: "You do not have download permission for this document",
      });
    }

    const driveResponse = await downloadFromGoogleDrive(
      document.storageFileId
    );
    const encodedFileName = encodeURIComponent(document.originalFileName).replace(
      /['()*]/g,
      (character) =>
        `%${character.charCodeAt(0).toString(16).toUpperCase()}`
    );

    res.set({
      "Content-Type": document.mimeType,
      "Content-Length": String(document.fileSize),
      "Content-Disposition": `attachment; filename="document"; filename*=UTF-8''${encodedFileName}`,
      "X-Content-Type-Options": "nosniff",
    });
    driveResponse.data.on("error", (error) => {
      if (res.headersSent) {
        console.error("Google Drive download stream failed:", error);
        res.destroy(error);
        return;
      }

      next(error);
    });
    driveResponse.data.pipe(res);
  } catch (error) {
    if (error instanceof GoogleDriveConfigurationError) {
      return res.status(503).json({
        success: false,
        message: error.message,
      });
    }

    return next(error);
  }
};

export const updateDocument = async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({
      success: false,
      message: "Invalid document ID",
    });
  }

  const validation = updateDocumentSchema.safeParse(req.body);
  if (!validation.success) {
    return sendValidationError(res, validation.error);
  }

  try {
    const document = await findManageableDocument(id, req.user);
    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found",
      });
    }

    if (validation.data.categoryId) {
      const category = await prisma.category.findUnique({
        where: { id: validation.data.categoryId },
        select: { id: true },
      });
      if (!category) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }
    }

    const updated = await prisma.document.update({
      where: { id },
      data: validation.data,
      select: documentSelect(req.user.id),
    });

    return res.status(200).json({
      success: true,
      message: "Document updated successfully",
      data: presentDocument(updated, req.user),
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteDocument = async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({
      success: false,
      message: "Invalid document ID",
    });
  }

  try {
    const document = await prisma.document.findUnique({
      where: { id },
      select: { id: true, uploadedById: true, storageFileId: true },
    });

    if (
      !document ||
      (req.user.role !== "ADMIN" && document.uploadedById !== req.user.id)
    ) {
      return res.status(404).json({
        success: false,
        message: "Document not found",
      });
    }

    await deleteFromGoogleDrive(document.storageFileId);
    await prisma.document.delete({ where: { id } });

    return res.status(200).json({
      success: true,
      message: "Document deleted successfully",
    });
  } catch (error) {
    if (error instanceof GoogleDriveConfigurationError) {
      return res.status(503).json({
        success: false,
        message: error.message,
      });
    }

    return next(error);
  }
};

export const shareDocument = async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({
      success: false,
      message: "Invalid document ID",
    });
  }

  const validation = shareDocumentSchema.safeParse(req.body);
  if (!validation.success) {
    return sendValidationError(res, validation.error);
  }

  try {
    const document = await findManageableDocument(id, req.user);
    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found",
      });
    }

    const recipient = await prisma.user.findUnique({
      where: { email: validation.data.email },
      select: { id: true, email: true, name: true, status: true },
    });

    if (!recipient) {
      return res.status(404).json({
        success: false,
        message: "No account exists with that email address",
      });
    }
    if (recipient.id === req.user.id) {
      return res.status(400).json({
        success: false,
        message: "You cannot share a document with yourself",
      });
    }
    if (recipient.status !== "ACTIVE") {
      return res.status(400).json({
        success: false,
        message: "Documents can only be shared with active accounts",
      });
    }

    const share = await prisma.documentShare.upsert({
      where: {
        documentId_sharedWithUserId: {
          documentId: id,
          sharedWithUserId: recipient.id,
        },
      },
      update: {
        permission: validation.data.permission,
        sharedById: req.user.id,
      },
      create: {
        documentId: id,
        sharedWithUserId: recipient.id,
        sharedById: req.user.id,
        permission: validation.data.permission,
      },
      select: {
        id: true,
        permission: true,
        createdAt: true,
        sharedWith: {
          select: { id: true, email: true, name: true },
        },
      },
    });

    return res.status(201).json({
      success: true,
      message: "Document shared successfully",
      data: share,
    });
  } catch (error) {
    return next(error);
  }
};

export const getDocumentShares = async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({
      success: false,
      message: "Invalid document ID",
    });
  }

  try {
    const document = await findManageableDocument(id, req.user);
    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found",
      });
    }

    const shares = await prisma.documentShare.findMany({
      where: { documentId: id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        permission: true,
        createdAt: true,
        sharedWith: {
          select: { id: true, email: true, name: true },
        },
      },
    });

    return res.status(200).json({
      success: true,
      data: shares,
    });
  } catch (error) {
    return next(error);
  }
};

export const revokeDocumentShare = async (req, res, next) => {
  const id = parseId(req.params.id);
  const userId = parseId(req.params.userId);
  if (!id || !userId) {
    return res.status(400).json({
      success: false,
      message: "Invalid document or user ID",
    });
  }

  try {
    const document = await findManageableDocument(id, req.user);
    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found",
      });
    }

    const result = await prisma.documentShare.deleteMany({
      where: { documentId: id, sharedWithUserId: userId },
    });

    if (result.count === 0) {
      return res.status(404).json({
        success: false,
        message: "Share not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Document access revoked",
    });
  } catch (error) {
    return next(error);
  }
};

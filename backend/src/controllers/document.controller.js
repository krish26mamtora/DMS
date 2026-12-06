import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { prisma } from "../config/database.js";
import {
  deleteFromGoogleDrive,
  GoogleDriveConfigurationError,
  uploadToGoogleDrive,
} from "../services/google-drive.service.js";
import { hasAllowedFileSignature } from "../middleware/document-upload.middleware.js";
import { uploadDocumentSchema } from "../validators/document.validator.js";

const publicFileName = (fileName) =>
  path
    .posix
    .basename(fileName.replaceAll("\\", "/"))
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .slice(0, 255) || "document";

export const uploadDocument = async (req, res, next) => {
  const validation = uploadDocumentSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: validation.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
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
  let storageFileId;

  try {
    const uploadedFile = await uploadToGoogleDrive({
      buffer: req.file.buffer,
      fileName: storageFileName,
      mimeType: req.file.mimetype,
    });
    storageFileId = uploadedFile.id;

    const document = await prisma.document.create({
      data: {
        name: validation.data.name || originalFileName,
        description: validation.data.description || null,
        originalFileName,
        mimeType: req.file.mimetype,
        fileSize: req.file.size,
        fileHash: createHash("sha256").update(req.file.buffer).digest("hex"),
        storageFileId,
        storageFolderId: uploadedFile.folderId,
        storageFileName,
        categoryId: category.id,
        uploadedById: req.user.id,
      },
      select: {
        id: true,
        name: true,
        description: true,
        originalFileName: true,
        mimeType: true,
        fileSize: true,
        fileHash: true,
        categoryId: true,
        uploadedById: true,
        createdAt: true,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Document uploaded successfully",
      data: document,
    });
  } catch (error) {
    if (storageFileId) {
      try {
        await deleteFromGoogleDrive(storageFileId);
      } catch (cleanupError) {
        console.error(
          "Failed to remove Drive file after database error:",
          cleanupError
        );
      }
    }

    if (error instanceof GoogleDriveConfigurationError) {
      return res.status(503).json({
        success: false,
        message: error.message,
      });
    }

    next(error);
  }
};

import { Router } from "express";
import {
  deleteDocument,
  downloadDocument,
  getDocumentById,
  getDocumentShares,
  getDocuments,
  getUploadPolicy,
  revokeDocumentShare,
  shareDocument,
  updateDocument,
  uploadDocument,
} from "../controllers/document.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { uploadDocumentFile } from "../middleware/document-upload.middleware.js";

const router = Router();

router.use(authenticate);
router.get("/upload-policy", getUploadPolicy);
router.get("/", getDocuments);
router.post("/", uploadDocumentFile.single("file"), uploadDocument);
router.get("/:id/download", downloadDocument);
router.get("/:id/shares", getDocumentShares);
router.post("/:id/share", shareDocument);
router.delete("/:id/share/:userId", revokeDocumentShare);
router.get("/:id", getDocumentById);
router.put("/:id", updateDocument);
router.delete("/:id", deleteDocument);

export default router;

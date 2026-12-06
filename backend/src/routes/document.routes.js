import { Router } from "express";
import { uploadDocument } from "../controllers/document.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { uploadDocumentFile } from "../middleware/document-upload.middleware.js";

const router = Router();

router.use(authenticate);
router.post("/", uploadDocumentFile.single("file"), uploadDocument);

export default router;

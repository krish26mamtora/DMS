
import { Router } from "express";

import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

import {
  createCategory,
  getCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
} from "../controllers/category.controller.js";

const router = Router();

// All category routes require authentication
router.use(authenticate);

// Read operations: ADMIN and USER
router.get("/", getCategories);
router.get("/:id", getCategoryById);

// Write operations: ADMIN only
router.post("/", authorizeRoles("ADMIN"), createCategory);
router.put("/:id", authorizeRoles("ADMIN"), updateCategory);
router.delete("/:id", authorizeRoles("ADMIN"), deleteCategory);

export default router;

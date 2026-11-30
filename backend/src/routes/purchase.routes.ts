import { Router } from "express";

import {
    createPurchaseController,
    getPurchasesController,
    getPurchaseByIdController,
} from "../controllers/purchase.controller.js";

import { verifyJWT } from "../middlewares/auth.middleware.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";

const router = Router();

router.use(verifyJWT, verifyAdmin);

router.post("/", createPurchaseController);
router.get("/", getPurchasesController);
router.get("/:id", getPurchaseByIdController);

export default router;

import { Router } from "express";
import {
    createProductionController,
    getProductionBatchesController,
    getProductionBatchByIdController,
} from "../controllers/production.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";

const router = Router();

router.use(verifyJWT, verifyAdmin);

router.route("/")
    .post(createProductionController)
    .get(getProductionBatchesController);
router.get("/:id", getProductionBatchByIdController);

export default router;

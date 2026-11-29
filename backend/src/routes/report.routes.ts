import { Router } from "express";

import { getProfitAndLoss } from "../controllers/report.controller.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(verifyJWT, verifyAdmin);

router.get("/profit-loss", getProfitAndLoss);

export default router;

import { healthcheck } from "../controllers/healthcheck.controller.js";
import { Router } from "express";

const router = Router();

router.get("/", healthcheck);
router.get("/health/ready", healthcheck);

export default router;

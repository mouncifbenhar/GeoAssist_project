import express from "express";
import authMiddleware from "../middlewares/auth.middleware.js";
import authorizeRole from "../middlewares/authorize.middleware.js";
import { getStatsByArea } from "../controller/stats.controller.js";

const router = express.Router();

router.get("/secteurs", authMiddleware, authorizeRole("client"), getStatsByArea);

export default router;

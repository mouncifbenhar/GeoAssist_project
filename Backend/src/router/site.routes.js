import express from "express";
import authMiddleware from "../middlewares/auth.middleware.js";
import authorizeRole from "../middlewares/authorize.middleware.js";
import { listSites, create, update } from "../controller/site.controller.js";

const router = express.Router();

router.get("/", authMiddleware, authorizeRole("client"), listSites);
router.post("/", authMiddleware, authorizeRole("client"), create);
router.patch("/:id", authMiddleware, authorizeRole("client"), update);

export default router;

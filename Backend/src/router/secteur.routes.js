import express from "express";
import authMiddleware from "../middlewares/auth.middleware.js";
import authorizeRole from "../middlewares/authorize.middleware.js";
import { getSecteurs } from "../controller/secteur.controller.js";

const router = express.Router();

router.get("/", authMiddleware, authorizeRole("client"), getSecteurs);

export default router;

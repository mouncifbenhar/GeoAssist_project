import express from "express";
import { login, getMe } from "../controller/auth.controller.js";
import authMiddleware from "../middlewares/auth.middleware.js";

const router = express.Router();

router.post("/login", login);
router.get("/me", authMiddleware, getMe);

export default router;

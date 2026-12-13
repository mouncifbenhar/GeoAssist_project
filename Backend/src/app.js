import express from "express";
import dotenv from "dotenv";
import connectDB from "./config/db.js";
import authRoutes from "./router/auth.routes.js";
import secteurRoutes from "./router/secteur.routes.js";
import siteRoutes from "./router/site.routes.js";
import technicianRoutes from "./router/technician.routes.js";
import interventionRoutes from "./router/intervention.routes.js";
import statsRoutes from "./router/stats.routes.js";
import { notFoundHandler, errorHandler } from "./middlewares/error.middleware.js";

dotenv.config();

const app = express();
connectDB();

app.use(express.json());

// Main API routes from the Cahier des charges
app.use("/api/auth", authRoutes);
app.use("/api/secteurs", secteurRoutes);
app.use("/api/sites", siteRoutes);
app.use("/api/techniciens", technicianRoutes);
app.use("/api/interventions", interventionRoutes);
app.use("/api/statistiques", statsRoutes);

app.get("/api/test", (req, res) => {
    res.status(200).json({ message: "Backend is working" });
});

// Handle unknown routes and unexpected errors
app.use(notFoundHandler);
app.use(errorHandler);

const port = process.env.PORT || 3000;
app.listen(port, () => {
    console.log(`Server listening on port ${port}`);
});

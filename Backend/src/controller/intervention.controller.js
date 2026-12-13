import mongoose from "mongoose";
import {
    ALLOWED_STATUSES,
    DEFAULT_SEARCH_RADIUS_KM,
    MIN_SEARCH_RADIUS_KM,
    MAX_SEARCH_RADIUS_KM,
    createIntervention,
    listInterventions,
    getInterventionById,
    getNearbyAvailableInterventions,
    acceptIntervention,
    updateInterventionStatus,
    addInterventionNote
} from "../services/intervention.service.js";

/**
 * Handles POST /api/interventions (Client creates a report on one of their sites).
 * Receives: req.body { title, description, site (or siteId) }.
 * Returns: 201 with { message, intervention }.
 */
export const create = async (req, res) => {
    try {
        const body = req.body || {};
        const title = body.title;
        const description = body.description;
        const siteId = body.site || body.siteId;

        if (typeof title !== "string" || title.trim().length === 0) {
            return res.status(400).json({ message: "Title is required" });
        }

        if (typeof description !== "string" || description.trim().length === 0) {
            return res.status(400).json({ message: "Description is required" });
        }

        if (!siteId || typeof siteId !== "string") {
            return res.status(400).json({ message: "Site ID is required" });
        }

        const intervention = await createIntervention(req.user.id, {
            title: title.trim(),
            description: description.trim(),
            siteId
        });

        return res.status(201).json({
            message: "Intervention created successfully",
            intervention
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            message: error.message
        });
    }
};

/**
 * Handles GET /api/interventions (Client's reports or Technician's missions).
 * Receives: optional query params status/statut and area/secteur.
 * Returns: 200 with { count, interventions }.
 */
export const list = async (req, res) => {
    try {
        const status = req.query.status || req.query.statut;
        const areaId = req.query.area || req.query.secteur;

        if (status !== undefined && !ALLOWED_STATUSES.includes(status)) {
            return res.status(400).json({
                message: `Invalid status filter. Allowed values: ${ALLOWED_STATUSES.join(", ")}`
            });
        }

        const interventions = await listInterventions(req.user, {
            status,
            areaId
        });

        return res.status(200).json({
            count: interventions.length,
            interventions
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            message: error.message
        });
    }
};

/**
 * Handles GET /api/interventions/:id (Details, notes, and history).
 * Returns: 200 with { intervention }.
 */
export const getDetails = async (req, res) => {
    try {
        const id = req.params.id;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid intervention ID" });
        }

        const intervention = await getInterventionById(id, req.user);
        return res.status(200).json({ intervention });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            message: error.message
        });
    }
};

/**
 * Handles GET /api/interventions/proches (Nearby search for available technicians).
 * Receives: optional query param ?rayon=5 (km, between 0.1 and 50).
 * Returns: 200 with { rayonKm, count, interventions }.
 */
export const listNearby = async (req, res) => {
    try {
        let rayonKm = DEFAULT_SEARCH_RADIUS_KM;
        const rawRayon = req.query.rayon || req.query.radius;

        if (rawRayon !== undefined) {
            const parsed = Number(rawRayon);
            if (
                !Number.isFinite(parsed) ||
                parsed < MIN_SEARCH_RADIUS_KM ||
                parsed > MAX_SEARCH_RADIUS_KM
            ) {
                return res.status(400).json({
                    message: `rayon must be a number between ${MIN_SEARCH_RADIUS_KM} and ${MAX_SEARCH_RADIUS_KM} km`
                });
            }
            rayonKm = parsed;
        }

        const interventions = await getNearbyAvailableInterventions(
            req.user.id,
            rayonKm
        );

        return res.status(200).json({
            rayonKm,
            count: interventions.length,
            interventions
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            message: error.message
        });
    }
};

/**
 * Handles PATCH /api/interventions/:id/prise-en-charge (Technician accepts an intervention).
 * Receives: params.id and optional rayon (km).
 * Returns: 200 with { message, distanceKm, intervention }.
 */
export const accept = async (req, res) => {
    try {
        const id = req.params.id;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid intervention ID" });
        }

        let rayonKm = MAX_SEARCH_RADIUS_KM;
        const rawRayon = req.body?.rayon ?? req.query?.rayon;
        if (rawRayon !== undefined) {
            const parsed = Number(rawRayon);
            if (
                !Number.isFinite(parsed) ||
                parsed < MIN_SEARCH_RADIUS_KM ||
                parsed > MAX_SEARCH_RADIUS_KM
            ) {
                return res.status(400).json({
                    message: `rayon must be a number between ${MIN_SEARCH_RADIUS_KM} and ${MAX_SEARCH_RADIUS_KM} km`
                });
            }
            rayonKm = parsed;
        }

        const { intervention, distanceKm } = await acceptIntervention(
            id,
            req.user.id,
            rayonKm * 1000
        );

        return res.status(200).json({
            message: "Intervention accepted successfully",
            distanceKm,
            intervention
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            message: error.message
        });
    }
};

/**
 * Handles PATCH /api/interventions/:id/statut (Assigned technician updates status).
 * Receives: params.id and req.body { statut (or status) }.
 * Returns: 200 with { message, intervention }.
 */
export const updateStatus = async (req, res) => {
    try {
        const id = req.params.id;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid intervention ID" });
        }

        const body = req.body || {};
        const status = body.statut || body.status;

        if (typeof status !== "string" || !ALLOWED_STATUSES.includes(status)) {
            return res.status(400).json({
                message: `Invalid status. Allowed values: ${ALLOWED_STATUSES.join(", ")}`
            });
        }

        const intervention = await updateInterventionStatus(
            id,
            req.user.id,
            status
        );

        return res.status(200).json({
            message: "Intervention status updated successfully",
            intervention
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            message: error.message
        });
    }
};

/**
 * Handles POST /api/interventions/:id/notes (Author client or assigned technician adds a note).
 * Receives: params.id and req.body { content (or text) }.
 * Returns: 201 with { message, note, notes }.
 */
export const addNote = async (req, res) => {
    try {
        const id = req.params.id;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid intervention ID" });
        }

        const body = req.body || {};
        let content = body.content;
        if (content === undefined) {
            content = body.text;
        }

        if (typeof content !== "string") {
            return res.status(400).json({
                message: "Note content is required and must be a string"
            });
        }

        const trimmedContent = content.trim();
        if (trimmedContent.length < 1 || trimmedContent.length > 1000) {
            return res.status(400).json({
                message: "Note content must be between 1 and 1000 characters"
            });
        }

        const { note, notes } = await addInterventionNote(
            id,
            req.user,
            trimmedContent
        );

        return res.status(201).json({
            message: "Note added successfully",
            note,
            notes
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            message: error.message
        });
    }
};

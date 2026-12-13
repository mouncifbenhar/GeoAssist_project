import {
    updateTechnicianPosition,
    updateTechnicianAvailability
} from "../services/technician.service.js";

// Simple helper to read and validate GeoJSON Point or { longitude, latitude }
function readGeoPointFromBody(body) {
    if (!body) {
        return { error: "GeoJSON Point position is required" };
    }

    let lon;
    let lat;

    if (body.type !== undefined || body.coordinates !== undefined) {
        if (body.type !== "Point" || !Array.isArray(body.coordinates) || body.coordinates.length !== 2) {
            return { error: "Position must be { type: 'Point', coordinates: [longitude, latitude] }" };
        }
        lon = body.coordinates[0];
        lat = body.coordinates[1];
    } else if (body.location) {
        if (body.location.type !== "Point" || !Array.isArray(body.location.coordinates) || body.location.coordinates.length !== 2) {
            return { error: "location must be { type: 'Point', coordinates: [longitude, latitude] }" };
        }
        lon = body.location.coordinates[0];
        lat = body.location.coordinates[1];
    } else if (body.longitude !== undefined && body.latitude !== undefined) {
        lon = body.longitude;
        lat = body.latitude;
    } else {
        return { error: "GeoJSON Point position (or longitude and latitude) is required" };
    }

    if (typeof lon !== "number" || typeof lat !== "number" || !Number.isFinite(lon) || !Number.isFinite(lat)) {
        return { error: "Longitude and latitude must be valid numbers" };
    }
    if (lon < -180 || lon > 180 || lat < -90 || lat > 90) {
        return { error: "Coordinates out of range (longitude -180..180, latitude -90..90)" };
    }

    return {
        point: {
            type: "Point",
            coordinates: [lon, lat]
        }
    };
}

/**
 * Handles PATCH /api/techniciens/me/position.
 * Receives: GeoJSON Point { type: "Point", coordinates: [lon, lat] } or { longitude, latitude }.
 * Returns: 200 with updated currentLocation and locationUpdatedAt.
 */
export const updatePosition = async (req, res) => {
    try {
        const geoResult = readGeoPointFromBody(req.body);
        if (geoResult.error) {
            return res.status(400).json({ message: geoResult.error });
        }

        const updatedTechnician = await updateTechnicianPosition(
            req.user.id,
            geoResult.point
        );

        if (!updatedTechnician) {
            return res.status(404).json({
                message: "Technician not found"
            });
        }

        return res.status(200).json({
            message: "Position updated successfully",
            currentLocation: updatedTechnician.currentLocation,
            locationUpdatedAt: updatedTechnician.locationUpdatedAt
        });
    } catch (error) {
        return res.status(500).json({
            message: error.message
        });
    }
};

/**
 * Handles PATCH /api/techniciens/me/disponibilite.
 * Receives: boolean isAvailable (or disponible).
 * Returns: 200 with updated isAvailable status.
 */
export const updateAvailability = async (req, res) => {
    try {
        const body = req.body || {};
        let isAvailable = body.isAvailable;
        if (isAvailable === undefined) {
            isAvailable = body.disponible;
        }

        if (typeof isAvailable !== "boolean") {
            return res.status(400).json({
                message: "isAvailable must be a boolean (true or false)"
            });
        }

        const updatedTechnician = await updateTechnicianAvailability(
            req.user.id,
            isAvailable
        );

        if (!updatedTechnician) {
            return res.status(404).json({
                message: "Technician not found"
            });
        }

        return res.status(200).json({
            message: "Availability updated successfully",
            isAvailable: updatedTechnician.isAvailable
        });
    } catch (error) {
        return res.status(500).json({
            message: error.message
        });
    }
};

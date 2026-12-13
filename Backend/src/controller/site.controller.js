import {
    getClientSites,
    createSite,
    updateSite
} from "../services/site.service.js";

// Simple helper to extract and validate a GeoJSON Point from request body
function readGeoPointFromBody(body) {
    if (body.location) {
        const loc = body.location;
        if (loc.type !== "Point" || !Array.isArray(loc.coordinates) || loc.coordinates.length !== 2) {
            return { error: "location must be { type: 'Point', coordinates: [longitude, latitude] }" };
        }
        const lon = loc.coordinates[0];
        const lat = loc.coordinates[1];
        if (typeof lon !== "number" || typeof lat !== "number" || !Number.isFinite(lon) || !Number.isFinite(lat)) {
            return { error: "Longitude and latitude must be valid numbers" };
        }
        if (lon < -180 || lon > 180 || lat < -90 || lat > 90) {
            return { error: "Coordinates out of range (longitude -180..180, latitude -90..90)" };
        }
        return { point: { type: "Point", coordinates: [lon, lat] } };
    }

    if (body.longitude !== undefined && body.latitude !== undefined) {
        const lon = body.longitude;
        const lat = body.latitude;
        if (typeof lon !== "number" || typeof lat !== "number" || !Number.isFinite(lon) || !Number.isFinite(lat)) {
            return { error: "Longitude and latitude must be valid numbers" };
        }
        if (lon < -180 || lon > 180 || lat < -90 || lat > 90) {
            return { error: "Coordinates out of range (longitude -180..180, latitude -90..90)" };
        }
        return { point: { type: "Point", coordinates: [lon, lat] } };
    }

    return { error: "GeoJSON Point location is required" };
}

/**
 * Handles GET /api/sites for the logged-in client.
 * Returns: 200 with { count, sites }.
 */
export const listSites = async (req, res) => {
    try {
        const sites = await getClientSites(req.user.id);
        return res.status(200).json({
            count: sites.length,
            sites
        });
    } catch (error) {
        return res.status(500).json({
            message: error.message
        });
    }
};

/**
 * Handles POST /api/sites to create a new site for the logged-in client.
 * Receives: { name, address, area (or secteur), location }.
 * Returns: 201 with { message, site }.
 */
export const create = async (req, res) => {
    try {
        const body = req.body || {};
        const name = body.name;
        const address = body.address;
        const areaId = body.area || body.secteur;

        if (typeof name !== "string" || name.trim().length === 0) {
            return res.status(400).json({ message: "Site name is required" });
        }

        if (typeof address !== "string" || address.trim().length === 0) {
            return res.status(400).json({ message: "Site address is required" });
        }

        if (!areaId || typeof areaId !== "string") {
            return res.status(400).json({ message: "Secteur (area) ID is required" });
        }

        const geoResult = readGeoPointFromBody(body);
        if (geoResult.error) {
            return res.status(400).json({ message: geoResult.error });
        }

        const site = await createSite(req.user.id, {
            name: name.trim(),
            address: address.trim(),
            areaId,
            location: geoResult.point
        });

        return res.status(201).json({
            message: "Site created successfully",
            site
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            message: error.message
        });
    }
};

/**
 * Handles PATCH /api/sites/:id to update a client's site.
 * Receives: params.id and optional { name, address, area, location }.
 * Returns: 200 with { message, site }.
 */
export const update = async (req, res) => {
    try {
        const body = req.body || {};

        if (body.client !== undefined) {
            return res.status(403).json({
                message: "Site ownership cannot be changed"
            });
        }

        let name;
        if (body.name !== undefined) {
            if (typeof body.name !== "string" || body.name.trim().length === 0) {
                return res.status(400).json({ message: "Site name must be a non-empty string" });
            }
            name = body.name.trim();
        }

        let address;
        if (body.address !== undefined) {
            if (typeof body.address !== "string" || body.address.trim().length === 0) {
                return res.status(400).json({ message: "Site address must be a non-empty string" });
            }
            address = body.address.trim();
        }

        let areaId;
        if (body.area !== undefined) {
            areaId = body.area;
        } else if (body.secteur !== undefined) {
            areaId = body.secteur;
        }
        if (areaId !== undefined && (typeof areaId !== "string" || areaId.trim().length === 0)) {
            return res.status(400).json({ message: "Secteur (area) ID must be a valid string" });
        }

        let location;
        if (body.location !== undefined || body.longitude !== undefined || body.latitude !== undefined) {
            const geoResult = readGeoPointFromBody(body);
            if (geoResult.error) {
                return res.status(400).json({ message: geoResult.error });
            }
            location = geoResult.point;
        }

        if (name === undefined && address === undefined && areaId === undefined && location === undefined) {
            return res.status(400).json({
                message: "Please provide at least one field to update (name, address, area, or location)"
            });
        }

        const site = await updateSite(req.params.id, req.user.id, {
            name,
            address,
            areaId,
            location
        });

        return res.status(200).json({
            message: "Site updated successfully",
            site
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            message: error.message
        });
    }
};

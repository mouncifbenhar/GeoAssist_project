import mongoose from "mongoose";
import Intervention, { INTERVENTION_STATUSES } from "../models/Intervention.js";
import Location from "../models/Location.js";
import User from "../models/User.js";

export const ALLOWED_STATUSES = INTERVENTION_STATUSES;
export const ACTIVE_MISSION_STATUSES = ["affectee", "en_cours"];

export const MIN_SEARCH_RADIUS_KM = 0.1;
export const MAX_SEARCH_RADIUS_KM = 50;
export const DEFAULT_SEARCH_RADIUS_KM = 5;
export const MAX_NEARBY_RESULTS = 5;

export const isValidStatusTransition = (currentStatus, nextStatus) => {
    if (currentStatus === "affectee" && nextStatus === "en_cours") {
        return true;
    }
    if (currentStatus === "en_cours" && nextStatus === "terminee") {
        return true;
    }
    return false;
};

/**
 * Calculates straight-line distance in meters between two [lon, lat] points (Haversine formula).
 */
export const calculateDistanceMeters = (coordsA, coordsB) => {
    const lon1 = coordsA[0];
    const lat1 = coordsA[1];
    const lon2 = coordsB[0];
    const lat2 = coordsB[1];

    const toRad = (deg) => (deg * Math.PI) / 180;
    const earthRadiusMeters = 6371000;

    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);

    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) *
            Math.cos(toRad(lat2)) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return earthRadiusMeters * c;
};

/**
 * Creates a new intervention for a client's registered site.
 * Receives: clientId (string), { title, description, siteId }.
 * Returns: created intervention document with populated client, site, and area.
 * MongoDB: Location.findById verifies site ownership and active sector;
 *          Intervention.create saves an independent copy of the site's GPS coordinates and initial history.
 */
export const createIntervention = async (
    clientId,
    { title, description, siteId }
) => {
    if (!mongoose.Types.ObjectId.isValid(siteId)) {
        const error = new Error("Invalid site ID");
        error.statusCode = 400;
        throw error;
    }

    const site = await Location.findById(siteId).populate("area");
    if (!site) {
        const error = new Error("Site not found");
        error.statusCode = 404;
        throw error;
    }

    if (site.client.toString() !== clientId) {
        const error = new Error(
            "Access denied. You can only report interventions on your own sites"
        );
        error.statusCode = 403;
        throw error;
    }

    if (!site.area || !site.area.active) {
        const error = new Error(
            "Cannot create intervention for a site in an inactive secteur"
        );
        error.statusCode = 400;
        throw error;
    }

    const now = new Date();

    // Copy the site's coordinates into a new array so later site edits cannot change this intervention
    const snapshotLocation = {
        type: "Point",
        coordinates: [site.location.coordinates[0], site.location.coordinates[1]]
    };

    const intervention = await Intervention.create({
        title,
        description,
        client: clientId,
        site: site._id,
        area: site.area._id,
        location: snapshotLocation,
        status: "a_prendre_en_charge",
        history: [
            {
                status: "a_prendre_en_charge",
                actor: clientId,
                changedAt: now
            }
        ],
        createdAt: now
    });

    await intervention.populate([
        { path: "client", select: "name email role" },
        { path: "site", select: "name address location" },
        { path: "area", select: "code label active" }
    ]);

    return intervention;
};

/**
 * Lists interventions for the logged-in user (client's own reports or technician's assigned missions).
 * Receives: user ({ id, role }), { status, areaId }.
 * Returns: array of intervention documents sorted newest first.
 * MongoDB: Intervention.find(filter) filters by owner/assignee plus optional status and sector.
 */
export const listInterventions = async (user, { status, areaId } = {}) => {
    const filter = {};

    if (user.role === "client") {
        filter.client = user.id;
    } else if (user.role === "technician") {
        filter.technician = user.id;
    } else {
        const error = new Error("Access denied");
        error.statusCode = 403;
        throw error;
    }

    if (status) {
        filter.status = status;
    }

    if (areaId) {
        if (!mongoose.Types.ObjectId.isValid(areaId)) {
            const error = new Error("Invalid secteur ID");
            error.statusCode = 400;
            throw error;
        }
        filter.area = areaId;
    }

    const interventions = await Intervention.find(filter)
        .populate("site", "name address location")
        .populate("area", "code label active")
        .populate("client", "name email role")
        .populate("technician", "name email role isAvailable currentLocation")
        .sort({ createdAt: -1 });

    return interventions;
};

/**
 * Gets full details (including notes and status history) of one intervention.
 * Receives: interventionId (string), user ({ id, role }).
 * Returns: intervention document if the user is the author client or assigned technician.
 * MongoDB: Intervention.findById loads the document and populates related names/roles.
 */
export const getInterventionById = async (interventionId, user) => {
    const intervention = await Intervention.findById(interventionId)
        .populate("client", "name email role")
        .populate("technician", "name email role isAvailable")
        .populate("site", "name address location")
        .populate("area", "code label active")
        .populate("notes.author", "name email role")
        .populate("history.actor", "name email role");

    if (!intervention) {
        const error = new Error("Intervention not found");
        error.statusCode = 404;
        throw error;
    }

    const isOwnerClient =
        user.role === "client" &&
        intervention.client &&
        intervention.client._id.toString() === user.id;

    const isAssignedTechnician =
        user.role === "technician" &&
        intervention.technician &&
        intervention.technician._id.toString() === user.id;

    if (!isOwnerClient && !isAssignedTechnician) {
        const error = new Error(
            "Access denied. You do not have permission to view this intervention"
        );
        error.statusCode = 403;
        throw error;
    }

    return intervention;
};

/**
 * Finds up to 5 open interventions near an available technician within rayonKm (0.1 to 50 km).
 * Receives: technicianId (string), rayonKm (number).
 * Returns: array of up to 5 interventions sorted closest to farthest with limited fields and distanceKm.
 * MongoDB: Intervention.aggregate with $geoNear (using the 2dsphere index) finds and sorts nearby points.
 */
export const getNearbyAvailableInterventions = async (
    technicianId,
    rayonKm = DEFAULT_SEARCH_RADIUS_KM
) => {
    if (
        typeof rayonKm !== "number" ||
        !Number.isFinite(rayonKm) ||
        rayonKm < MIN_SEARCH_RADIUS_KM ||
        rayonKm > MAX_SEARCH_RADIUS_KM
    ) {
        const error = new Error(
            `rayon must be between ${MIN_SEARCH_RADIUS_KM} and ${MAX_SEARCH_RADIUS_KM} km`
        );
        error.statusCode = 400;
        throw error;
    }

    const technician = await User.findOne({
        _id: technicianId,
        role: "technician"
    }).select("-password");

    if (!technician) {
        const error = new Error("Technician not found");
        error.statusCode = 404;
        throw error;
    }

    if (technician.isAvailable !== true) {
        const error = new Error("Technician is currently unavailable");
        error.statusCode = 400;
        throw error;
    }

    if (
        !technician.currentLocation ||
        !Array.isArray(technician.currentLocation.coordinates) ||
        technician.currentLocation.coordinates.length !== 2
    ) {
        const error = new Error(
            "Technician current location is not set. Please update your position first"
        );
        error.statusCode = 400;
        throw error;
    }

    const activeMission = await Intervention.findOne({
        technician: technicianId,
        status: { $in: ACTIVE_MISSION_STATUSES }
    });

    if (activeMission) {
        const error = new Error("Technician already has an active intervention");
        error.statusCode = 409;
        throw error;
    }

    // $geoNear expects maxDistance in meters when using a 2dsphere index
    const maxDistanceMeters = rayonKm * 1000;

    const interventions = await Intervention.aggregate([
        {
            $geoNear: {
                near: technician.currentLocation,
                distanceField: "distanceMeters",
                maxDistance: maxDistanceMeters,
                spherical: true,
                query: {
                    status: "a_prendre_en_charge",
                    technician: null
                }
            }
        },
        { $limit: MAX_NEARBY_RESULTS },
        {
            $lookup: {
                from: "locations",
                localField: "site",
                foreignField: "_id",
                as: "site"
            }
        },
        {
            $unwind: {
                path: "$site",
                preserveNullAndEmptyArrays: true
            }
        },
        {
            $lookup: {
                from: "areas",
                localField: "area",
                foreignField: "_id",
                as: "area"
            }
        },
        {
            $unwind: {
                path: "$area",
                preserveNullAndEmptyArrays: true
            }
        },
        {
            $project: {
                _id: 1,
                title: 1,
                location: 1,
                status: 1,
                createdAt: 1,
                distanceKm: {
                    $round: [{ $divide: ["$distanceMeters", 1000] }, 3]
                },
                site: {
                    _id: "$site._id",
                    name: "$site.name",
                    address: "$site.address"
                },
                area: {
                    _id: "$area._id",
                    code: "$area.code",
                    label: "$area.label"
                }
            }
        }
    ]);

    return interventions;
};


export const acceptIntervention = async (
    interventionId,
    technicianId,
    maxDistanceMeters = MAX_SEARCH_RADIUS_KM * 1000
) => {
    const technician = await User.findOne({
        _id: technicianId,
        role: "technician"
    }).select("-password");

    if (!technician) {
        const error = new Error("Technician not found");
        error.statusCode = 404;
        throw error;
    }

    if (technician.isAvailable !== true) {
        const error = new Error("Technician is currently unavailable");
        error.statusCode = 400;
        throw error;
    }

    if (
        !technician.currentLocation ||
        !Array.isArray(technician.currentLocation.coordinates) ||
        technician.currentLocation.coordinates.length !== 2
    ) {
        const error = new Error(
            "Technician current location is not set. Please update your position first"
        );
        error.statusCode = 400;
        throw error;
    }

    const activeMission = await Intervention.findOne({
        technician: technicianId,
        status: { $in: ACTIVE_MISSION_STATUSES }
    });

    if (activeMission) {
        const error = new Error("Technician already has an active intervention");
        error.statusCode = 409;
        throw error;
    }

    const intervention = await Intervention.findById(interventionId);
    if (!intervention) {
        const error = new Error("Intervention not found");
        error.statusCode = 404;
        throw error;
    }

    if (intervention.status !== "a_prendre_en_charge" || intervention.technician) {
        const error = new Error(
            "Intervention has already been accepted or is no longer available"
        );
        error.statusCode = 409;
        throw error;
    }

    const distance = calculateDistanceMeters(
        technician.currentLocation.coordinates,
        intervention.location.coordinates
    );

    if (distance > maxDistanceMeters) {
        const error = new Error(
            `Intervention is too far away (${Math.round(distance)}m; maximum allowed is ${maxDistanceMeters}m)`
        );
        error.statusCode = 400;
        throw error;
    }

    const now = new Date();
    const acceptedIntervention = await Intervention.findOneAndUpdate(
        {
            _id: interventionId,
            status: "a_prendre_en_charge",
            technician: null
        },
        {
            $set: {
                technician: technicianId,
                status: "affectee"
            },
            $push: {
                history: {
                    status: "affectee",
                    actor: technicianId,
                    changedAt: now
                }
            }
        },
        {
            returnDocument: "after",
            runValidators: true
        }
    )
        .populate("client", "name email role")
        .populate("technician", "name email role isAvailable")
        .populate("site", "name address location")
        .populate("area", "code label active");

    if (!acceptedIntervention) {
        const error = new Error(
            "Intervention has already been accepted by another technician"
        );
        error.statusCode = 409;
        throw error;
    }

    return {
        intervention: acceptedIntervention,
        distance: Math.round(distance * 100) / 100,
        distanceKm: Math.round((distance / 1000) * 1000) / 1000
    };
};

/**
 * Updates the status of an assigned intervention (affectee -> en_cours -> terminee).
 * Receives: interventionId (string), technicianId (string), nextStatus (string).
 * Returns: updated intervention document.
 * MongoDB: Intervention.findOneAndUpdate updates status, sets closedAt when terminee,
 *          and pushes the new history entry in the same write.
 */
export const updateInterventionStatus = async (
    interventionId,
    technicianId,
    nextStatus
) => {
    const intervention = await Intervention.findById(interventionId);

    if (!intervention) {
        const error = new Error("Intervention not found");
        error.statusCode = 404;
        throw error;
    }

    if (
        !intervention.technician ||
        intervention.technician.toString() !== technicianId
    ) {
        const error = new Error(
            "Access denied. Only the assigned technician can update the status"
        );
        error.statusCode = 403;
        throw error;
    }

    if (!isValidStatusTransition(intervention.status, nextStatus)) {
        const error = new Error(
            `Invalid status transition from '${intervention.status}' to '${nextStatus}'`
        );
        error.statusCode = 409;
        throw error;
    }

    const now = new Date();
    const updateFields = { status: nextStatus };
    if (nextStatus === "terminee") {
        updateFields.closedAt = now;
    }

    const updatedIntervention = await Intervention.findOneAndUpdate(
        {
            _id: interventionId,
            technician: technicianId,
            status: intervention.status
        },
        {
            $set: updateFields,
            $push: {
                history: {
                    status: nextStatus,
                    actor: technicianId,
                    changedAt: now
                }
            }
        },
        {
            returnDocument: "after",
            runValidators: true
        }
    )
        .populate("client", "name email role")
        .populate("technician", "name email role isAvailable")
        .populate("site", "name address location")
        .populate("area", "code label active");

    if (!updatedIntervention) {
        const error = new Error(
            "Intervention status could not be updated because it changed concurrently"
        );
        error.statusCode = 409;
        throw error;
    }

    return updatedIntervention;
};

/**
 * Adds a text note to an open intervention (allowed only for author client or assigned technician).
 * Receives: interventionId (string), user ({ id, role }), content (string, 1..1000 chars).
 * Returns: { note, notes }.
 * MongoDB: Intervention.findOneAndUpdate verifies status is not "terminee" and uses $push to add the note.
 */
export const addInterventionNote = async (interventionId, user, content) => {
    const intervention = await Intervention.findById(interventionId);

    if (!intervention) {
        const error = new Error("Intervention not found");
        error.statusCode = 404;
        throw error;
    }

    const isOwnerClient =
        user.role === "client" && intervention.client.toString() === user.id;

    const isAssignedTechnician =
        user.role === "technician" &&
        intervention.technician &&
        intervention.technician.toString() === user.id;

    if (!isOwnerClient && !isAssignedTechnician) {
        const error = new Error(
            "Access denied. Only the intervention client or assigned technician can add notes"
        );
        error.statusCode = 403;
        throw error;
    }

    if (intervention.status === "terminee") {
        const error = new Error("Cannot add notes to a closed intervention");
        error.statusCode = 409;
        throw error;
    }

    const newNote = {
        author: user.id,
        content,
        createdAt: new Date()
    };

    const updatedIntervention = await Intervention.findOneAndUpdate(
        {
            _id: interventionId,
            status: { $ne: "terminee" }
        },
        { $push: { notes: newNote } },
        {
            returnDocument: "after",
            runValidators: true
        }
    ).populate("notes.author", "name email role");

    if (!updatedIntervention) {
        const error = new Error("Cannot add notes to a closed intervention");
        error.statusCode = 409;
        throw error;
    }

    const addedNote =
        updatedIntervention.notes[updatedIntervention.notes.length - 1];

    return {
        note: addedNote,
        notes: updatedIntervention.notes
    };
};

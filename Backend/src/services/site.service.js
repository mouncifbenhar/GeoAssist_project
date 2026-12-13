import mongoose from "mongoose";
import Location from "../models/Location.js";
import Area from "../models/Area.js";
import Intervention from "../models/Intervention.js";


export const getClientSites = async (clientId) => {
    const sites = await Location.find({ client: clientId })
        .populate("area", "code label active")
        .sort({ createdAt: -1 });

    return sites;
};


export const createSite = async (clientId, { name, address, areaId, location }) => {
    if (!mongoose.Types.ObjectId.isValid(areaId)) {
        const error = new Error("Invalid secteur ID");
        error.statusCode = 400;
        throw error;
    }

    const area = await Area.findById(areaId);
    if (!area) {
        const error = new Error("Secteur not found");
        error.statusCode = 404;
        throw error;
    }

    if (!area.active) {
        const error = new Error("Only active secteurs can be selected for new sites");
        error.statusCode = 400;
        throw error;
    }

    const site = await Location.create({
        name,
        address,
        client: clientId,
        area: area._id,
        location
    });

    await site.populate("area", "code label active");
    return site;
};


export const updateSite = async (
    siteId,
    clientId,
    { name, address, areaId, location }
) => {
    if (!mongoose.Types.ObjectId.isValid(siteId)) {
        const error = new Error("Invalid site ID");
        error.statusCode = 400;
        throw error;
    }

    const site = await Location.findById(siteId);
    if (!site) {
        const error = new Error("Site not found");
        error.statusCode = 404;
        throw error;
    }

    if (site.client.toString() !== clientId) {
        const error = new Error("Access denied. You can only modify your own sites");
        error.statusCode = 403;
        throw error;
    }

    // Check if any intervention has already been reported on this site
    const hasInterventions = await Intervention.exists({ site: site._id });
    if (hasInterventions && (areaId !== undefined || location !== undefined)) {
        const error = new Error(
            "Site location and secteur are frozen after the first intervention"
        );
        error.statusCode = 409;
        throw error;
    }

    const updates = {};
    if (name !== undefined) {
        updates.name = name;
    }
    if (address !== undefined) {
        updates.address = address;
    }

    if (areaId !== undefined) {
        if (!mongoose.Types.ObjectId.isValid(areaId)) {
            const error = new Error("Invalid secteur ID");
            error.statusCode = 400;
            throw error;
        }
        const area = await Area.findById(areaId);
        if (!area) {
            const error = new Error("Secteur not found");
            error.statusCode = 404;
            throw error;
        }
        if (!area.active) {
            const error = new Error("Only active secteurs can be selected for sites");
            error.statusCode = 400;
            throw error;
        }
        updates.area = area._id;
    }

    if (location !== undefined) {
        updates.location = location;
    }

    const updatedSite = await Location.findByIdAndUpdate(
        site._id,
        { $set: updates },
        { returnDocument: "after", runValidators: true }
    ).populate("area", "code label active");

    return updatedSite;
};

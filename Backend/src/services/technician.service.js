import User from "../models/User.js";


export const updateTechnicianPosition = async (technicianId, point) => {
    const updatedTechnician = await User.findOneAndUpdate(
        { _id: technicianId, role: "technician" },
        {
            currentLocation: point,
            locationUpdatedAt: new Date()
        },
        {
            returnDocument: "after",
            runValidators: true
        }
    ).select("-password");

    return updatedTechnician;
};


export const updateTechnicianAvailability = async (technicianId, isAvailable) => {
    const updatedTechnician = await User.findOneAndUpdate(
        { _id: technicianId, role: "technician" },
        { isAvailable },
        {
            returnDocument: "after",
            runValidators: true
        }
    ).select("-password");

    return updatedTechnician;
};

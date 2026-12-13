import mongoose from "mongoose";

// Validate GeoJSON Point coordinates: [longitude, latitude]
function validateCoordinates(coords) {
    if (!Array.isArray(coords) || coords.length !== 2) {
        return false;
    }
    const lon = coords[0];
    const lat = coords[1];
    if (typeof lon !== "number" || typeof lat !== "number") {
        return false;
    }
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
        return false;
    }
    if (lon < -180 || lon > 180 || lat < -90 || lat > 90) {
        return false;
    }
    return true;
}

const locationSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
        address: {
            type: String,
            required: true,
            trim: true
        },
        client: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        area: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Area",
            required: true
        },
        location: {
            type: {
                type: String,
                enum: ["Point"],
                required: true
            },
            coordinates: {
                type: [Number],
                required: true,
                default: undefined,
                validate: {
                    validator: validateCoordinates,
                    message: "Coordinates must be [longitude, latitude]"
                }
            }
        }
    },
    { timestamps: true }
);

locationSchema.index({ location: "2dsphere" });
locationSchema.index({ client: 1 });

const Location = mongoose.model("Location", locationSchema);

export default Location;

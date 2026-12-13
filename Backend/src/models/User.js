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

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        password: {
            type: String,
            required: true
        },
        role: {
            type: String,
            enum: ["client", "technician"],
            required: true,
            default: "client"
        },
        // Technicians start unavailable (indisponible) by default
        isAvailable: {
            type: Boolean,
            default: function () {
                if (this.role === "technician") {
                    return false;
                }
                return undefined;
            }
        },
        currentLocation: {
            type: {
                type: String,
                enum: ["Point"]
            },
            coordinates: {
                type: [Number],
                default: undefined,
                validate: {
                    validator: validateCoordinates,
                    message: "Coordinates must be [longitude, latitude]"
                }
            }
        },
        locationUpdatedAt: {
            type: Date
        }
    },
    { timestamps: true }
);

userSchema.index({ currentLocation: "2dsphere" });

const User = mongoose.model("User", userSchema);

export default User;

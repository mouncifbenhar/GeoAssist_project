import mongoose from "mongoose";

export const INTERVENTION_STATUSES = [
    "a_prendre_en_charge",
    "affectee",
    "en_cours",
    "terminee"
];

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

const noteSchema = new mongoose.Schema({
    author: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    content: {
        type: String,
        required: true,
        trim: true,
        minlength: 1,
        maxlength: 1000
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

const historySchema = new mongoose.Schema(
    {
        status: {
            type: String,
            enum: INTERVENTION_STATUSES,
            required: true
        },
        actor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        changedAt: {
            type: Date,
            default: Date.now
        }
    },
    { _id: false }
);

const interventionSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        required: true,
        trim: true
    },
    client: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    site: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Location",
        required: true
    },
    area: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Area",
        required: true
    },
    technician: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
    },
    // Snapshot of the site's GPS coordinates at creation time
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
    },
    status: {
        type: String,
        required: true,
        enum: INTERVENTION_STATUSES,
        default: "a_prendre_en_charge"
    },
    notes: {
        type: [noteSchema],
        default: []
    },
    history: {
        type: [historySchema],
        default: []
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    closedAt: {
        type: Date
    }
});

// Required 2dsphere index for $geoNear proximity queries
interventionSchema.index({ location: "2dsphere" });
interventionSchema.index({ client: 1, status: 1, area: 1 });
interventionSchema.index({ technician: 1, status: 1 });

const Intervention = mongoose.model("Intervention", interventionSchema);

export default Intervention;

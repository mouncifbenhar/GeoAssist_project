import mongoose from "mongoose";

const areaSchema = new mongoose.Schema(
    {
        code: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            uppercase: true
        },
        label: {
            type: String,
            required: true,
            trim: true
        },
        active: {
            type: Boolean,
            default: true
        },
        area: {
            type: {
                type: String,
                enum: ["Polygon"]
            },
            coordinates: {
                type: mongoose.Schema.Types.Mixed
            }
        }
    },
    { timestamps: true }
);

areaSchema.index({ area: "2dsphere" }, { sparse: true });

const Area = mongoose.model("Area", areaSchema);

export default Area;

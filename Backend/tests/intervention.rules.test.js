import { describe, it, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import User from "../src/models/User.js";
import Area from "../src/models/Area.js";
import Location from "../src/models/Location.js";
import Intervention from "../src/models/Intervention.js";
import {
    isValidStatusTransition,
    calculateDistanceMeters,
    createIntervention,
    getNearbyAvailableInterventions,
    acceptIntervention,
    updateInterventionStatus,
    getInterventionById,
    addInterventionNote
} from "../src/services/intervention.service.js";
import { createSite, updateSite } from "../src/services/site.service.js";
import { getAreaStatistics } from "../src/services/stats.service.js";
import { updateAvailability } from "../src/controller/technician.controller.js";
import { getStatsByArea } from "../src/controller/stats.controller.js";

const CLIENT_ID = "507f1f77bcf86cd799439001";
const OTHER_CLIENT_ID = "507f1f77bcf86cd799439002";
const TECH_ID = "507f1f77bcf86cd799439011";
const OTHER_TECH_ID = "507f1f77bcf86cd799439022";
const SITE_ID = "507f1f77bcf86cd799439044";
const AREA_ID = "507f1f77bcf86cd799439055";
const INTERVENTION_ID = "507f1f77bcf86cd799439033";

const mockFindOneSelect = (result) => ({
    select: async () => result
});

const mockPopulateChain = (result) => {
    const chain = {
        populate: () => chain,
        then: (resolve, reject) => Promise.resolve(result).then(resolve, reject)
    };
    return chain;
};

afterEach(() => {
    mock.restoreAll();
});

describe("User model defaults", () => {
    it("defaults technician availability to false (indisponible)", () => {
        const tech = new User({
            name: "Karim",
            email: "karim@geoassist.ma",
            password: "hashedpassword",
            role: "technician"
        });
        assert.equal(tech.isAvailable, false);
    });
});

describe("Intervention status transition rules", () => {
    it("allows only affectee -> en_cours and en_cours -> terminee", () => {
        assert.equal(isValidStatusTransition("affectee", "en_cours"), true);
        assert.equal(isValidStatusTransition("en_cours", "terminee"), true);

        assert.equal(isValidStatusTransition("a_prendre_en_charge", "en_cours"), false);
        assert.equal(isValidStatusTransition("a_prendre_en_charge", "terminee"), false);
        assert.equal(isValidStatusTransition("affectee", "terminee"), false);
        assert.equal(isValidStatusTransition("en_cours", "affectee"), false);
        assert.equal(isValidStatusTransition("terminee", "en_cours"), false);
        assert.equal(isValidStatusTransition("en_cours", "en_cours"), false);
    });

    it("rejects closing an intervention still in affectee status with 409", async () => {
        mock.method(Intervention, "findById", async () => ({
            _id: INTERVENTION_ID,
            technician: TECH_ID,
            status: "affectee"
        }));

        await assert.rejects(
            () => updateInterventionStatus(INTERVENTION_ID, TECH_ID, "terminee"),
            (err) => {
                assert.equal(err.statusCode, 409);
                assert.match(err.message, /Invalid status transition/);
                return true;
            }
        );
    });

    it("rejects status update by a non-assigned technician with 403", async () => {
        mock.method(Intervention, "findById", async () => ({
            _id: INTERVENTION_ID,
            technician: OTHER_TECH_ID,
            status: "affectee"
        }));

        await assert.rejects(
            () => updateInterventionStatus(INTERVENTION_ID, TECH_ID, "en_cours"),
            (err) => {
                assert.equal(err.statusCode, 403);
                assert.match(err.message, /assigned technician/i);
                return true;
            }
        );
    });

    it("sets closedAt and appends history in the same update when transitioning en_cours -> terminee", async () => {
        mock.method(Intervention, "findById", async () => ({
            _id: INTERVENTION_ID,
            technician: TECH_ID,
            status: "en_cours"
        }));

        let capturedUpdate = null;
        mock.method(Intervention, "findOneAndUpdate", (_filter, update) => {
            capturedUpdate = update;
            return mockPopulateChain({
                _id: INTERVENTION_ID,
                technician: TECH_ID,
                status: "terminee",
                closedAt: update.$set.closedAt
            });
        });

        const updated = await updateInterventionStatus(
            INTERVENTION_ID,
            TECH_ID,
            "terminee"
        );

        assert.equal(updated.status, "terminee");
        assert.ok(capturedUpdate.$set.closedAt instanceof Date);
        assert.equal(capturedUpdate.$push.history.status, "terminee");
        assert.equal(capturedUpdate.$push.history.actor, TECH_ID);
        assert.ok(capturedUpdate.$push.history.changedAt instanceof Date);
    });
});

describe("Intervention prise en charge & proximity rules", () => {
    it("prepares status update, technician assignment, and history entry on valid prise en charge", async () => {
        mock.method(User, "findOne", () =>
            mockFindOneSelect({
                _id: TECH_ID,
                role: "technician",
                isAvailable: true,
                currentLocation: { type: "Point", coordinates: [-2.9067, 35.2117] }
            })
        );
        mock.method(Intervention, "findOne", async () => null);
        mock.method(Intervention, "findById", async () => ({
            _id: INTERVENTION_ID,
            status: "a_prendre_en_charge",
            technician: undefined,
            location: { type: "Point", coordinates: [-2.9068, 35.2118] }
        }));

        let capturedUpdate = null;
        mock.method(Intervention, "findOneAndUpdate", (_filter, update) => {
            capturedUpdate = update;
            return mockPopulateChain({
                _id: INTERVENTION_ID,
                status: "affectee",
                technician: TECH_ID
            });
        });

        const result = await acceptIntervention(INTERVENTION_ID, TECH_ID, 5000);
        assert.equal(result.intervention.status, "affectee");
        assert.equal(result.intervention.technician, TECH_ID);
        assert.ok(result.distance >= 0 && result.distance < 100);
        assert.equal(capturedUpdate.$set.status, "affectee");
        assert.equal(capturedUpdate.$set.technician, TECH_ID);
        assert.equal(capturedUpdate.$push.history.status, "affectee");
        assert.equal(capturedUpdate.$push.history.actor, TECH_ID);
        assert.ok(capturedUpdate.$push.history.changedAt instanceof Date);
    });

    for (const scenario of [
        {
            name: "unavailable technician",
            isAvailable: false,
            activeMission: null,
            expectedStatus: 400,
            expectedMessage: /unavailable/i
        },
        {
            name: "already-busy technician",
            isAvailable: true,
            activeMission: {
                _id: "507f1f77bcf86cd799439099",
                technician: TECH_ID,
                status: "en_cours"
            },
            expectedStatus: 409,
            expectedMessage: /already has an active intervention/i
        }
    ]) {
        it(`rejects ${scenario.name} when taking a new intervention (${scenario.expectedStatus})`, async () => {
            mock.method(User, "findOne", () =>
                mockFindOneSelect({
                    _id: TECH_ID,
                    role: "technician",
                    isAvailable: scenario.isAvailable,
                    currentLocation: { type: "Point", coordinates: [-2.9067, 35.2117] }
                })
            );
            mock.method(Intervention, "findOne", async () => scenario.activeMission);

            await assert.rejects(
                () => acceptIntervention(INTERVENTION_ID, TECH_ID, 5000),
                (err) => {
                    assert.equal(err.statusCode, scenario.expectedStatus);
                    assert.match(err.message, scenario.expectedMessage);
                    return true;
                }
            );
        });
    }

    it("rejects a technician who is outside the allowed distance with 400", async () => {
        mock.method(User, "findOne", () =>
            mockFindOneSelect({
                _id: TECH_ID,
                role: "technician",
                isAvailable: true,
                currentLocation: { type: "Point", coordinates: [-7.5898, 33.5731] }
            })
        );
        mock.method(Intervention, "findOne", async () => null);
        mock.method(Intervention, "findById", async () => ({
            _id: INTERVENTION_ID,
            status: "a_prendre_en_charge",
            technician: undefined,
            location: { type: "Point", coordinates: [-2.9067, 35.2117] }
        }));

        const distance = calculateDistanceMeters(
            [-7.5898, 33.5731],
            [-2.9067, 35.2117]
        );
        assert.ok(distance > 5000);

        await assert.rejects(
            () => acceptIntervention(INTERVENTION_ID, TECH_ID, 5000),
            (err) => {
                assert.equal(err.statusCode, 400);
                assert.match(err.message, /too far away/i);
                return true;
            }
        );
    });

    it("prevents two technicians from accepting the same intervention via atomic update (409)", async () => {
        mock.method(User, "findOne", () =>
            mockFindOneSelect({
                _id: TECH_ID,
                role: "technician",
                isAvailable: true,
                currentLocation: { type: "Point", coordinates: [-2.9067, 35.2117] }
            })
        );
        mock.method(Intervention, "findOne", async () => null);
        mock.method(Intervention, "findById", async () => ({
            _id: INTERVENTION_ID,
            status: "a_prendre_en_charge",
            technician: undefined,
            location: { type: "Point", coordinates: [-2.9068, 35.2118] }
        }));

        let capturedFilter = null;
        mock.method(Intervention, "findOneAndUpdate", (filter) => {
            capturedFilter = filter;
            return mockPopulateChain(null);
        });

        await assert.rejects(
            () => acceptIntervention(INTERVENTION_ID, TECH_ID, 5000),
            (err) => {
                assert.equal(err.statusCode, 409);
                assert.match(err.message, /already been accepted/i);
                return true;
            }
        );

        assert.deepEqual(capturedFilter, {
            _id: INTERVENTION_ID,
            status: "a_prendre_en_charge",
            technician: null
        });
    });

    it("builds nearby search aggregation starting with $geoNear, limited to 5, converting distance to km", async () => {
        mock.method(User, "findOne", () =>
            mockFindOneSelect({
                _id: TECH_ID,
                role: "technician",
                isAvailable: true,
                currentLocation: { type: "Point", coordinates: [-2.9067, 35.2117] }
            })
        );
        mock.method(Intervention, "findOne", async () => null);

        let capturedPipeline = null;
        mock.method(Intervention, "aggregate", async (pipeline) => {
            capturedPipeline = pipeline;
            return [];
        });

        await getNearbyAvailableInterventions(TECH_ID, 12);

        assert.ok(Array.isArray(capturedPipeline));
        assert.ok(capturedPipeline[0].$geoNear);
        assert.equal(capturedPipeline[0].$geoNear.maxDistance, 12000);
        assert.deepEqual(capturedPipeline[0].$geoNear.query, {
            status: "a_prendre_en_charge",
            technician: null
        });
        assert.equal(capturedPipeline[1].$limit, 5);
    });

    it("rejects out-of-range search radius outside [0.1, 50] km", async () => {
        await assert.rejects(
            () => getNearbyAvailableInterventions(TECH_ID, 0.05),
            (err) => err.statusCode === 400
        );
        await assert.rejects(
            () => getNearbyAvailableInterventions(TECH_ID, 55),
            (err) => err.statusCode === 400
        );
    });
});

describe("Sites, intervention creation snapshot, notes, and statistics rules", () => {
    const createMockRes = () => {
        const res = { statusCode: null, body: null };
        res.status = (code) => {
            res.statusCode = code;
            return res;
        };
        res.json = (payload) => {
            res.body = payload;
            return res;
        };
        return res;
    };

    it("rejects creating a site in an inactive secteur with 400", async () => {
        mock.method(Area, "findById", async () => ({
            _id: AREA_ID,
            code: "NDR-AREA-013",
            label: "Corniche",
            active: false
        }));

        await assert.rejects(
            () =>
                createSite(CLIENT_ID, {
                    name: "Site Test",
                    address: "Rue Test",
                    areaId: AREA_ID,
                    location: { type: "Point", coordinates: [-2.91, 35.17] }
                }),
            (err) => err.statusCode === 400
        );
    });

    it("freezes site location and secteur once an intervention exists (409), while keeping name/address editable", async () => {
        mock.method(Location, "findById", async () => ({
            _id: SITE_ID,
            client: CLIENT_ID,
            area: AREA_ID,
            location: { type: "Point", coordinates: [-2.91, 35.17] }
        }));
        mock.method(Intervention, "exists", async () => ({ _id: INTERVENTION_ID }));

        await assert.rejects(
            () =>
                updateSite(SITE_ID, CLIENT_ID, {
                    location: { type: "Point", coordinates: [-2.95, 35.18] },
                    hasLocationInput: true,
                    hasAreaInput: false
                }),
            (err) => err.statusCode === 409
        );

        mock.method(Location, "findByIdAndUpdate", () =>
            mockPopulateChain({
                _id: SITE_ID,
                name: "Nouveau Nom",
                address: "Nouvelle Adresse"
            })
        );

        const updated = await updateSite(SITE_ID, CLIENT_ID, {
            name: "Nouveau Nom",
            address: "Nouvelle Adresse",
            hasLocationInput: false,
            hasAreaInput: false
        });
        assert.equal(updated.name, "Nouveau Nom");
    });

    it("copies site location snapshot independently and creates initial history on intervention creation", async () => {
        const siteCoords = [-2.911, 35.21];
        mock.method(Location, "findById", () =>
            mockPopulateChain({
                _id: SITE_ID,
                client: CLIENT_ID,
                area: { _id: AREA_ID, code: "NDR-AREA-001", active: true },
                location: { type: "Point", coordinates: siteCoords }
            })
        );

        let createdPayload = null;
        mock.method(Intervention, "create", async (doc) => {
            createdPayload = doc;
            return {
                ...doc,
                populate: async () => doc
            };
        });

        await createIntervention(CLIENT_ID, {
            title: "Panne électrique",
            description: "Disjoncteur déclenché",
            siteId: SITE_ID
        });

        siteCoords[0] = -99; // Mutating original array must not affect snapshot
        assert.deepEqual(createdPayload.location.coordinates, [-2.911, 35.21]);
        assert.equal(createdPayload.status, "a_prendre_en_charge");
        assert.equal(createdPayload.history.length, 1);
        assert.equal(createdPayload.history[0].status, "a_prendre_en_charge");
        assert.equal(createdPayload.history[0].actor, CLIENT_ID);
    });

    it("enforces ownership on intervention details (403 for unrelated client or technician)", async () => {
        mock.method(Intervention, "findById", () =>
            mockPopulateChain({
                _id: INTERVENTION_ID,
                client: { _id: CLIENT_ID },
                technician: { _id: TECH_ID }
            })
        );

        const ownerView = await getInterventionById(INTERVENTION_ID, {
            id: CLIENT_ID,
            role: "client"
        });
        assert.equal(ownerView._id, INTERVENTION_ID);

        await assert.rejects(
            () =>
                getInterventionById(INTERVENTION_ID, {
                    id: OTHER_CLIENT_ID,
                    role: "client"
                }),
            (err) => err.statusCode === 403
        );

        await assert.rejects(
            () =>
                getInterventionById(INTERVENTION_ID, {
                    id: OTHER_TECH_ID,
                    role: "technician"
                }),
            (err) => err.statusCode === 403
        );
    });

    it("blocks non-owners (403) and closed interventions (409) when adding notes", async () => {
        mock.method(Intervention, "findById", async () => ({
            _id: INTERVENTION_ID,
            client: CLIENT_ID,
            technician: TECH_ID,
            status: "terminee"
        }));

        await assert.rejects(
            () =>
                addInterventionNote(
                    INTERVENTION_ID,
                    { id: OTHER_TECH_ID, role: "technician" },
                    "Unauthorized note"
                ),
            (err) => err.statusCode === 403
        );

        await assert.rejects(
            () =>
                addInterventionNote(
                    INTERVENTION_ID,
                    { id: CLIENT_ID, role: "client" },
                    "Note after close"
                ),
            (err) => err.statusCode === 409
        );
    });

    it("filters statistics strictly by connected client and sets 'non renseigné' fallback", async () => {
        let capturedPipeline = null;
        mock.method(Intervention, "aggregate", async (pipeline) => {
            capturedPipeline = pipeline;
            return [];
        });

        await getAreaStatistics({ clientId: CLIENT_ID });

        assert.ok(capturedPipeline[0].$match.client instanceof mongoose.Types.ObjectId);
        assert.equal(capturedPipeline[0].$match.client.toString(), CLIENT_ID);
        assert.equal(
            capturedPipeline[4].$project.averageResolutionTimeMinutes.$cond[2],
            "non renseigné"
        );
    });

    it("validates boolean isAvailable in updateAvailability controller", async () => {
        const res = createMockRes();
        await updateAvailability(
            { user: { id: TECH_ID, role: "technician" }, body: { isAvailable: "yes" } },
            res
        );
        assert.equal(res.statusCode, 400);
        assert.match(res.body.message, /boolean/i);
    });

    it("rejects inverted date range in getStatsByArea controller", async () => {
        const res = createMockRes();
        await getStatsByArea(
            { user: { id: CLIENT_ID, role: "client" }, query: { startDate: "2026-12-10", endDate: "2026-01-01" } },
            res
        );
        assert.equal(res.statusCode, 400);
        assert.match(res.body.message, /startDate must be before/i);
    });
});

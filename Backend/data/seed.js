import fs from "fs";
import dotenv from "dotenv";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import connectDB from "../src/config/db.js";
import User from "../src/models/User.js";
import Area from "../src/models/Area.js";
import Location from "../src/models/Location.js";
import Intervention from "../src/models/Intervention.js";

dotenv.config();

const DEFAULT_PASSWORD = "Password123!";

// Creates a user only if no account with the same email exists yet
async function createUserIfMissing(userData) {
    const existing = await User.findOne({ email: userData.email });
    if (existing) {
        return existing;
    }
    return User.create(userData);
}

// Creates a sector only if no sector with the same code exists yet
async function createAreaIfMissing(areaData) {
    const existing = await Area.findOne({ code: areaData.code });
    if (existing) {
        return existing;
    }
    return Area.create(areaData);
}

// Creates a site only if the same client does not already have a site with this name
async function createSiteIfMissing(siteData) {
    const existing = await Location.findOne({
        name: siteData.name,
        client: siteData.client
    });
    if (existing) {
        return existing;
    }
    return Location.create(siteData);
}

// Creates an intervention only if the same client does not already have one with this title
async function createInterventionIfMissing(interventionData) {
    const existing = await Intervention.findOne({
        title: interventionData.title,
        client: interventionData.client
    });
    if (existing) {
        return existing;
    }
    return Intervention.create(interventionData);
}

async function seedDatabase() {
    try {
        await connectDB();

        const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, 10);

        // 1. Seed Clients and Technicians (minimum 2 clients, 2 technicians)
        const client1 = await createUserIfMissing({
            name: "Client Atlas",
            email: "client1@geoassist.ma",
            password: passwordHash,
            role: "client"
        });

        const client2 = await createUserIfMissing({
            name: "Client Rif",
            email: "client2@geoassist.ma",
            password: passwordHash,
            role: "client"
        });

        const tech1 = await createUserIfMissing({
            name: "Technicien Karim",
            email: "tech1@geoassist.ma",
            password: passwordHash,
            role: "technician",
            isAvailable: true,
            currentLocation: { type: "Point", coordinates: [-2.9067, 35.2117] },
            locationUpdatedAt: new Date()
        });

        const tech2 = await createUserIfMissing({
            name: "Technicien Nadia",
            email: "tech2@geoassist.ma",
            password: passwordHash,
            role: "technician",
            isAvailable: false,
            currentLocation: { type: "Point", coordinates: [-2.9356, 35.1721] },
            locationUpdatedAt: new Date()
        });

        const tech3 = await createUserIfMissing({
            name: "Technicien Youssef",
            email: "tech3@geoassist.ma",
            password: passwordHash,
            role: "technician",
            isAvailable: true,
            currentLocation: { type: "Point", coordinates: [-2.9153, 35.1722] },
            locationUpdatedAt: new Date()
        });

        // 2. Seed Secteurs from Nador GeoJSON + Berkane sector (NDR-AREA-013 is inactive)
        const geoJsonPath = new URL("./Nador_GeoAssist_enriched.geojson", import.meta.url);
        const geoJSON = JSON.parse(fs.readFileSync(geoJsonPath, "utf-8"));

        const areasByCode = {};
        for (const feature of geoJSON.features) {
            const code = feature.properties.code;
            const savedArea = await createAreaIfMissing({
                code,
                label: feature.properties.name_fr,
                active: code !== "NDR-AREA-013",
                area: feature.geometry
            });
            areasByCode[code] = savedArea;
        }

        areasByCode["BER-AREA-001"] = await createAreaIfMissing({
            code: "BER-AREA-001",
            label: "Berkane Centre",
            active: true
        });

        // 3. Seed 7 Sites across both clients and different distances
        const site1 = await createSiteIfMissing({
            name: "Clinique Atalayoun",
            address: "Avenue Atalayoun, Nador",
            client: client1._id,
            area: areasByCode["NDR-AREA-001"]._id,
            location: { type: "Point", coordinates: [-2.9110, 35.2100] }
        });

        const site2 = await createSiteIfMissing({
            name: "Entrepôt Ouled Boutaib",
            address: "Quartier Ouled Boutaib, Nador",
            client: client1._id,
            area: areasByCode["NDR-AREA-002"]._id,
            location: { type: "Point", coordinates: [-2.9505, 35.1789] }
        });

        const site3 = await createSiteIfMissing({
            name: "Agence El Matar",
            address: "Quartier El Matar, Nador",
            client: client1._id,
            area: areasByCode["NDR-AREA-003"]._id,
            location: { type: "Point", coordinates: [-2.9144, 35.1481] }
        });

        const site4 = await createSiteIfMissing({
            name: "Résidence Corniche",
            address: "Boulevard de la Corniche, Nador",
            client: client1._id,
            area: areasByCode["NDR-AREA-013"]._id, // inactive sector
            location: { type: "Point", coordinates: [-2.9153, 35.1722] }
        });

        const site5 = await createSiteIfMissing({
            name: "Magasin Ouled Mimoun",
            address: "Rue Ouled Mimoun, Nador",
            client: client2._id,
            area: areasByCode["NDR-AREA-004"]._id,
            location: { type: "Point", coordinates: [-2.9356, 35.1721] }
        });

        const site6 = await createSiteIfMissing({
            name: "Usine Aarid",
            address: "Zone Aarid, Nador",
            client: client2._id,
            area: areasByCode["NDR-AREA-010"]._id,
            location: { type: "Point", coordinates: [-2.9365, 35.1544] }
        });

        const site7 = await createSiteIfMissing({
            name: "Dépôt Berkane",
            address: "Zone Industrielle, Berkane",
            client: client2._id,
            area: areasByCode["BER-AREA-001"]._id,
            location: { type: "Point", coordinates: [-2.3200, 34.9200] } // > 50 km away
        });

        // 4. Seed 11 Interventions with all statuses, notes, and history
        const now = Date.now();
        const minutesAgo = (minutes) => new Date(now - minutes * 60 * 1000);

        const interventionsData = [
            {
                title: "Panne climatisation bloc A",
                description: "Climatiseur principal arrêté dans le bloc A.",
                client: client1._id,
                site: site1._id,
                area: site1.area,
                technician: tech1._id,
                location: site1.location,
                status: "terminee",
                createdAt: minutesAgo(120),
                closedAt: minutesAgo(90),
                history: [
                    { status: "a_prendre_en_charge", actor: client1._id, changedAt: minutesAgo(120) },
                    { status: "affectee", actor: tech1._id, changedAt: minutesAgo(115) },
                    { status: "en_cours", actor: tech1._id, changedAt: minutesAgo(110) },
                    { status: "terminee", actor: tech1._id, changedAt: minutesAgo(90) }
                ],
                notes: [
                    { author: client1._id, content: "Accès disponible par l'entrée nord.", createdAt: minutesAgo(118) },
                    { author: tech1._id, content: "Compresseur réarmé et testé.", createdAt: minutesAgo(95) }
                ]
            },
            {
                title: "Fuite réseau eau chaude",
                description: "Fuite détectée au sous-sol près de la chaudière.",
                client: client1._id,
                site: site1._id,
                area: site1.area,
                technician: tech1._id,
                location: site1.location,
                status: "terminee",
                createdAt: minutesAgo(180),
                closedAt: minutesAgo(90),
                history: [
                    { status: "a_prendre_en_charge", actor: client1._id, changedAt: minutesAgo(180) },
                    { status: "affectee", actor: tech1._id, changedAt: minutesAgo(170) },
                    { status: "en_cours", actor: tech1._id, changedAt: minutesAgo(160) },
                    { status: "terminee", actor: tech1._id, changedAt: minutesAgo(90) }
                ],
                notes: []
            },
            {
                title: "Coupure onduleur principal",
                description: "Alarme batterie faible sur l'onduleur du serveur.",
                client: client1._id,
                site: site1._id,
                area: site1.area,
                location: site1.location,
                status: "a_prendre_en_charge",
                createdAt: minutesAgo(20),
                history: [
                    { status: "a_prendre_en_charge", actor: client1._id, changedAt: minutesAgo(20) }
                ],
                notes: []
            },
            {
                title: "Défaillance groupe électrogène",
                description: "Le groupe de secours ne démarre pas lors du test.",
                client: client1._id,
                site: site2._id,
                area: site2.area,
                location: site2.location,
                status: "a_prendre_en_charge",
                createdAt: minutesAgo(35),
                history: [
                    { status: "a_prendre_en_charge", actor: client1._id, changedAt: minutesAgo(35) }
                ],
                notes: []
            },
            {
                title: "Alarme incendie hall",
                description: "Déclenchement intempestif du capteur zone 2.",
                client: client1._id,
                site: site3._id,
                area: site3.area,
                location: site3.location,
                status: "a_prendre_en_charge",
                createdAt: minutesAgo(45),
                history: [
                    { status: "a_prendre_en_charge", actor: client1._id, changedAt: minutesAgo(45) }
                ],
                notes: []
            },
            {
                title: "Maintenance ascenseur Corniche",
                description: "Blocage porte palier 2.",
                client: client1._id,
                site: site4._id,
                area: site4.area,
                technician: tech2._id,
                location: site4.location,
                status: "terminee",
                createdAt: minutesAgo(240),
                closedAt: minutesAgo(195),
                history: [
                    { status: "a_prendre_en_charge", actor: client1._id, changedAt: minutesAgo(240) },
                    { status: "affectee", actor: tech2._id, changedAt: minutesAgo(230) },
                    { status: "en_cours", actor: tech2._id, changedAt: minutesAgo(220) },
                    { status: "terminee", actor: tech2._id, changedAt: minutesAgo(195) }
                ],
                notes: []
            },
            {
                title: "Serrure électronique bloquée",
                description: "Lecteur badge d'entrée hors service.",
                client: client1._id,
                site: site4._id,
                area: site4.area,
                technician: tech3._id,
                location: site4.location,
                status: "en_cours",
                createdAt: minutesAgo(50),
                history: [
                    { status: "a_prendre_en_charge", actor: client1._id, changedAt: minutesAgo(50) },
                    { status: "affectee", actor: tech3._id, changedAt: minutesAgo(40) },
                    { status: "en_cours", actor: tech3._id, changedAt: minutesAgo(30) }
                ],
                notes: [
                    { author: tech3._id, content: "Diagnostic de la carte contrôleur en cours.", createdAt: minutesAgo(25) }
                ]
            },
            {
                title: "Panne caisse centrale",
                description: "Terminal réseau déconnecté du switch.",
                client: client2._id,
                site: site5._id,
                area: site5.area,
                location: site5.location,
                status: "a_prendre_en_charge",
                createdAt: minutesAgo(30),
                history: [
                    { status: "a_prendre_en_charge", actor: client2._id, changedAt: minutesAgo(30) }
                ],
                notes: []
            },
            {
                title: "Dysfonctionnement portail",
                description: "Moteur du portail coulissant bloqué.",
                client: client2._id,
                site: site6._id,
                area: site6.area,
                location: site6.location,
                status: "a_prendre_en_charge",
                createdAt: minutesAgo(40),
                history: [
                    { status: "a_prendre_en_charge", actor: client2._id, changedAt: minutesAgo(40) }
                ],
                notes: []
            },
            {
                title: "Fuite toiture entrepôt Berkane",
                description: "Infiltration d'eau au-dessus de la zone de stockage.",
                client: client2._id,
                site: site7._id,
                area: site7.area,
                location: site7.location,
                status: "a_prendre_en_charge",
                createdAt: minutesAgo(25),
                history: [
                    { status: "a_prendre_en_charge", actor: client2._id, changedAt: minutesAgo(25) }
                ],
                notes: []
            },
            {
                title: "Panne compresseur ligne 2",
                description: "Arrêt thermique répété sur le compresseur.",
                client: client2._id,
                site: site6._id,
                area: site6.area,
                technician: tech2._id,
                location: site6.location,
                status: "affectee",
                createdAt: minutesAgo(60),
                history: [
                    { status: "a_prendre_en_charge", actor: client2._id, changedAt: minutesAgo(60) },
                    { status: "affectee", actor: tech2._id, changedAt: minutesAgo(55) }
                ],
                notes: []
            }
        ];

        for (const item of interventionsData) {
            await createInterventionIfMissing(item);
        }

        console.log("Database seeded safely (existing records were preserved).");
        console.log("Demo accounts (password: Password123!):");
        console.log("- Clients: client1@geoassist.ma, client2@geoassist.ma");
        console.log("- Technicians: tech1@geoassist.ma (available), tech2@geoassist.ma, tech3@geoassist.ma");
    } catch (error) {
        console.error("Error seeding database:", error);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}

seedDatabase();

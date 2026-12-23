/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { typeName } from "./helpers.js";

/** Folder Colors based on Adversary Type */
export const TYPE_COLORS = {
    "Bruiser": "#4a0404",      // Deep Blood Red
    "Horde": "#0f3d0f",        // Dark Forest Green
    "Leader": "#5c4905",       // Dark Bronze/Brown
    "Minion": "#2f3f4f",       // Dark Slate
    "Ranged": "#002366",       // Navy Blue
    "Skulk": "#1a0033",        // Deep Indigo/Black
    "Social": "#660033",       // Deep Maroon/Pink
    "Solo": "#000000",         // Black
    "Standard": "#3b1e08",     // Dark Chocolate
    "Support": "#004d40",      // Deep Teal
    "Unknown": "#333333"       // Dark Gray
};

/** Folder Colors based on Environment Type */
export const ENVIRONMENT_TYPE_COLORS = {
    "Event": "#4a0404",        // Deep Blood Red
    "Traversal": "#0f3d0f",    // Dark Forest Green
    "Exploration": "#5c4905",  // Dark Bronze/Brown
    "Social": "#002366",       // Navy Blue
    "Unknown": "#333333"       // Dark Gray
};

/**
 * Helper to ensure the folder hierarchy (Type -> Tier) exists inside the root folder.
 */
export async function ensureFolderHierarchy(rootFolder, type, tier, colorMap) {
    const typeKey = type ? typeName(type) : "Unknown";
    const color = colorMap[typeKey] || colorMap["Unknown"] || "#333333";

    let typeFolder = game.folders.find(f => f.name === typeKey && f.type === "Actor" && f.folder?.id === rootFolder.id);
    
    if (!typeFolder) {
        typeFolder = await Folder.create({
            name: typeKey,
            type: "Actor",
            folder: rootFolder.id,
            color: color,
            sorting: "a"
        });
    }

    const tierName = `Tier ${tier}`;
    let tierFolder = game.folders.find(f => f.name === tierName && f.type === "Actor" && f.folder?.id === typeFolder.id);
    
    if (!tierFolder) {
        tierFolder = await Folder.create({
            name: tierName,
            type: "Actor",
            folder: typeFolder.id,
            sorting: "a"
        });
    }

    return tierFolder;
}

/**
 * Helper to ensure the folder hierarchy for +Features mode exists.
 * Structure: 📦 Imported Items / ✨ {Adversary|Environment} Features / {ActorType} / {FeatureType}
 * @param {boolean} isEnvironment - Whether this is an environment or adversary
 * @param {string} actorType - The type of the actor (e.g., "bruiser", "leader", "event", "traversal")
 * @param {string} featureType - The type of the feature (e.g., "action", "reaction", "passive")
 * @param {Object} colorMap - The color map to use for folder colors
 * @returns {Folder} - The target folder for the feature
 */
export async function ensureFeatureFolderHierarchy(isEnvironment, actorType, featureType, colorMap) {
    // 1. Find or Create ROOT Item Folder
    const rootName = "📦 Imported Items";
    const rootColor = "#052e00";

    let rootFolder = game.folders.find(f => f.name === rootName && f.type === "Item");
    if (!rootFolder) {
        rootFolder = await Folder.create({ name: rootName, type: "Item", color: rootColor });
    }

    // 2. Find or Create Category Folder (Adversary Features or Environment Features)
    const categoryName = isEnvironment ? "✨ Environment Features" : "✨ Adversary Features";
    const categoryColor = isEnvironment ? "#0f3d0f" : "#4a3d00";

    let categoryFolder = game.folders.find(f => f.name === categoryName && f.type === "Item" && f.folder?.id === rootFolder.id);
    if (!categoryFolder) {
        categoryFolder = await Folder.create({
            name: categoryName,
            type: "Item",
            folder: rootFolder.id,
            color: categoryColor
        });
    }

    // 3. If no actorType provided, return category folder
    if (!actorType) return categoryFolder;

    // 4. Find or Create Actor Type Folder
    const typeKey = typeName(actorType);
    const typeColor = colorMap[typeKey] || colorMap["Unknown"] || "#333333";

    let typeFolder = game.folders.find(f => f.name === typeKey && f.type === "Item" && f.folder?.id === categoryFolder.id);
    if (!typeFolder) {
        typeFolder = await Folder.create({
            name: typeKey,
            type: "Item",
            folder: categoryFolder.id,
            color: typeColor
        });
    }

    // 5. If no featureType provided, return type folder
    if (!featureType) return typeFolder;

    // 6. Find or Create Feature Type Folder (Action, Reaction, Passive)
    const featureTypeKey = featureType.charAt(0).toUpperCase() + featureType.slice(1).toLowerCase();

    let featureTypeFolder = game.folders.find(f => f.name === featureTypeKey && f.type === "Item" && f.folder?.id === typeFolder.id);
    if (!featureTypeFolder) {
        featureTypeFolder = await Folder.create({
            name: featureTypeKey,
            type: "Item",
            folder: typeFolder.id
        });
    }

    return featureTypeFolder;
}

/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { MODULE_ID } from "./constants.js";
import { typeName } from "./helpers.js";
import { MODES } from "./modes.js";

/** Folder Colors based on Adversary Type */
const TYPE_COLORS = {
    "Bruiser": "#4a0404",      // Deep Blood Red
    "Colossus": "#5a2a00",     // Dark Rust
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
const ENVIRONMENT_TYPE_COLORS = {
    "Event": "#4a0404",        // Deep Blood Red
    "Traversal": "#0f3d0f",    // Dark Forest Green
    "Exploration": "#5c4905",  // Dark Bronze/Brown
    "Social": "#002366",       // Navy Blue
    "Unknown": "#333333"       // Dark Gray
};

const ITEM_ROOT = { name: "📦 Imported Items", color: "#052e00" };

/**
 * The last folder of a path, creating the ones that are missing.
 * @param {"Actor"|"Item"} type
 * @param {{name: string, color?: string}[]} path
 * @returns {Promise<Folder>}
 */
async function ensureFolder(type, path) {
    let parent = null;
    for (const { name, color } of path) {
        // The first folder is looked up by name alone, so it is still found after a GM moves it into another
        parent = game.folders.find(f => f.type === type && f.name === name && (!parent || f.folder?.id === parent.id))
            ?? await Folder.implementation.create({ type, name, color, folder: parent?.id });
    }
    return parent;
}

function modeFolder(mode) {
    const { folderSetting, color } = MODES[mode];
    return { name: game.settings.get(MODULE_ID, folderSetting), color };
}

function typeFolder(mode, type) {
    const colors = mode === "environment" ? ENVIRONMENT_TYPE_COLORS : TYPE_COLORS;
    const name = type ? typeName(type) : "Unknown";
    return { name, color: colors[name] ?? colors.Unknown };
}

/** 📦 Imported Items / the folder of the mode */
export function itemFolder(mode) {
    return ensureFolder("Item", [ITEM_ROOT, modeFolder(mode)]);
}

/**
 * The folder of the mode / type / tier. A Colossus is several actors, so it gets a folder of its own in place
 * of the tier: one more level would pass CONST.FOLDER_MAX_DEPTH when the root folder was moved into another.
 */
export function actorFolder(mode, { name, system: { type, tier } }) {
    const last = type === "colossus" ? name : `Tier ${tier}`;
    return ensureFolder("Actor", [modeFolder(mode), typeFolder(mode, type), { name: last }]);
}

/** 📦 Imported Items / ✨ Adversary or Environment Features / type / Action, Reaction or Passive */
export function featureFolder(mode, type, featureForm) {
    const category = mode === "environment"
        ? { name: "✨ Environment Features", color: "#0f3d0f" }
        : { name: "✨ Adversary Features", color: "#4a3d00" };
    if (!type) return ensureFolder("Item", [ITEM_ROOT, category]);
    return ensureFolder("Item", [ITEM_ROOT, category, typeFolder(mode, type), { name: featureForm.capitalize() }]);
}

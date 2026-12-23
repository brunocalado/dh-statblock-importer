/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { MODULE_ID } from "./constants.js";

/**
 * The system id of a type written in a statblock: its id, or its label in the world's language.
 * Homebrew ids are random and mixed case, so the text itself can never be used as the id.
 * @param {Object<string, {label: string}>} types
 * @param {string} text
 * @returns {string|null}
 */
export function resolveType(types, text) {
    const wanted = text.trim().toLowerCase();
    return Object.keys(types).find(id =>
        id.toLowerCase() === wanted || game.i18n.localize(types[id].label).toLowerCase() === wanted) ?? null;
}

/**
 * How a type reads in a statblock and in a folder name. Core types keep their English id, which is what
 * statblocks are written in and what the folders of existing worlds are named after.
 * @param {string} id
 * @returns {string}
 */
export function typeName(id) {
    return game.system.settings.homebrew.adversaryTypes[id]?.label ?? id.capitalize();
}

/**
 * Icon for a feature item based on its featureForm (passive/action/reaction).
 * @param {string} featureForm
 * @returns {string}
 */
export function getFeatureIcon(featureForm) {
    const icons = game.settings.get(MODULE_ID, "featureIcons");
    // Compendium items may carry a featureForm outside the three known values
    return icons[featureForm] ?? icons.passive;
}

/**
 * Helper to determine the default image based on mode and subtype (actorType or item subType).
 * An adversary takes the portrait the GM chose for its homebrew type, if any.
 */
export function defaultImage(mode, subtype = null, type = null) {
    if (mode === "loot") return "icons/containers/chest/chest-reinforced-steel-green.webp";
    if (mode === "consumable") return "icons/consumables/potions/potion-flask-corled-pink-red.webp";
    if (mode === "weapon") return "icons/weapons/swords/sword-guard-flanged-purple.webp";
    if (mode === "armor") return "icons/equipment/chest/breastplate-banded-leather-purple.webp";
    if (mode === "domainCard") {
        if (subtype === "grimoire") return "icons/sundries/books/book-embossed-spiral-purple-white.webp";
        if (subtype === "ability") return "icons/magic/control/silhouette-hold-change-blue.webp";
        if (subtype === "spell") return "icons/sundries/documents/document-symbol-triangle-pink.webp";
        return "icons/sundries/scrolls/scroll-runed-blue.webp";
    }

    if (subtype === "environment") return "icons/environment/wilderness/cave-entrance.webp";

    const typeImg = game.system.settings.homebrew.adversaryTypes[type]?.defaultImage.img;
    // The system fills this field with its own default icon, so that value means "not chosen"
    if (typeImg && typeImg !== CONFIG.Actor.dataModels.adversary.DEFAULT_ICON) return typeImg;
    return `modules/${MODULE_ID}/assets/images/skull.webp`;
}

/**
 * Log debug messages if debug mode is enabled
 */
export function debugLog(message, data = null) {
    const debugMode = game.settings.get(MODULE_ID, "debugMode");
    if (debugMode) {
        console.log(`DH Importer [DEBUG] | ${message}`);
        if (data !== null) {
            console.log(data);
        }
    }
}

/**
 * Log error messages (always logs, but with more detail in debug mode)
 */
export function errorLog(message, error = null, context = null) {
    const debugMode = game.settings.get(MODULE_ID, "debugMode");
    console.error(`DH Importer [ERROR] | ${message}`);
    if (error) {
        console.error(error);
    }
    if (debugMode && context) {
        console.log("DH Importer [DEBUG] | Error Context:");
        console.log(context);
    }
}

/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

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

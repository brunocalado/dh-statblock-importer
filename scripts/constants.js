/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

/** @type {string} Unique module identifier — single source of truth for all module API calls. */
export const MODULE_ID = "dh-statblock-importer";

/** Default feature icons, keyed by the Daggerheart `featureForm` value. */
export const FEATURE_ICON_DEFAULTS = {
    passive: "icons/magic/symbols/runes-star-blue.webp",
    action: "icons/skills/melee/hand-grip-sword-strike-orange.webp",
    reaction: "icons/skills/melee/swords-parry-block-yellow.webp"
};

/** The system's range id for each range as a statblock writes it, in lower case. */
export const RANGES = {
    "melee": "melee",
    "very close": "veryClose",
    "close": "close",
    "far": "far",
    "very far": "veryFar"
};

/** The Instructions journal in this module's compendium. */
export const INSTRUCTIONS_UUID = `Compendium.${MODULE_ID}.journal.JournalEntry.skE6HClujYrdKfKp`;

/** Page of the Instructions journal for each import mode, and for the two toggles that have a help button. */
export const INSTRUCTION_PAGES = {
    adversary: "nlrsgNbZXTGn1nts",
    environment: "fAxQ9BhNIrtqrrsp",
    feature: "BcLq3PdLENjijqLI",
    domainCard: "VXRK8rb5UBdOOLa2",
    loot: "vlcNkeXV3hQTZclx",
    consumable: "nuyINYV4GIjtC1lF",
    weapon: "6v8fr6yfNI4a9OUL",
    armor: "lvHdUjqE5GMmApWZ",
    plusFeatures: "wvgvxX1ksmUL2Ahj",
    codeGenerator: "LiVwLebJ7Ih66gBw"
};

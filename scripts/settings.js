/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { MODULE_ID, FEATURE_ICON_DEFAULTS } from "./constants.js";

/** Every setting of the module. Only `debugMode` is on Foundry's own page; the config window edits the rest. */
const SETTINGS = {
    // Compendiums the features and the potential adversaries of a statblock are looked up in
    selectedCompendiums: { scope: "client", type: Array, default: [`${MODULE_ID}.all-features`] },
    selectedActorCompendiums: { scope: "client", type: Array, default: ["daggerheart.adversaries"] },
    configInitialized: { scope: "client", type: Boolean, default: false },

    adversaryFolderName: { scope: "world", type: String, default: "💀 Imported Adversaries" },
    environmentFolderName: { scope: "world", type: String, default: "🏰 Imported Environments" },
    lootFolderName: { scope: "world", type: String, default: "👑 Imported Loot" },
    consumableFolderName: { scope: "world", type: String, default: "🧪 Imported Consumables" },
    weaponFolderName: { scope: "world", type: String, default: "⚔️ Imported Weapons" },
    armorFolderName: { scope: "world", type: String, default: "🛡️ Imported Armors" },
    featureFolderName: { scope: "world", type: String, default: "✨ Imported Features" },
    domainCardFolderName: { scope: "world", type: String, default: "📜 Imported Domain Cards" },

    // How pasted text is split in blocks: "blankLine" or "separator" (a line with ===)
    separatorMode: { scope: "world", type: String, default: "blankLine" },
    debugMode: {
        name: "Debug Mode",
        hint: "When enabled, logs import details to the browser console (F12).",
        scope: "client",
        config: true,
        type: Boolean,
        default: false
    },

    // The two toggles of the importer window
    plusFeaturesEnabled: { scope: "client", type: Boolean, default: false },
    codeGeneratorEnabled: { scope: "client", type: Boolean, default: false },

    // Icon per featureForm, used when the source is "type"; "portrait" uses the actor's image instead
    featureIcons: { scope: "world", type: Object, default: FEATURE_ICON_DEFAULTS },
    featureIconSource: { scope: "world", type: String, default: "type" },
    featureIconOverrideCompendium: { scope: "world", type: Boolean, default: true },

    // GM prompts as secret blocks: "auto" (marker + trailing questions in environments), "marker" or "off"
    secretPrompts: { scope: "world", type: String, default: "auto" }
};

export function registerSettings() {
    for (const [key, data] of Object.entries(SETTINGS)) {
        game.settings.register(MODULE_ID, key, { config: false, ...data });
    }
}

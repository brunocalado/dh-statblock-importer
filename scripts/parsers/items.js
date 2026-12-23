/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { MODULE_ID } from "../constants.js";
import { defaultImage, getFeatureIcon } from "../helpers.js";
import { TEMPLATES } from "../templates.js";
import { detectActionsInDescription, extractSecretPrompt, secretBlock, wrapDiceRolls } from "./descriptions.js";

/**
 * Parses feature format:
 * Line 1: Title - ActionType (optional)
 * Line 2+: Description
 *
 * ActionType can be: Action, Reaction, Passive
 * If not specified, defaults to Passive
 */
export function parseFeature(text) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length === 0) throw new Error("Empty feature block");

    const firstLine = lines[0];
    let name = firstLine;
    let featureForm = "passive"; // default

    // Check for ActionType: "Name - Action", "Name - Reaction", "Name - Passive"
    const actionMatch = firstLine.match(/^(.+?)\s*[-–—]\s*(Action|Reaction|Passive)$/i);
    if (actionMatch) {
        name = actionMatch[1].trim();
        featureForm = actionMatch[2].toLowerCase();
    }

    const { html: publicDesc, secret } = extractSecretPrompt(
        lines.length > 1 ? lines.slice(1).join(" ") : "", false);

    // Wrap dice rolls in [[/r ]] format
    let description = wrapDiceRolls(publicDesc);

    const img = getFeatureIcon(featureForm);

    // Detect actions in description
    const detectedActions = detectActionsInDescription(description, name);

    const result = {
        name,
        type: "feature",
        img,
        system: {
            featureForm: featureForm,
            description: description + secretBlock(secret)
        }
    };

    // Add detected actions if any were found
    if (Object.keys(detectedActions).length > 0) {
        result.system.actions = detectedActions;
    }

    return result;
}

/**
 * Parses simple item format (Loot/Consumable):
 * Line 1: Title
 * Line 2+: Description
 */
export function parseSimpleItem(text, type) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length === 0) throw new Error("Empty item block");

    const name = lines[0];
    let description = lines.length > 1 ? lines.slice(1).join(" ") : "";

    // Wrap dice rolls in [[/r ]] format
    description = wrapDiceRolls(description);

    const img = defaultImage(type);

    // Detect actions in description
    const detectedActions = detectActionsInDescription(description, name);

    // For consumables, use the template base and always add a "Spend Use" action
    if (type === "consumable") {
        const result = foundry.utils.deepClone(TEMPLATES.consumable);
        result.name = name;
        result.img = img;
        result.system.description = description;

        // Add detected actions
        if (Object.keys(detectedActions).length > 0) {
            result.system.actions = detectedActions;
        }

        // Always add a "Spend Use" action for consumables
        const spendUseId = foundry.utils.randomID(16);
        const spendUseAction = foundry.utils.deepClone(TEMPLATES.consumableActionSpendUse);
        spendUseAction._id = spendUseId;
        result.system.actions[spendUseId] = spendUseAction;

        return result;
    }

    const result = {
        name,
        type,
        img,
        system: {
            description: description
        }
    };

    // Add detected actions if any were found
    if (Object.keys(detectedActions).length > 0) {
        result.system.actions = detectedActions;
    }

    return result;
}

/**
 * Parses Domain Card format:
 * Line 1: TITLE
 * Line 2: Level X DOMAIN TYPE
 * Line 3: Recall Cost: Y
 * Line 4+: DESCRIPTION
 */
export function parseDomainCard(text) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length < 3) throw new Error("Invalid Domain Card format. Needs Title, Level/Domain/Type, and Cost.");

    const name = lines[0];
    const secondLine = lines[1];
    const thirdLine = lines[2];

    // Parse Line 2: Level X DOMAIN TYPE
    // Example: Level 1 Codex Spell
    // Using greedy match for domain to allow spaces if needed, but assuming type is last word
    const typeMatch = secondLine.match(/^Level\s+(\d+)\s+(.+?)\s+(Spell|Ability|Grimoire)$/i);
    if (!typeMatch) {
        throw new Error("Invalid Line 2 format. Expected: 'Level X DOMAIN TYPE'");
    }

    const level = parseInt(typeMatch[1], 10);
    const domainRaw = typeMatch[2].trim();
    const cardType = typeMatch[3].toLowerCase(); // spell, ability, grimoire

    // Resolve domain against native + homebrew choices to satisfy DHItem enum validation
    const domainMap = buildDomainMap();
    const domain = domainMap[domainRaw.toLowerCase()];

    if (!domain) {
        throw new Error(
            `Domain "${domainRaw}" is not a valid choice. ` +
            `Check available domains in the system or homebrew settings.`
        );
    }

    // Parse Line 3: Recall Cost: Y
    const costMatch = thirdLine.match(/^Recall\s*Cost:\s*(\d+)$/i);
    if (!costMatch) {
        throw new Error("Invalid Line 3 format. Expected: 'Recall Cost: Y'");
    }
    const recallCost = parseInt(costMatch[1], 10);

    // Description is rest
    let description = lines.length > 3 ? lines.slice(3).join(" ") : "";

    // Wrap dice rolls in [[/r ]] format
    description = wrapDiceRolls(description);

    const img = defaultImage("domainCard", cardType);

    // Detect actions in description
    const detectedActions = detectActionsInDescription(description, name);

    const result = {
        name,
        type: "domainCard",
        img,
        system: {
            description: description,
            domain: domain,
            recallCost: recallCost,
            level: level,
            type: cardType
        }
    };

    // Add detected actions if any were found
    if (Object.keys(detectedActions).length > 0) {
        result.system.actions = detectedActions;
    }

    return result;
}

/**
 * Parses Weapon format:
 * Line 1: Tier(opt) Name Trait Range Damage Burden Feature(opt)
 * Line 2+: Description
 */
export function parseWeapon(text) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length === 0) throw new Error("Empty weapon block");

    let firstLine = lines[0];
    const descriptionLines = lines.length > 1 ? lines.slice(1) : [];

    // 1. Extract Tier (optional)
    let tier = 1;
    const tierMatch = firstLine.match(/^Tier\s+(\d+)\s+/i);
    if (tierMatch) {
        tier = parseInt(tierMatch[1], 10);
        firstLine = firstLine.substring(tierMatch[0].length); // Remove Tier X from start
    }

    // 2. Main Regex for: Trait | Range | Damage | Burden
    // We look for this sequence. Everything before is Name. Everything after is Feature.
    const traitRegex = "(Agility|Finesse|Strength|Knowledge|Presence|Instinct)";
    const rangeRegex = "(Melee|Very Close|Close|Far|Very Far)";
    const burdenRegex = "(One-Handed|Two-Handed)";
    const damageRegex = "(\\d*d\\d+(?:[+-]\\d+)?\\s+\\S+)"; // e.g. "d8 phy" or "1d8+3 mag/phy"

    // Composite regex: Trait -space- Range -space- Damage -space- Burden
    const coreRegex = new RegExp(`${traitRegex}\\s+${rangeRegex}\\s+${damageRegex}\\s+${burdenRegex}`, "i");
    
    const match = firstLine.match(coreRegex);

    if (!match) {
        throw new Error("Invalid weapon format. Could not find sequence: Trait Range Damage Burden");
    }

    // Extract parts
    const traitRaw = match[1];
    const rangeRaw = match[2];
    const damageRaw = match[3];
    const burdenRaw = match[4];

    // Name is everything before the match
    const name = firstLine.substring(0, match.index).trim();
    
    // Feature is everything after the match
    const featureText = firstLine.substring(match.index + match[0].length).trim();

    // Combine Description + Feature (description first, feature last)
    let fullDescription = "";
    if (descriptionLines.length > 0) fullDescription += `<p>${descriptionLines.join(" ")}</p>`;
    if (featureText) fullDescription += `<p><strong>${featureText}</strong></p>`;

    // Wrap dice rolls in [[/r ]] format
    fullDescription = wrapDiceRolls(fullDescription);

    // --- MAPPINGS ---
    
    // Trait -> Lowercase
    const trait = traitRaw.toLowerCase();

    // Range -> CamelCase
    const rangeMap = {
        "melee": "melee",
        "very close": "veryClose",
        "close": "close",
        "far": "far",
        "very far": "veryFar"
    };
    const range = rangeMap[rangeRaw.toLowerCase()] || "melee";

    // Burden -> CamelCase
    const burden = burdenRaw.toLowerCase() === "one-handed" ? "oneHanded" : "twoHanded";

    // Damage Parsing
    const damageParts = [];
    const dmgParse = damageRaw.match(/^(\d*)d(\d+)([+-]\d+)?\s+(.+)$/);
    
    if (dmgParse) {
        const flatMultStr = dmgParse[1]; // Empty means 1
        const dieSize = `d${dmgParse[2]}`;
        const bonusStr = dmgParse[3]; // +X or -X
        const typeStr = dmgParse[4].toLowerCase(); // phy or phy/mag

        const flatMultiplier = flatMultStr ? parseInt(flatMultStr, 10) : 1;
        const bonus = bonusStr ? parseInt(bonusStr.replace(/\s/g, ""), 10) : null;

        // Parse Types
        const rawTypes = typeStr.split("/");
        const types = [];
        rawTypes.forEach(t => {
            if (t.includes("phy")) types.push("physical");
            if (t.includes("mag")) types.push("magical");
        });

        // Construct JSON Object
        const damagePart = {
            "type": types,
            "value": {
                "multiplier": "prof", // Default per JSON example, though weapons usually just use flat stats? Sticking to prompt.
                "dice": dieSize,
                "flatMultiplier": flatMultiplier,
                "bonus": bonus,
                "custom": { "enabled": false, "formula": "" }
            },
            "applyTo": "hitPoints",
            "resultBased": false,
            "valueAlt": { // Default boilerplate
                "multiplier": "prof",
                "flatMultiplier": 1,
                "dice": "d6",
                "bonus": null,
                "custom": { "enabled": false, "formula": "" }
            },
            "base": false
        };
        damageParts.push(damagePart);
    }

    // Detect actions in description
    const detectedActions = detectActionsInDescription(fullDescription, name);

    // For weapons, remove "Attack" and "Damage" actions (they are redundant with the weapon's base attack)
    for (const [id, action] of Object.entries(detectedActions)) {
        if (action.name === "Attack" || action.name?.startsWith("Damage")) {
            delete detectedActions[id];
        }
    }

    // --- RESULT ---
    // Start from the base data, which holds every field the parser does not set
    const result = foundry.utils.deepClone(TEMPLATES.weapon);

    // Parsed fields
    result.name = name;
    result.img = defaultImage("weapon");
    result.system.tier = tier;
    result.system.burden = burden;
    result.system.description = fullDescription;

    // Attack overrides
    result.system.attack._id = foundry.utils.randomID();
    result.system.attack.range = range;
    result.system.attack.roll.trait = trait;

    // Damage overrides, when the damage was understood
    if (damageParts.length > 0) {
        const parsed = damageParts[0];
        const dmgPart = result.system.attack.damage.main;
        dmgPart.type = parsed.type;
        dmgPart.value.dice = parsed.value.dice;
        dmgPart.value.flatMultiplier = parsed.value.flatMultiplier;
        dmgPart.value.bonus = parsed.value.bonus;
    }

    // Add detected actions if any were found
    if (Object.keys(detectedActions).length > 0) {
        result.system.actions = detectedActions;
    }

    // Store featureText for +Code generator (will be removed before Item.create)
    result._featureText = featureText;

    return result;
}

/**
 * Parses Armor items
 * Format: [Tier X] Name X / Y Z [FeatureName: FeatureDescription]
 * Examples:
 * Improved Gambeson Armor 7 / 16 4 Flexible: +1 to Evasion
 * Tier 2 Improved Chainmail Armor 11 / 24 5 Heavy: −1 to Evasion
 */
export function parseArmor(text) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length === 0) throw new Error("Empty armor block");

    let firstLine = lines[0];
    const descriptionLines = lines.length > 1 ? lines.slice(1) : [];

    // 1. Extract Tier (optional)
    let tier = 1;
    const tierMatch = firstLine.match(/^Tier\s+(\d+)\s+/i);
    if (tierMatch) {
        tier = parseInt(tierMatch[1], 10);
        firstLine = firstLine.substring(tierMatch[0].length);
    }

    // 2. Main Regex for: Thresholds (X / Y) and Base Score (Z)
    // Pattern: Name ... X / Y Z [Feature]
    const thresholdRegex = /(\d+)\s*\/\s*(\d+)\s+(\d+)(?:\s+(.*))?$/;
    const match = firstLine.match(thresholdRegex);

    if (!match) {
        throw new Error("Invalid armor format. Could not find: Thresholds (X/Y) and Base Score");
    }

    const major = parseInt(match[1], 10);
    const severe = parseInt(match[2], 10);
    const baseScore = parseInt(match[3], 10);
    const featureText = match[4]?.trim() || "";

    // Name is everything before the thresholds
    const name = firstLine.substring(0, match.index).trim();

    // Build description: Feature (if exists and not "—") + description lines
    let fullDescription = "";

    // Parse feature if it's not empty or just a dash
    if (featureText && featureText !== "—" && featureText !== "-") {
        fullDescription += `<p><strong>${featureText}</strong></p>`;
    }

    if (descriptionLines.length > 0) {
        fullDescription += `<p>${descriptionLines.join(" ")}</p>`;
    }

    // Wrap dice rolls in [[/r ]] format
    fullDescription = wrapDiceRolls(fullDescription);

    // Detect actions in description
    const detectedActions = detectActionsInDescription(fullDescription, name);

    // --- RESULT ---
    const result = {
        name,
        type: "armor",
        img: defaultImage("armor"),
        system: {
            tier: tier,
            armor: {
                current: 0,
                max: baseScore
            },
            baseThresholds: {
                major: major,
                severe: severe
            },
            description: fullDescription
        }
    };

    // Add detected actions if any were found
    if (Object.keys(detectedActions).length > 0) {
        result.system.actions = detectedActions;
    }

    // Store featureText for +Code generator (will be removed before Item.create)
    result._featureText = featureText;

    return result;
}

/**
 * Extracts feature label and description from text if it matches "FeatureName: Description" pattern
 * @param {string} featureText - The text to analyze
 * @returns {Object|null} - {label: string, description: string} or null if no match
 */
export function extractFeatureFromText(featureText) {
    if (!featureText || !featureText.trim()) return null;

    // Regex to detect "Name: Description" pattern
    const featurePattern = /^([^:]+):\s*(.+)$/;
    const match = featureText.match(featurePattern);

    if (!match) return null;

    const label = match[1].trim();
    const description = match[2].trim();

    // Basic validation: label should have at least 2 characters
    if (label.length < 2) return null;

    return { label, description };
}

/**
 * Builds a case-insensitive lookup map of valid domain identifiers from
 * native system choices and homebrew world settings.
 * @returns {Object<string, string>} Map of lowercased domain keys/labels to their canonical enum values
 */
function buildDomainMap() {
    const domainMap = {};

    // The domain field's choices getter already merges native + homebrew domains
    try {
        const domainField = CONFIG.Item?.dataModels?.domainCard?.schema?.fields?.domain;
        const choices = typeof domainField?.choices === "function"
            ? domainField.choices()
            : domainField?.choices ?? {};
        for (const key of Object.keys(choices)) {
            domainMap[key.toLowerCase()] = key;
        }
    } catch (e) {
        console.warn(`${MODULE_ID} | Failed to read domain choices — domain validation may fail.`, e);
    }

    return domainMap;
}

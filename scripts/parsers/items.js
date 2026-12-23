/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { MODULE_ID, RANGES } from "../constants.js";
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

// Trait, range, damage ("d8 phy", "1d8+3 mag/phy") and burden, in this order. The name is before, the feature after.
const WEAPON_STATS = new RegExp([
    "(Agility|Finesse|Strength|Knowledge|Presence|Instinct)",
    "(Melee|Very Close|Close|Far|Very Far)",
    "(\\d*d\\d+(?:[+-]\\d+)?\\s+\\S+)",
    "(One-Handed|Two-Handed)"
].join("\\s+"), "i");

/**
 * Parses Weapon format:
 * Line 1: Tier(opt) Name Trait Range Damage Burden Feature(opt)
 * Line 2+: Description
 */
export function parseWeapon(text) {
    const { tier, firstLine, descriptionLines } = readTierLine(text);
    const match = firstLine.match(WEAPON_STATS);
    if (!match) throw new Error("Invalid weapon format. Could not find sequence: Trait Range Damage Burden");

    const [stats, trait, range, damage, burden] = match;
    const name = firstLine.substring(0, match.index).trim();
    const featureText = firstLine.substring(match.index + stats.length).trim();

    // The feature goes after the description
    let description = "";
    if (descriptionLines.length > 0) description += `<p>${descriptionLines.join(" ")}</p>`;
    if (featureText) description += `<p><strong>${featureText}</strong></p>`;
    description = wrapDiceRolls(description);

    // Start from the base data, which holds every field the parser does not set
    const { type, system } = foundry.utils.deepClone(TEMPLATES.weapon);
    system.tier = tier;
    system.burden = burden.toLowerCase() === "one-handed" ? "oneHanded" : "twoHanded";
    system.description = description;
    system.attack.range = RANGES[range.toLowerCase()];
    system.attack.roll.trait = trait.toLowerCase();
    readWeaponDamage(damage, system.attack.damage.main);

    // "Attack" and "Damage" would repeat the weapon's own attack
    const actions = Object.entries(detectActionsInDescription(description, name))
        .filter(([, action]) => action.name !== "Attack" && !action.name.startsWith("Damage"));
    system.actions = Object.fromEntries(actions);
    system.attack._id = foundry.utils.randomID();

    return { name, type, img: defaultImage("weapon"), system, featureText };
}

/** Writes damage such as "2d8+3 phy/mag" into the weapon's main damage. */
function readWeaponDamage(text, main) {
    const match = text.match(/^(\d*)d(\d+)([+-]\d+)?\s+(.+)$/);
    if (!match) return;
    main.type = match[4].toLowerCase().split("/")
        .flatMap(t => t.includes("phy") ? "physical" : t.includes("mag") ? "magical" : []);
    Object.assign(main.value, {
        dice: `d${match[2]}`,
        flatMultiplier: match[1] ? parseInt(match[1], 10) : 1,
        bonus: match[3] ? parseInt(match[3], 10) : null
    });
}

/** Weapons and armor may start with "Tier X", which is 1 when missing. The lines after the first describe the item. */
function readTierLine(text) {
    const [line, ...descriptionLines] = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
    const tierMatch = line.match(/^Tier\s+(\d+)\s+/i);
    return {
        tier: tierMatch ? parseInt(tierMatch[1], 10) : 1,
        firstLine: tierMatch ? line.substring(tierMatch[0].length) : line,
        descriptionLines
    };
}

/**
 * Parses Armor items
 * Format: [Tier X] Name X / Y Z [FeatureName: FeatureDescription]
 * Examples:
 * Improved Gambeson Armor 7 / 16 4 Flexible: +1 to Evasion
 * Tier 2 Improved Chainmail Armor 11 / 24 5 Heavy: −1 to Evasion
 */
export function parseArmor(text) {
    const { tier, firstLine, descriptionLines } = readTierLine(text);

    // Thresholds (X / Y) and Base Score (Z). Pattern: Name ... X / Y Z [Feature]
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
        },
        featureText
    };

    // Add detected actions if any were found
    if (Object.keys(detectedActions).length > 0) {
        result.system.actions = detectedActions;
    }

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

/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { RANGES } from "../constants.js";
import { defaultImage, getFeatureIcon, resolveType } from "../helpers.js";
import { action, detectActionsInDescription, extractSecretPrompt, secretBlock, wrapDiceRolls } from "./descriptions.js";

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
    const description = wrapDiceRolls(publicDesc);

    return {
        name,
        type: "feature",
        img: getFeatureIcon(featureForm),
        system: {
            featureForm,
            description: description + secretBlock(secret),
            actions: detectActionsInDescription(description, name)
        }
    };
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
    const description = wrapDiceRolls(lines.slice(1).join(" "));
    const actions = detectActionsInDescription(description, name);
    if (type === "consumable") Object.assign(actions, action("effect", "Spend Use", { cost: [{ key: "quantity", value: 1 }] }));

    return { name, type, img: defaultImage(type), system: { description, actions } };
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

    const domain = resolveType(CONFIG.DH.DOMAIN.allDomains(), domainRaw);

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

    const description = wrapDiceRolls(lines.slice(3).join(" "));
    return {
        name,
        type: "domainCard",
        img: defaultImage("domainCard", cardType),
        system: {
            description,
            domain,
            recallCost,
            level,
            type: cardType,
            actions: detectActionsInDescription(description, name)
        }
    };
}

// Trait, range, damage ("d8 phy", "1d8+3 mag/phy") and burden, in this order. The name is before, the feature after.
const WEAPON_STATS = new RegExp([
    "(Agility|Finesse|Strength|Knowledge|Presence|Instinct)",
    "(Melee|Very Close|Close|Far|Very Far)",
    "(\\d*)d(\\d+)([+-]\\d+)?\\s+(\\S+)",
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

    const [stats, trait, range, diceCount, dieSize, bonus, damageTypes, burden] = match;
    const name = firstLine.substring(0, match.index).trim();
    const featureText = firstLine.substring(match.index + stats.length).trim();

    // The feature goes after the description
    let description = "";
    if (descriptionLines.length > 0) description += `<p>${descriptionLines.join(" ")}</p>`;
    if (featureText) description += `<p><strong>${featureText}</strong></p>`;
    description = wrapDiceRolls(description);

    // "Attack" and "Damage" would repeat the weapon's own attack
    const actions = Object.entries(detectActionsInDescription(description, name))
        .filter(([, { name }]) => name !== "Attack" && !name.startsWith("Damage"));

    return {
        name,
        type: "weapon",
        img: defaultImage("weapon"),
        system: {
            tier,
            description,
            burden: burden.toLowerCase() === "one-handed" ? "oneHanded" : "twoHanded",
            actions: Object.fromEntries(actions),
            // The attack a new weapon has in the system, with what was read from the text. The schema only uses
            // its own default when there is no attack at all, so the parts it would set are written here.
            attack: {
                _id: foundry.utils.randomID(),
                type: "attack",
                name: "Attack",
                img: "icons/skills/melee/blood-slash-foam-red.webp",
                baseAction: true,
                chatDisplay: false,
                systemPath: "attack",
                range: RANGES[range.toLowerCase()],
                target: { type: "any", amount: 1 },
                roll: { type: "attack", trait: trait.toLowerCase() },
                damage: {
                    main: {
                        type: damageTypes.toLowerCase().split("/")
                            .flatMap(t => t.includes("phy") ? "physical" : t.includes("mag") ? "magical" : []),
                        value: {
                            multiplier: "prof",
                            flatMultiplier: parseInt(diceCount || 1, 10),
                            dice: `d${dieSize}`,
                            bonus: bonus ? parseInt(bonus, 10) : null
                        }
                    }
                }
            }
        },
        featureText
    };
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

    let description = "";
    if (featureText && featureText !== "—" && featureText !== "-") description += `<p><strong>${featureText}</strong></p>`;
    if (descriptionLines.length > 0) description += `<p>${descriptionLines.join(" ")}</p>`;
    description = wrapDiceRolls(description);

    return {
        name,
        type: "armor",
        img: defaultImage("armor"),
        system: {
            tier,
            armor: { max: baseScore },
            baseThresholds: { major, severe },
            description,
            actions: detectActionsInDescription(description, name)
        },
        featureText
    };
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

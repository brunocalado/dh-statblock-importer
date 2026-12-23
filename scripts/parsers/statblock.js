/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { MODULE_ID, RANGES } from "../constants.js";
import { errorLog, getFeatureIcon, resolveType, typeName } from "../helpers.js";
import { detectActionsInDescription, extractSecretPrompt, secretBlock, wrapDiceRolls } from "./descriptions.js";

/**
 * @typedef {object} ParsedFeature
 * @property {object} data - Item data
 * @property {boolean} fromCompendium
 */

/**
 * Reads the statblock of an adversary or an environment.
 * @param {string} text
 * @param {"adversary"|"environment"} actorType
 * @returns {Promise<{name: string, system: object, items: ParsedFeature[], potentialAdversaries: object[]}>}
 *   `potentialAdversaries` lists every adversary an environment names and whether a compendium has it
 */
export async function parseStatblock(text, actorType) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length === 0) throw new Error("Text content is empty.");

    const name = lines[0];
    const { header, features } = splitSections(lines);
    const fields = readHeader(header, actorType);
    const { system, potentialAdversaries = [] } = actorType === "environment"
        ? await readEnvironment(fields)
        : { system: adversarySystem(fields) };
    const { items, pools } = await readFeatures(features, name, actorType);

    if (actorType === "adversary") system.tags = { ...tagsFromFeatures(items), ...pools, ...fields.tags };
    if (system.type === "horde") addHordeFeature(system, items);

    return { name, system, items, potentialAdversaries };
}

/* -------------------------------------------- */
/* Header                                      */
/* -------------------------------------------- */

function splitSections(lines) {
    const index = lines.findIndex(l => /^FEATURES:?$/i.test(l));
    if (index === -1) return { header: lines, features: [] };
    return { header: lines.slice(0, index), features: lines.slice(index + 1) };
}

/**
 * Sorts the lines above the features: what the tier line says, the text of each field that can run over
 * several lines, the tags, and the stat lines cut at each "|".
 */
function readHeader(lines, actorType) {
    const text = { description: [], motives: [], impulses: [], potential: [] };
    const tags = {};
    const stats = [];
    let tierLine = {};
    // The field the next lines of free text belong to; none before the tier line, where the name is
    let field = null;

    for (const line of lines) {
        const tierMatch = line.match(/^Tier\s+(\d+)\s+(.+)$/i);
        if (tierMatch) {
            tierLine = { tier: parseInt(tierMatch[1], 10), ...readType(tierMatch[2].trim(), actorType) };
            field = "description";
            continue;
        }

        const motivesMatch = line.match(/^Motives\s*(?:&|and)\s*Tactics:\s*(.*)$/i);
        if (motivesMatch) {
            field = "motives";
            text.motives.push(motivesMatch[1].trim());
            continue;
        }

        if (line.startsWith("Impulses:")) {
            field = "impulses";
            text.impulses.push(line.replace("Impulses:", "").trim());
            continue;
        }

        if (line.startsWith("Potential Adversaries:")) {
            field = "potential";
            text.potential.push(line.replace("Potential Adversaries:", "").trim());
            continue;
        }

        // Not in the book: tags are only on the actor's sheet, so the exporter writes them on a line of their own
        const tagsMatch = actorType === "adversary" && line.match(/^Tags:\s*(.+)$/i);
        if (tagsMatch) {
            const labels = tagsMatch[1].split(",").map(t => t.trim()).filter(Boolean);
            // The key is made as the system's own settings window makes it
            for (const label of labels) tags[label.slugify()] = { label };
            continue;
        }

        if (isStatLine(line)) stats.push(...line.split("|").map(p => p.trim()).filter(p => p.length > 0));
        else if (field) text[field].push(line);
    }
    return { tierLine, text, tags, stats };
}

function isStatLine(line) {
    return /Diffi\s*culty:|HP:|Thresholds:|Stress:|ATK:|Experience:/i.test(line) || line.includes("|");
}

function readType(rawType, actorType) {
    const hordeMatch = actorType === "adversary" && rawType.match(/Horde\s*\((\d+)\/HP\)/i);
    // System 2.10 moved horde data into the `typeData` sub-model (was `hordeHp` + `damage.main.valueAlt`).
    if (hordeMatch) return { type: "horde", typeData: { type: "horde", hordeHP: parseInt(hordeMatch[1], 10) } };

    const types = actorType === "environment" ? CONFIG.DH.ACTOR.environmentTypes : CONFIG.DH.ACTOR.allAdversaryTypes();
    const type = resolveType(types, rawType);
    // A Colossus is a framework linked to its segments, which one actor cannot stand for
    if (!type || type === "colossus") {
        const names = Object.keys(types).filter(id => id !== "colossus").map(typeName);
        throw new Error(`Invalid ${actorType} type: "${rawType}". Valid types are: ${names.join(", ")}`);
    }
    return { type };
}

function readDifficulty(stats, system) {
    for (const stat of stats) {
        const match = stat.match(/Diffi\s*culty:\s*(\d+)/i);
        if (match) system.difficulty = parseInt(match[1], 10);
    }
}

/* -------------------------------------------- */
/* Environments                                */
/* -------------------------------------------- */

async function readEnvironment({ tierLine, text, stats }) {
    const system = { ...tierLine };
    let potentialAdversaries;
    if (text.description.length > 0) system.description = text.description.join(" ");
    if (text.impulses.length > 0) system.impulses = text.impulses.join(" ");
    if (text.potential.length > 0) {
        system.notes = text.potential.join(" ");
        const { groups, named } = await findPotentialAdversaries(system.notes);
        if (Object.keys(groups).length > 0) system.potentialAdversaries = groups;
        potentialAdversaries = named;
    }
    readDifficulty(stats, system);
    return { system, potentialAdversaries };
}

/**
 * Looks up the adversaries an environment names in the selected compendiums.
 * @param {string} text
 * @returns {Promise<{groups: object, named: {name: string, label: string, found: boolean}[]}>} `groups` is
 *   what the actor stores: the adversaries found, by group
 */
async function findPotentialAdversaries(text) {
    const uuids = await adversaryUuids();
    const groups = {};
    const named = [];
    for (const [label, names] of potentialGroups(text)) {
        const adversaries = [];
        for (const name of names) {
            const uuid = uuids.get(name.toLowerCase());
            if (uuid) adversaries.push(uuid);
            named.push({ name, label, found: Boolean(uuid) });
        }
        if (adversaries.length > 0) groups[foundry.utils.randomID()] = { label, adversaries };
    }
    return { groups, named };
}

/**
 * The groups in a "Potential Adversaries" text, which mixes "Group (Actor1, Actor2)" with loose names.
 * Loose names go last, under "Adversaries".
 * @param {string} text
 * @returns {[string, string[]][]}
 */
function potentialGroups(text) {
    const names = (list) => list.split(",").map(a => a.trim()).filter(a => a.length > 0);
    const groups = {};
    let rest = text;
    for (const [match, label, list] of text.matchAll(/([^,(]+?)\s*\(([^)]+)\)/g)) {
        (groups[label.trim()] ??= []).push(...names(list));
        rest = rest.replace(match, "");
    }
    const loose = names(rest);
    return loose.length > 0 ? [...Object.entries(groups), ["Adversaries", loose]] : Object.entries(groups);
}

/** Uuid of every adversary in the selected compendiums by lower case name; the first pack with a name wins. */
async function adversaryUuids() {
    const uuids = new Map();
    for (const packId of game.settings.get(MODULE_ID, "selectedActorCompendiums")) {
        const index = await game.packs.get(packId)?.getIndex({ fields: ["name", "type"] });
        for (const { name, type, uuid } of index ?? []) {
            const key = name.toLowerCase();
            if (type === "adversary" && !uuids.has(key)) uuids.set(key, uuid);
        }
    }
    return uuids;
}

/* -------------------------------------------- */
/* Adversaries                                 */
/* -------------------------------------------- */

function adversarySystem({ tierLine, text, stats }) {
    const system = { ...tierLine };
    if (text.description.length > 0) system.description = text.description.join(" ");
    if (text.motives.length > 0) system.motivesAndTactics = text.motives.join(" ");
    system.resources = { hitPoints: { value: 0 }, stress: { value: 0 } };
    system.attack = readAttack(stats);
    system.experiences = readExperiences(stats);
    readDifficulty(stats, system);

    for (const stat of stats) {
        // Statblocks write a missing threshold as "None": "5/None" for an adversary with no Severe
        // threshold, a bare "None" for minions. The system stores a missing threshold as 0.
        const thresholdsMatch = stat.match(/Thresholds:\s*(?:(\d+|none)\s*\/\s*(\d+|none)|none\b)/i);
        if (thresholdsMatch) {
            const threshold = (value) => parseInt(value, 10) || 0;
            system.damageThresholds = { major: threshold(thresholdsMatch[1]), severe: threshold(thresholdsMatch[2]) };
        }

        const hpMatch = stat.match(/HP:\s*(\d+)/i);
        if (hpMatch) system.resources.hitPoints.max = parseInt(hpMatch[1], 10);

        const stressMatch = stat.match(/Stress:\s*(\d+)/i);
        if (stressMatch) system.resources.stress.max = parseInt(stressMatch[1], 10);
    }
    return system;
}

/**
 * The standard attack, or null for an adversary whose statblock describes none.
 * @param {string[]} stats
 * @returns {object|null}
 */
function readAttack(stats) {
    let data = null;
    // The id and path are the ones the system gives its own standard attack; without them the schema's
    // defaults point at an action in `system.actions`, which adversaries do not have.
    const attack = () => data ??= {
        _id: CONFIG.DH.ACTOR.standardAttackId,
        systemPath: "attack",
        type: "attack",
        chatDisplay: false,
        roll: { type: "attack" },
        img: "icons/magic/death/skull-humanoid-white-blue.webp",
        // System 2.x replaced the `damage.parts` map with `damage.main` + `damage.resources`;
        // `includeBase`/`direct` moved inside `main`, so they are only set once damage parses.
        damage: { main: null, resources: {} }
    };

    for (const stat of stats) {
        // Since system 2.10.4 the attack bonus is a formula string, so dice bonuses like "+2d4" are valid.
        const atkMatch = stat.match(/^ATK:\s*([+\-\u2013\u2014\u2212]?\s*\d+(?:d\d+)?)/i);
        if (atkMatch) {
            // Drop a leading "+": the system's signedNumber() would otherwise render it as "++2".
            attack().roll.bonus = atkMatch[1].replace(/[\u2013\u2014\u2212]/g, "-").replace(/\s/g, "").replace(/^\+/, "");
        }

        const rangeMatch = stat.match(/^(.+):\s*(Very Close|Close|Far|Melee|Very Far)$/i);
        if (rangeMatch && !stat.includes("Diffi") && !stat.includes("Tier")) {
            Object.assign(attack(), { name: rangeMatch[1].trim(), range: RANGES[rangeMatch[2].toLowerCase()] });
        }

        const damage = readDamage(stat);
        if (damage) attack().damage.main = damage;
    }
    return data;
}

function readDamage(stat) {
    const dice = stat.match(/^(\d*)d(\d+)(?:\s*([+\-]\s*\d+))?\s+(.+)$/i);
    const flat = dice ? null : stat.match(/^(\d+)\s+(.+)$/i);
    if (!dice && !flat) return null;

    const words = (dice?.[4] ?? flat[2]).split("/").map(t => t.trim().toLowerCase());
    const type = [];
    if (words.includes("phy") || words.includes("physical")) type.push("physical");
    if (words.includes("mag") || words.includes("magical")) type.push("magical");
    if (type.length === 0) return null;

    const value = { custom: { enabled: false, formula: "" }, flatMultiplier: 1, dice: "d6", bonus: null, multiplier: "flat" };
    if (flat) {
        value.custom = { enabled: true, formula: flat[1] };
    } else {
        value.flatMultiplier = dice[1] ? parseInt(dice[1], 10) : 1;
        value.dice = `d${dice[2]}`;
        if (dice[3]) value.bonus = parseInt(dice[3].replace(/\s/g, ""), 10);
    }
    return { value, type, applyTo: "hitPoints", includeBase: false, direct: false };
}

function readExperiences(stats) {
    const experiences = {};
    for (const stat of stats) {
        if (!stat.startsWith("Experience:")) continue;
        for (const item of stat.substring("Experience:".length).split(",")) {
            const match = item.trim().match(/(.+?)\s+([+-]?\d+)$/);
            if (!match) continue;
            experiences[foundry.utils.randomID()] = { name: match[1].trim(), value: parseInt(match[2], 10), description: "" };
        }
    }
    return experiences;
}

/**
 * System 2.10 drives the horde damage swap from a flagged "Horde" feature whose effect replaces the
 * standard attack damage with `typeData.hordeDamage` at half HP. The system only creates that feature
 * when an existing actor's type changes, so an actor created directly as a horde needs it supplied.
 * Mirrors the feature built in DhpAdversary#_onUpdate and replaces the plain "Horde (XdY)" text feature.
 */
function addHordeFeature(system, items) {
    system.typeData ??= { type: "horde" };

    const hordeIndex = items.findIndex(({ data }) => /^Horde\s*(\(.+\))?$/i.test(data.name));
    if (hordeIndex !== -1) {
        const diceMatch = items[hordeIndex].data.name.match(/^Horde\s*\(\s*(\d+)d(\d+)([+-]\d+)?\s*\)$/i);
        if (diceMatch) system.typeData.hordeDamage = `${diceMatch[1]}d${diceMatch[2]}${diceMatch[3] ?? ""}`;
        items.splice(hordeIndex, 1);
    }

    const data = {
        name: "Horde",
        type: "feature",
        img: getFeatureIcon("passive"),
        system: {
            featureForm: "passive",
            description: "When the @Lookup[@name] have marked half or more of their HP, their standard attack deals @Lookup[@system.typeData.hordeDamage] @Lookup[@system.attackDamageType] damage instead."
        },
        flags: { [CONFIG.DH.id]: { [CONFIG.DH.FLAGS.actorFlags.hordeFeature]: true } },
        effects: [{
            name: "Horde",
            img: "icons/magic/movement/chevrons-down-yellow.webp",
            showIcon: 2,
            system: {
                conditionals: [{
                    type: "dataCompare",
                    key: "system.resources.hitPoints.value",
                    comparator: "greaterEquals",
                    value: "@system.resources.hitPoints.max / 2"
                }],
                changes: [{
                    type: "standardAttack",
                    value: {
                        name: "",
                        damageTypes: [],
                        attackRange: null,
                        trait: null,
                        damageFormula: "@system.typeData.hordeDamage",
                        img: null
                    },
                    priority: 0
                }]
            }
        }]
    };
    items.push({ data, fromCompendium: false });
}

/* -------------------------------------------- */
/* Features                                    */
/* -------------------------------------------- */

/**
 * The feature items of a statblock. A feature found in the selected compendiums is taken from there.
 * @returns {Promise<{items: ParsedFeature[], pools: Object<string, {label: string}>}>} `pools` holds the tag of
 *   each token pool the pasted features describe
 */
async function readFeatures(lines, actorName, actorType) {
    const index = await featureIndex();
    const items = [];
    const pools = {};
    for (const feature of splitFeatures(lines, actorName)) {
        const matches = index.get(feature.name.toLowerCase());
        const found = matches && pickCompendiumFeature(matches, feature.system.description, actorName);
        const item = found && await loadCompendiumFeature(found.uuid, feature.name);
        if (item) {
            items.push({ data: item, fromCompendium: true });
            continue;
        }

        const pool = completeFeature(feature, actorName, actorType);
        if (pool) pools[feature.system.pools[0].tag] ??= { label: pool };
        items.push({ data: feature, fromCompendium: false });
    }
    return { items, pools };
}

/**
 * Every feature of the selected compendiums by lower case name. Every match per name is kept: features
 * that share a name differ between adversaries (Group Attack deals 1 damage for one and 2 for another),
 * so the name alone cannot pick one.
 * @returns {Promise<Map<string, object[]>>}
 */
async function featureIndex() {
    const features = new Map();
    for (const packId of game.settings.get(MODULE_ID, "selectedCompendiums")) {
        const index = await game.packs.get(packId)?.getIndex({
            fields: ["name", "type", "system.description", "flags.importedFrom.adversary"]
        });
        for (const entry of index ?? []) {
            if (entry.type !== "feature") continue;
            const key = entry.name.toLowerCase();
            if (!features.has(key)) features.set(key, []);
            features.get(key).push(entry);
        }
    }
    return features;
}

/**
 * Cuts the lines under FEATURES into one plain feature each. Two formats: "Name - Type: Description", and
 * "Name - Type" with the description on the lines below.
 */
function splitFeatures(lines, actorName) {
    const nameRegex = new RegExp(actorName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    const features = [];
    for (const line of lines) {
        const featureMatch = line.match(/^(.+?)\s*[-–—]\s*(Passive|Action|Reaction)(?::\s*(.*))?$/i);
        if (featureMatch) {
            const featureForm = featureMatch[2].toLowerCase();
            const description = (featureMatch[3] || "").trim().replace(nameRegex, "@Lookup[@name]");
            features.push({
                name: featureMatch[1].trim(),
                type: "feature",
                img: getFeatureIcon(featureForm),
                system: { featureForm, description: description ? `<p>${description}</p>` : "" }
            });
            continue;
        }

        const system = features.at(-1)?.system;
        if (!system) continue;
        const text = line.replace(nameRegex, "@Lookup[@name]");
        if (system.description === "") {
            system.description = `<p>${text}</p>`;
        } else {
            // Reopen the last paragraph; replacing the first </p> nested every later line into it
            const open = system.description.replace(/<\/p>$/, "");
            const isListItem = line.startsWith("•") || line.startsWith("- ");
            system.description = isListItem ? `${open}</p><p>${text}</p>` : `${open} ${text}</p>`;
        }
    }
    return features;
}

/** The compendium feature as item data, or null when it cannot be read; the pasted text is used then. */
async function loadCompendiumFeature(uuid, name) {
    try {
        const doc = await fromUuid(uuid);
        if (!doc) return null;
        const itemData = doc.toObject();
        if (game.settings.get(MODULE_ID, "featureIconOverrideCompendium")) {
            itemData.img = getFeatureIcon(itemData.system?.featureForm);
        }
        return itemData;
    } catch (error) {
        errorLog(`Failed to load compendium feature: ${name}`, error, { uuid });
        return null;
    }
}

/**
 * Turns the plain description of a pasted feature into the final one and adds what it describes: the
 * GM prompt as a secret, lists, inline rolls, the token pool and the actions.
 * @returns {string|null} The label of the feature's token pool
 */
function completeFeature(feature, actorName, actorType) {
    const { system } = feature;
    const { html, secret } = extractSecretPrompt(system.description, actorType === "environment");
    const description = wrapDiceRolls(html.includes("•") || html.includes("- ") ? buildLists(html) : html);
    system.description = description + secretBlock(secret);

    const pool = actorType === "adversary" ? poolLabel(description, actorName) : null;
    const poolTag = pool?.slugify();
    if (pool) system.pools = [{ tag: poolTag }];

    // The prompt is left out: it speaks to the GM and describes no action
    const actions = detectActionsInDescription(description, feature.name, poolTag);
    if (Object.keys(actions).length > 0) system.actions = actions;
    return pool;
}

/** Paragraphs that start with a bullet become one list. */
function buildLists(html) {
    const parts = [];
    let items = [];
    const closeList = () => {
        if (items.length > 0) parts.push(`<ul>${items.join("")}</ul>`);
        items = [];
    };
    for (const line of html.split("</p>").map(l => l.replace("<p>", "").trim()).filter(l => l)) {
        if (line.startsWith("•") || line.startsWith("- ")) {
            items.push(`<li>${line.substring(1).trim()}</li>`);
        } else {
            closeList();
            parts.push(`<p>${line}</p>`);
        }
    }
    closeList();
    return parts.join("");
}

/**
 * Choose among compendium features that share the pasted feature's name. The one taken from
 * this same adversary wins; otherwise the one whose text is closest to the pasted text.
 * @param {object[]} candidates Compendium index entries with the same name
 * @param {string} pastedHtml   The pasted feature description
 * @param {string} actorName    Name of the actor being imported
 * @returns {object}
 */
function pickCompendiumFeature(candidates, pastedHtml, actorName) {
    if (candidates.length === 1) return candidates[0];

    const sameAdversary = candidates.find(c =>
        c.flags?.importedFrom?.adversary?.toLowerCase() === actorName.toLowerCase());
    if (sameAdversary) return sameAdversary;

    // Word sets without markup or lookups: a lookup such as @Lookup[@system.attack.damageFormula]
    // adapts to the actor, so it should not count against a candidate the way a wrong number does.
    // A link keeps its label ("Tiny Red Oozes"), since that is the text a pasted statblock shows.
    const words = (html) => new Set((html ?? "")
        .replace(/<[^>]+>/g, " ")
        .replace(/@\w+\[[^\]]*\](?:\{([^}]*)\})?/g, (_, label) => ` ${label ?? ""} `)
        .replace(/\[\[\/r\s*([^\]]*)\]\]/g, " $1 ")
        .toLowerCase()
        .split(/[^a-z0-9+]+/)
        .filter(Boolean));
    const pasted = words(pastedHtml);
    const score = (candidate) => {
        const text = words(candidate.system?.description);
        let shared = 0;
        for (const w of text) if (pasted.has(w)) shared++;
        return (2 * shared) / ((text.size + pasted.size) || 1);
    };

    return candidates.reduce((best, c) => (score(c) > score(best) ? c : best));
}

/**
 * The tag of the token pool a feature draws on, or null. The book opens those features with "Pool." and
 * names "the Guahalan Pool"; the name alone is not enough, since other text mentions "the GM's Fear Pool".
 * @param {string} description
 * @param {string} actorName - What `@Lookup[@name]` stands for: a pool is often named after its adversary
 * @returns {string|null}
 */
function poolLabel(description, actorName) {
    if (!/^<p>\s*Pool\./.test(description)) return null;
    return description.replaceAll("@Lookup[@name]", () => actorName)
        .match(/\b[Tt]he\s+(\p{Lu}[\p{L}\d'’-]*(?:\s+\p{Lu}[\p{L}\d'’-]*)*)\s+Pool\b/u)?.[1] ?? null;
}

/**
 * The tags the features read or spend tokens from: an action whose cost names a tag the actor lacks
 * throws when used. A compendium feature carries only the key, so its label comes from the provenance
 * recorded when the compendium was built.
 * @param {ParsedFeature[]} items
 * @returns {Object<string, {label: string}>}
 */
function tagsFromFeatures(items) {
    const tags = {};
    for (const { data: { system, flags } } of items) {
        const costs = Object.values(system.actions ?? {}).flatMap(action => action.cost ?? []);
        const keys = [...(system.pools ?? []).map(p => p.tag), ...costs.filter(c => c.isTag).map(c => c.key)];
        for (const key of keys) tags[key] = { label: flags?.importedFrom?.tags?.[key] ?? key.capitalize() };
    }
    return tags;
}

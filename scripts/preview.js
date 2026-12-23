/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { typeName } from "./helpers.js";

/**
 * What the preview shows for each kind of document, one row per field. The template escapes every value, so a row
 * holds text and never markup.
 *
 * @typedef {object} PreviewRow
 * @property {string} label
 * @property {string|number} [value]
 * @property {boolean} [missing] - The text has no such field
 * @property {boolean} [block] - A long text, shown under its label
 * @property {{label?: string, items: {name: string, fromCompendium: boolean}[]}[]} [groups] - Names listed under the row
 */

/** @returns {PreviewRow} */
function row(label, value) {
    return { label, value, missing: value === undefined || value === null || value === "" };
}

function cut(text, length) {
    return text?.length > length ? `${text.substring(0, length)}...` : text;
}

/** The text of a description. A document made by the parser runs no script and loads no image. */
function plainText(html = "") {
    // Without the space, the last word of a line and the first of the next one read as one
    const spaced = html.replace(/<(?:br|\/p|\/li)\b[^>]*>/gi, "$& ");
    return new DOMParser().parseFromString(spaced, "text/html").body.textContent.replace(/\s+/g, " ").trim();
}

function descriptionRow(html) {
    const value = cut(plainText(html), 100);
    return value ? [{ label: "Description", value, block: true }] : [];
}

/** "2d8+3", or the formula when the damage is a flat number. */
function damageText({ value }) {
    if (value.custom?.enabled) return value.custom.formula;
    const count = value.flatMultiplier > 1 ? value.flatMultiplier : "";
    return `${count}${value.dice}${value.bonus ? value.bonus.signedString() : ""}`;
}

export function previewWeapon({ system }) {
    const { roll, range, damage: { main } } = system.attack;
    return [
        row("Type", "Weapon"),
        row("Tier", system.tier),
        row("Trait", roll.trait),
        row("Range", range),
        row("Damage", `${damageText(main)} ${main.type.join("/")}`),
        row("Burden", system.burden),
        { label: "Full Description", value: cut(plainText(system.description), 100), block: true }
    ];
}

export function previewArmor({ system }) {
    const { major, severe } = system.baseThresholds;
    return [
        row("Type", "Armor"),
        row("Tier", system.tier),
        row("Armor Score", system.armor.max),
        row("Thresholds", `${major || "?"}/${severe || "?"}`),
        ...descriptionRow(system.description)
    ];
}

export function previewFeature({ system }) {
    return [
        row("Type", "Feature"),
        row("Action Type", system.featureForm.capitalize()),
        ...descriptionRow(system.description)
    ];
}

export function previewDomainCard({ system }) {
    return [
        row("Type", "Domain Card"),
        row("Domain", system.domain),
        row("Card Type", system.type),
        row("Level", system.level),
        row("Recall Cost", system.recallCost),
        ...descriptionRow(system.description)
    ];
}

export function previewSimpleItem({ type, system }) {
    return [row("Type", type), { label: "Description", value: plainText(system.description), block: true }];
}

export function previewAdversary({ system, items }) {
    const { attack, typeData, damageThresholds: thresholds } = system;
    const isHorde = system.type === "horde";
    const damage = attack?.damage.main;
    const experiences = Object.values(system.experiences).map(e => `${e.name} ${e.value.signedString()}`);
    const tags = Object.values(system.tags).map(t => t.label);

    return [
        row("Actor Type", "Adversary"),
        row("Tier", system.tier),
        row("Type", system.type && typeName(system.type)),
        ...isHorde ? [row("Horde HP", typeData.hordeHP)] : [],
        row("Difficulty", system.difficulty),
        row("HP", system.resources.hitPoints.max),
        row("Stress", system.resources.stress.max),
        row("Thresholds", thresholds && thresholdsText(thresholds)),
        row("Attack", attack?.name),
        row("Range", attack?.range),
        row("ATK Bonus", attack?.roll.bonus),
        row("Damage", damage && damageText(damage)),
        row("Damage Type", damage?.type.join("/")),
        ...isHorde ? [row("Horde Damage", typeData.hordeDamage)] : [],
        row("Experience", experiences.join(", ")),
        row("Motives", cut(system.motivesAndTactics, 80)),
        // Most adversaries have no tag, so a missing one is not worth a warning
        ...tags.length > 0 ? [row("Tags", tags.join(", "))] : [],
        row("Description", cut(plainText(system.description), 100)),
        featuresRow(items)
    ];
}

export function previewEnvironment({ system, items, potentialAdversaries }) {
    return [
        row("Actor Type", "Environment"),
        row("Tier", system.tier),
        row("Type", system.type && typeName(system.type)),
        row("Difficulty", system.difficulty),
        row("Impulses", cut(system.impulses, 80)),
        ...potentialAdversariesRow(potentialAdversaries, system.notes),
        row("Description", cut(plainText(system.description), 100)),
        featuresRow(items)
    ];
}

function thresholdsText({ major, severe }) {
    return major || severe ? `${major || "None"}/${severe || "None"}` : "None";
}

function potentialAdversariesRow(adversaries, notes) {
    if (adversaries.length === 0) return notes ? [row("Potential Adversaries", notes)] : [];
    const groups = Object.entries(Object.groupBy(adversaries, a => a.label))
        .map(([label, group]) => ({ label, items: group.map(a => ({ name: a.name, fromCompendium: a.found })) }));
    return [{ label: `Potential Adversaries (${adversaries.length})`, groups }];
}

function featuresRow(items) {
    if (items.length === 0) return row("Features", null);
    return {
        label: `Features (${items.length})`,
        groups: [{ items: items.map(({ data, fromCompendium }) => ({ name: data.name, fromCompendium })) }]
    };
}

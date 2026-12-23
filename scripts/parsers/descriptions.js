/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { MODULE_ID } from "../constants.js";

/**
 * Wraps dice rolls in [[/r ]] format for Foundry inline rolls.
 * Handles formats like: 1d6, 2d8+3, 1d4-1, 3d4 + 8, 3d4+ 8, 3d4 +8
 * @param {string} text - The text to process
 * @returns {string} - Text with dice rolls wrapped in [[/r ]]
 */
export function wrapDiceRolls(text) {
    if (!text) return text;
    // "Countdown (Loop 1d6)" segments stay raw: the countdown action rolls its own start value,
    // and detectActionsInDescription reads the formula from the unwrapped text.
    return text.split(/(Countdown\s*\([^)]*\))/i)
        .map((part, i) => i % 2 ? part : part
            // First handle dice with modifiers (with optional spaces)
            .replace(/\b(\d+d\d+)\s*([+-])\s*(\d+)\b/g, '[[/r $1$2$3]]')
            // Then handle plain dice (only if not followed by +/- which would have been caught above)
            .replace(/\b(\d+d\d+)\b(?!\s*[+-])/g, '[[/r $1]]'))
        .join("");
}

/**
 * Pull GM prompts out of a feature description so they can be stored as a secret block.
 * `*text*` marks a prompt explicitly. With autoDetect (environments), the trailing run of
 * questions in the last paragraph is taken instead — every official environment feature
 * ends with its prompt questions, and the italics that set them apart are lost on paste.
 * @param {string} html        Feature description, plain or as <p> paragraphs
 * @param {boolean} autoDetect Whether to detect trailing questions when no marker is present
 * @returns {{html: string, secret: string}}
 */
export function extractSecretPrompt(html, autoDetect) {
    const mode = game.settings.get(MODULE_ID, "secretPrompts");
    if (mode === "off") return { html, secret: "" };

    const parts = [];
    // [^*<] keeps a marker from spanning paragraph tags; an unmatched asterisk stays literal
    html = html.replace(/\*([^*<]+)\*/g, (match, text) => {
        parts.push(text.trim());
        return "";
    });

    if (parts.length === 0 && autoDetect && mode === "auto") {
        html = html.replace(/<p>((?:(?!<p>)[\s\S])*)<\/p>\s*$/, (match, text, offset) => {
            // Besides sentence ends, split before bullets and before a capitalised question word: a
            // bullet item has no closing period, so the question that follows would otherwise join it
            const sentences = text.trim().split(/(?<=[.!?]["”’)]*)\s+|\s+(?=[•–-]\s)|(?<=[\p{Ll}\d,)])\s+(?=(?:Who|Whom|Whose|What|Which|Where|When|Why|How|Do|Does|Did|Is|Are|Was|Were|Can|Could|Will|Would|Should|Have|Has|Had)\b)/u);
            let i = sentences.length;
            while (i > 0 && /\?["”’)]*$/.test(sentences[i - 1])) i--;
            if (i === sentences.length) return match;
            // A description made only of questions is the rule text itself, not a prompt
            if (i === 0 && !html.slice(0, offset).replace(/<[^>]+>/g, "").trim()) return match;
            parts.push(sentences.slice(i).join(" "));
            const rest = sentences.slice(0, i).join(" ");
            return rest ? `<p>${rest}</p>` : "";
        });
    }

    if (parts.length === 0) return { html, secret: "" };
    html = html.replace(/<p>\s*<\/p>/g, "").replace(/ {2,}/g, " ").replace(/\s+<\/p>/g, "</p>").trim();
    return { html, secret: parts.join(" ") };
}

/**
 * Secret block in the markup Foundry's editor produces; the id is what lets it be revealed.
 * @param {string} text
 * @returns {string}
 */
export function secretBlock(text) {
    if (!text) return "";
    return `<section id="secret-${foundry.utils.randomID()}" class="secret"><p><em>${text}</em></p></section>`;
}

/**
 * An action keyed by its id. The system's schema fills every field not given here.
 * @param {string} type
 * @param {string} name
 * @param {object} data
 * @returns {Object<string, object>}
 */
export function action(type, name, data) {
    const _id = foundry.utils.randomID();
    return { [_id]: { _id, type, name, ...data } };
}

/** "Mark a Stress", "Spend 2 Fear" and the like: the resource, how the text asks for it and the action's name. */
const COSTS = [
    { key: "stress", pattern: /mark\s+(?:a\s+|(\d+)\s+)?stress/i, name: n => n === 1 ? "Mark Stress" : `Mark ${n} Stress` },
    { key: "fear", pattern: /spend\s+(?:a\s+|(\d+)\s+)?fear/i, name: n => n === 1 ? "Spend Fear" : `Spend ${n} Fear` },
    { key: "hope", pattern: /spend\s+(?:a\s+|(\d+)\s+)?hope/i, name: n => n === 1 ? "Spend a Hope" : `Spend ${n} Hope` }
];

/** "Spend a token from the Guahalan Pool" */
const TOKEN_COST = {
    pattern: /spend\s+(?:a|(\d+))\s+tokens?\s+from\s+the\s+.+?\s+Pool/i,
    name: n => n === 1 ? "Spend Token" : `Spend ${n} Tokens`
};

const TRAITS = ["Strength", "Instinct", "Knowledge", "Finesse", "Presence", "Agility"];

// Damage per occurrence: a formula only counts when it is directly followed by "[direct] [physical|magic] damage",
// and type/direct come from that same phrase. Dice elsewhere in the text ("mark 1d4 Stress", "to 1d6 targets") are
// not damage. Flat values ("12 direct magic damage") require an explicit type, because untyped numbers before
// "damage" are usually thresholds ("for every 6 damage a PC deals").
// "phy"/"mag" are accepted because the formatting prompt in the Instructions journal asks for them.
const DAMAGE = /(?:\[\[\/r\s+)?(\d+d\d+(?:\s*[+-]\s*\d+)?)(?:\]\])?\s+(direct\s+)?(?:(phy(?:sical)?|mag(?:ic(?:al)?)?)\s+)?damage\b|(?<![\w+\-.])(\d+)\s+(direct\s+)?(phy(?:sical)?|mag(?:ic(?:al)?)?)\s+damage\b/gi;

// "Countdown (6)", "Countdown (1d8)", "Countdown (Loop 1d6)", "Countdown (Decreasing 8)"
const COUNTDOWN = /Countdown\s*\(\s*(?:(Loop|Increasing|Decreasing)\s+)?(\d+d\d+(?:\s*[+-]\s*\d+)?|\d+)\s*\)/gi;
const LOOPING = { loop: "looping", increasing: "increasing", decreasing: "decreasing" };

/**
 * The actions a description asks for, keyed by id.
 * @param {string} description
 * @param {string} itemName - Name of the item being built, used to label created countdowns
 * @param {string|null} poolTag - The tag of the token pool the feature draws on. Only an adversary's own feature
 *   has one: the action throws when used by an actor without that tag.
 * @returns {Object<string, object>}
 */
export function detectActionsInDescription(description, itemName, poolTag = null) {
    const actions = {};

    const costs = poolTag ? [{ key: poolTag, isTag: true, ...TOKEN_COST }, ...COSTS] : COSTS;
    for (const { pattern, name, ...cost } of costs) {
        const match = description.match(pattern);
        if (!match) continue;
        const value = parseInt(match[1] ?? 1, 10);
        Object.assign(actions, action("effect", name(value), { cost: [{ ...cost, value }] }));
    }

    for (const trait of TRAITS) {
        if (!new RegExp(`${trait}\\s+Reaction\\s+Roll`, "i").test(description)) continue;
        Object.assign(actions, action("attack", `${trait} Reaction Roll`, { save: { trait: trait.toLowerCase() } }));
    }

    if (/make\s+(an?\s+)?(standard\s+)?attack(\s+roll)?/i.test(description)) {
        Object.assign(actions, action("attack", "Attack", { roll: { type: "attack" } }));
    }

    for (const match of description.matchAll(DAMAGE)) {
        const formula = (match[1] ?? match[4]).replace(/\s+/g, "");
        const main = {
            type: [/^mag/i.test(match[3] ?? match[6] ?? "") ? "magical" : "physical"],
            direct: Boolean(match[2] ?? match[5]),
            value: { custom: { enabled: true, formula } }
        };
        Object.assign(actions, action("damage", `Damage (${formula})`, { damage: { main } }));
    }

    // Progression is left as "custom", ticked by hand: SRD wording for what ticks a countdown is too free-form
    // to map onto the system's progression types reliably
    for (const match of description.matchAll(COUNTDOWN)) {
        Object.assign(actions, action("countdown", "Start Countdown", {
            countdown: [{
                name: itemName,
                // null defers visibility to the system's "hide new countdowns" setting
                hidden: null,
                progress: {
                    looping: LOOPING[match[1]?.toLowerCase()] ?? "noLooping",
                    startFormula: match[2].replace(/\s+/g, "")
                }
            }]
        }));
    }

    return actions;
}

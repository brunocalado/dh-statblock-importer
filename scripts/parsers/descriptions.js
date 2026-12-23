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
 * Detects actions in a description text and returns an actions object.
 * This function is used by features, loot, consumables, weapons, armors, and domain cards.
 * @param {string} description - The description text to analyze
 * @param {string} itemName - Name of the item being built, used to label created countdowns
 * @param {string|null} poolTag - The tag of the token pool the feature draws on. Only an adversary's own feature
 *   has one: the action throws when used by an actor without that tag.
 * @returns {Object} - An object containing detected actions keyed by random IDs
 */
export function detectActionsInDescription(description, itemName, poolTag = null) {
    const detectedActions = {};

    // Detect "Spend a token from the Guahalan Pool" / "Spend 2 tokens from the Guahalan Pool"
    const tokenMatch = poolTag && description.match(/spend\s+(?:a|(\d+))\s+tokens?\s+from\s+the\s+.+?\s+Pool/i);
    if (tokenMatch) {
        const tokenValue = tokenMatch[1] ? parseInt(tokenMatch[1], 10) : 1;
        const actionId = foundry.utils.randomID(16);
        detectedActions[actionId] = {
            type: "effect",
            _id: actionId,
            systemPath: "actions",
            baseAction: false,
            description: "",
            chatDisplay: true,
            originItem: { type: "itemCollection" },
            actionType: "action",
            triggers: [],
            areas: [],
            cost: [{
                scalable: false,
                key: poolTag,
                isTag: true,
                value: tokenValue,
                itemId: null,
                step: null,
                consumeOnSuccess: false
            }],
            uses: { value: null, max: "", recovery: null, consumeOnSuccess: false },
            effects: [],
            target: { type: "any", amount: null },
            name: tokenValue === 1 ? "Spend Token" : `Spend ${tokenValue} Tokens`,
            range: ""
        };
    }

    // Detect "Mark Stress" / "Mark a Stress" / "Mark 1 Stress" / "Mark 2 Stress"
    const stressMatch = description.match(/mark\s+(a\s+|(\d+)\s+)?stress/i);
    if (stressMatch) {
        const stressValue = stressMatch[2] ? parseInt(stressMatch[2], 10) : 1;
        const stressName = stressValue === 1 ? "Mark Stress" : `Mark ${stressValue} Stress`;
        const actionId = foundry.utils.randomID(16);
        detectedActions[actionId] = {
            type: "effect",
            _id: actionId,
            systemPath: "actions",
            baseAction: false,
            description: "",
            chatDisplay: true,
            originItem: { type: "itemCollection" },
            actionType: "action",
            triggers: [],
            areas: [],
            cost: [{
                scalable: false,
                key: "stress",
                value: stressValue,
                itemId: null,
                step: null,
                consumeOnSuccess: false
            }],
            uses: { value: null, max: "", recovery: null, consumeOnSuccess: false },
            effects: [],
            target: { type: "any", amount: null },
            name: stressName,
            range: ""
        };
    }

    // Detect "Spend Fear" / "Spend a Fear" / "Spend 1 Fear" / "Spend 2 Fear"
    const fearMatch = description.match(/spend\s+(a\s+|(\d+)\s+)?fear/i);
    if (fearMatch) {
        const fearValue = fearMatch[2] ? parseInt(fearMatch[2], 10) : 1;
        const fearName = fearValue === 1 ? "Spend Fear" : `Spend ${fearValue} Fear`;
        const actionId = foundry.utils.randomID(16);
        detectedActions[actionId] = {
            type: "effect",
            _id: actionId,
            systemPath: "actions",
            baseAction: false,
            description: "",
            chatDisplay: true,
            originItem: { type: "itemCollection" },
            actionType: "action",
            triggers: [],
            areas: [],
            cost: [{
                scalable: false,
                key: "fear",
                value: fearValue,
                itemId: null,
                step: null,
                consumeOnSuccess: false
            }],
            uses: { value: null, max: "", recovery: null, consumeOnSuccess: false },
            effects: [],
            target: { type: "any", amount: null },
            name: fearName,
            range: ""
        };
    }

    // Detect "Spend Hope" / "Spend a Hope" / "Spend 1 Hope" / "Spend 2 Hope"
    const hopeMatch = description.match(/spend\s+(a\s+|(\d+)\s+)?hope/i);
    if (hopeMatch) {
        const hopeValue = hopeMatch[2] ? parseInt(hopeMatch[2], 10) : 1;
        const hopeName = hopeValue === 1 ? "Spend a Hope" : `Spend ${hopeValue} Hope`;
        const actionId = foundry.utils.randomID(16);
        detectedActions[actionId] = {
            type: "effect",
            _id: actionId,
            systemPath: "actions",
            baseAction: false,
            description: "",
            chatDisplay: true,
            originItem: { type: "itemCollection" },
            actionType: "action",
            triggers: [],
            areas: [],
            cost: [{
                scalable: false,
                key: "hope",
                value: hopeValue,
                itemId: null,
                step: null,
                consumeOnSuccess: false
            }],
            uses: { value: null, max: "", recovery: null, consumeOnSuccess: false },
            effects: [],
            target: { type: "any", amount: null },
            name: hopeName,
            range: ""
        };
    }

    // Detect "TRAIT Reaction Roll" patterns (e.g., "Strength Reaction Roll", "Agility Reaction Roll")
    const traits = ["Strength", "Instinct", "Knowledge", "Finesse", "Presence", "Agility"];
    for (const trait of traits) {
        const reactionRollRegex = new RegExp(`${trait}\\s+Reaction\\s+Roll`, "i");
        if (reactionRollRegex.test(description)) {
            const actionId = foundry.utils.randomID(16);
            detectedActions[actionId] = {
                type: "attack",
                _id: actionId,
                systemPath: "actions",
                baseAction: false,
                description: "",
                chatDisplay: true,
                originItem: { type: "itemCollection" },
                actionType: "action",
                triggers: [],
                areas: [],
                cost: [],
                uses: { value: null, max: "", recovery: null, consumeOnSuccess: false },
                damage: {
                    main: null,
                    resources: {}
                },
                target: { type: "any", amount: null },
                effects: [],
                roll: {
                    type: null,
                    trait: null,
                    difficulty: null,
                    bonus: null,
                    advState: "neutral",
                    diceRolling: {
                        multiplier: "prof",
                        flatMultiplier: 1,
                        dice: "d6",
                        compare: null,
                        treshold: null
                    },
                    useDefault: false
                },
                save: {
                    trait: trait.toLowerCase(),
                    difficulty: null,
                    damageMod: "none"
                },
                name: `${trait} Reaction Roll`,
                range: ""
            };
        }
    }

    // Detect "make an attack" / "make a standard attack" / "make an attack roll"
    if (/make\s+(an?\s+)?(standard\s+)?attack(\s+roll)?/i.test(description)) {
        const actionId = foundry.utils.randomID(16);
        detectedActions[actionId] = {
            type: "attack",
            _id: actionId,
            systemPath: "actions",
            baseAction: false,
            description: "",
            chatDisplay: true,
            originItem: { type: "itemCollection" },
            actionType: "action",
            triggers: [],
            areas: [],
            cost: [],
            uses: { value: null, max: "", recovery: null, consumeOnSuccess: false },
            damage: {
                main: null,
                resources: {}
            },
            target: { type: "any", amount: null },
            effects: [],
            roll: {
                type: "attack",
                trait: null,
                difficulty: null,
                bonus: null,
                advState: "neutral",
                diceRolling: {
                    multiplier: "prof",
                    flatMultiplier: 1,
                    dice: "d6",
                    compare: null,
                    treshold: null
                },
                useDefault: false
            },
            save: {
                trait: null,
                difficulty: null,
                damageMod: "none"
            },
            name: "Attack",
            range: ""
        };
    }

    // Detect damage per occurrence: a formula only counts when it is directly followed by
    // "[direct] [physical|magic] damage", and type/direct come from that same phrase. Dice elsewhere
    // in the text ("mark 1d4 Stress", "to 1d6 targets") are not damage.
    // Flat values ("12 direct magic damage") require an explicit type, because untyped numbers
    // before "damage" are usually thresholds ("for every 6 damage a PC deals").
    // "phy"/"mag" are accepted because the formatting prompt in the Instructions journal asks for them.
    const damageRegex = /(?:\[\[\/r\s+)?(\d+d\d+(?:\s*[+-]\s*\d+)?)(?:\]\])?\s+(direct\s+)?(?:(phy(?:sical)?|mag(?:ic(?:al)?)?)\s+)?damage\b|(?<![\w+\-.])(\d+)\s+(direct\s+)?(phy(?:sical)?|mag(?:ic(?:al)?)?)\s+damage\b/gi;

    for (const match of description.matchAll(damageRegex)) {
        const formula = (match[1] ?? match[4]).replace(/\s+/g, "");
        const isDirect = Boolean(match[2] ?? match[5]);
        const damageType = /^mag/i.test(match[3] ?? match[6] ?? "") ? ["magical"] : ["physical"];

        const actionId = foundry.utils.randomID(16);
        detectedActions[actionId] = {
            type: "damage",
            _id: actionId,
            systemPath: "actions",
            baseAction: false,
            description: "",
            chatDisplay: true,
            originItem: { type: "itemCollection" },
            actionType: "action",
            triggers: [],
            areas: [],
            cost: [],
            uses: { value: null, max: "", recovery: null, consumeOnSuccess: false },
            damage: {
                main: {
                    value: {
                        custom: { enabled: true, formula: formula },
                        multiplier: "flat",
                        flatMultiplier: 1,
                        dice: "d6",
                        bonus: null
                    },
                    applyTo: "hitPoints",
                    type: damageType,
                    base: false,
                    resultBased: false,
                    valueAlt: {
                        multiplier: "flat",
                        flatMultiplier: 1,
                        dice: "d6",
                        bonus: null,
                        custom: { enabled: false, formula: "" }
                    },
                    includeBase: false,
                    direct: isDirect
                },
                resources: {}
            },
            target: { type: "any", amount: null },
            effects: [],
            name: `Damage (${formula})`,
            range: ""
        };
    }

    // Detect "Countdown (6)" / "Countdown (1d8)" / "Countdown (Loop 1d6)" / "Countdown (Decreasing 8)".
    // Progression is left as "custom" (ticked manually): SRD wording for what ticks a countdown
    // is too free-form to map onto the system's progression types reliably.
    const countdownRegex = /Countdown\s*\(\s*(?:(Loop|Increasing|Decreasing)\s+)?(\d+d\d+(?:\s*[+-]\s*\d+)?|\d+)\s*\)/gi;
    const loopingTypes = { loop: "looping", increasing: "increasing", decreasing: "decreasing" };

    for (const match of description.matchAll(countdownRegex)) {
        const actionId = foundry.utils.randomID(16);
        detectedActions[actionId] = {
            type: "countdown",
            _id: actionId,
            systemPath: "actions",
            baseAction: false,
            description: "",
            chatDisplay: true,
            originItem: { type: "itemCollection" },
            actionType: "action",
            triggers: [],
            areas: [],
            cost: [],
            uses: { value: null, max: "", recovery: null, consumeOnSuccess: false },
            countdown: [{
                name: itemName,
                type: "encounter",
                // null defers visibility to the system's "hide new countdowns" setting
                hidden: null,
                ownership: {},
                progress: {
                    looping: loopingTypes[match[1]?.toLowerCase()] ?? "noLooping",
                    type: "custom",
                    start: 1,
                    current: 1,
                    startFormula: match[2].replace(/\s+/g, "")
                }
            }],
            name: "Start Countdown",
            range: ""
        };
    }

    return detectedActions;
}

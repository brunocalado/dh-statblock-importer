/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { MODULE_ID } from "../constants.js";
import { resolveType } from "../helpers.js";

/** One kind of line break, space and dash, whatever the PDF or site the text was copied from used. */
function cleanText(text) {
    return text
        .replace(/\r\n|\r/g, "\n")
        .replace(/[\u00A0\u1680\u180E\u2000-\u200B\u202F\u205F\u3000\uFEFF]/g, " ")
        .replace(/[\u2013\u2014\u2212]/g, "-")
        .replace(/[ \t]+/g, " ")
        .trim();
}

/**
 * Detects and splits multiple statblocks (Actors) based on "Tier X".
 */
export function splitStatblocks(text) {
  text = cleanText(text);
  const separatorMode = game.settings.get(MODULE_ID, "separatorMode") || "blankLine";

  // If using === separator, split by that first
  if (separatorMode === "separator") {
      return text.split(/^===$/m).map(t => t.trim()).filter(t => t.length > 0);
  }

  // Default: detect by Tier line pattern
  const lines = text.split(/\r?\n/);
  // Any single word counts, so a misspelt type still starts its own statblock and gets reported. A
  // homebrew type can have several words, which only the list of types tells apart from other text.
  const types = { ...CONFIG.DH.ACTOR.allAdversaryTypes(), ...CONFIG.DH.ACTOR.environmentTypes };
  const startsStatblock = (line) => {
      const type = line.match(/^Tier\s+\d+\s+(.+)$/i)?.[1];
      return Boolean(type) && (/^\S+(?:\s*\(\d+\/HP\))?$/.test(type) || resolveType(types, type) !== null);
  };
  const tierIndices = [];
  for (let i = 0; i < lines.length; i++) {
    if (startsStatblock(lines[i].trim())) tierIndices.push(i);
  }

  if (tierIndices.length <= 1) return [text];

  const blocks = [];
  for (let i = 0; i < tierIndices.length; i++) {
    const nameLineIndex = tierIndices[i] - 1;
    const startIndex = nameLineIndex >= 0 ? nameLineIndex : tierIndices[i];
    const endIndex = (i + 1 < tierIndices.length) ? tierIndices[i + 1] - 1 : lines.length;
    const blockLines = lines.slice(startIndex, endIndex);
    const blockText = blockLines.join("\n").trim();
    if (blockText.length > 0) blocks.push(blockText);
  }
  return blocks;
}

/**
 * Detects and splits multiple Items based on separator mode.
 */
export function splitSimpleItems(text) {
    text = cleanText(text);
    const separatorMode = game.settings.get(MODULE_ID, "separatorMode") || "blankLine";

    if (separatorMode === "separator") {
        // Split by === separator
        return text.split(/^===$/m).map(t => t.trim()).filter(t => t.length > 0);
    }

    // Default: split by double newlines (one or more empty lines in between text)
    return text.split(/\n\s*\n/).map(t => t.trim()).filter(t => t.length > 0);
}

/** A stat only the first lines of a segment have, right under its name. */
const SEGMENT_STAT = /^(?:Adjacent Segments|Diffi\s*culty|HP|ATK):/i;

/** The most copies of one segment the system links to a Colossus. */
const MAX_SEGMENTS = 10;

/**
 * Cuts a Colossus in its own lines and one block per segment. The names in its "Segments:" line tell where each
 * segment starts, since a segment has no tier line.
 * @param {string[]} lines
 * @returns {{own: string[], segments: {name: string, quantity: number, lines: string[]}[], missing: string[]}}
 *   `own` leaves the "Segments:" line out, a segment's `lines` leave its name out, and `missing` names the
 *   segments with no block
 */
export function splitSegments(lines) {
    const { declared, start, end } = declaredSegments(lines);
    const find = (line) => declared.get(line.replace(/\s*\(\d+\)$/, "").toLowerCase());
    const starts = [];
    for (let i = end; i < lines.length; i++) {
        if (!find(lines[i])) continue;
        // The name alone is not enough: the text of a feature can wrap into a line with the same words
        const next = lines.slice(i + 1, i + 4);
        const stat = next.findIndex(l => SEGMENT_STAT.test(l));
        if (stat !== -1 && !next.slice(0, stat).some(find)) starts.push(i);
    }

    const segments = starts.map((from, i) => ({ ...find(lines[from]), lines: lines.slice(from + 1, starts[i + 1]) }));
    const present = new Set(segments.map(s => s.name));
    return {
        own: [...lines.slice(0, start), ...lines.slice(end, starts[0])],
        segments,
        missing: [...declared.values()].map(s => s.name).filter(name => !present.has(name))
    };
}

/**
 * Reads "Segments: 1 Head, 2 Arm", which can run over several lines; "Arm (2)" and "Arm" are read too.
 * @returns {{declared: Map<string, {name: string, quantity: number}>, start: number, end: number}} `declared` is
 *   by lower case name, and `start` and `end` are the lines the list takes
 */
function declaredSegments(lines) {
    const declared = new Map();
    const start = lines.findIndex(l => /^Segments:/i.test(l));
    if (start === -1) return { declared, start: 0, end: 0 };

    let end = start + 1;
    while (end < lines.length && !lines[end].includes(":") && !/^FEATURES$/i.test(lines[end])) end++;
    for (const entry of lines.slice(start, end).join(" ").replace(/^Segments:/i, "").split(",")) {
        const match = entry.trim().match(/^(?:(\d+)x?\s+)?(.+?)(?:\s*\((\d+)\))?$/i);
        if (!match) continue;
        const [, before, name, after] = match;
        const quantity = parseInt(before ?? after ?? 1, 10);
        if (quantity > MAX_SEGMENTS) {
            throw new Error(`A Colossus can have up to ${MAX_SEGMENTS} of each segment, and "${name}" has ${quantity}.`);
        }
        declared.set(name.toLowerCase(), { name, quantity });
    }
    return { declared, start, end };
}

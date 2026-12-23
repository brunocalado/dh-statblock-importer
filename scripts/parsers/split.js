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

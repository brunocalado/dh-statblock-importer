/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { parseArmor, parseDomainCard, parseFeature, parseSimpleItem, parseWeapon } from "./parsers/items.js";
import { splitSimpleItems, splitStatblocks } from "./parsers/split.js";
import { parseStatblock } from "./parsers/statblock.js";

/**
 * What each import mode reads the pasted text with, and the folder its documents go to.
 * `split` cuts the text in blocks and `parse(block, mode)` reads one of them.
 */
export const MODES = {
    adversary: { documentName: "Actor", folderSetting: "adversaryFolderName", color: "#430047", split: splitStatblocks, parse: parseStatblock },
    environment: { documentName: "Actor", folderSetting: "environmentFolderName", color: "#2a3d00", split: splitStatblocks, parse: parseStatblock },
    loot: { documentName: "Item", folderSetting: "lootFolderName", color: "#5c4600", split: splitSimpleItems, parse: parseSimpleItem },
    consumable: { documentName: "Item", folderSetting: "consumableFolderName", color: "#750027", split: splitSimpleItems, parse: parseSimpleItem },
    weapon: { documentName: "Item", folderSetting: "weaponFolderName", color: "#002b3d", split: splitSimpleItems, parse: parseWeapon },
    armor: { documentName: "Item", folderSetting: "armorFolderName", color: "#3d2b00", split: splitSimpleItems, parse: parseArmor },
    feature: { documentName: "Item", folderSetting: "featureFolderName", color: "#4a3d00", split: splitSimpleItems, parse: parseFeature },
    domainCard: { documentName: "Item", folderSetting: "domainCardFolderName", color: "#1e0047", split: splitSimpleItems, parse: parseDomainCard }
};

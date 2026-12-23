/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

/**
 * Base data for the item types whose parser fills only part of the document.
 */
export const TEMPLATES = {
  weapon: {
    name: "Weapon",
    type: "weapon",
    img: "systems/daggerheart/assets/icons/documents/items/battered-axe.svg",
    system: {
      attribution: {},
      description: "",
      quantity: 1,
      actions: {},
      tier: 1,
      equipped: false,
      secondary: false,
      burden: "oneHanded",
      itemFeatures: {},
      attack: {
        name: "Attack",
        img: "icons/skills/melee/blood-slash-foam-red.webp",
        _id: "templateId",
        baseAction: true,
        chatDisplay: false,
        systemPath: "attack",
        type: "attack",
        range: "melee",
        target: {
          type: "any",
          amount: 1
        },
        roll: {
          trait: "agility",
          type: "attack",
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
        areas: [],
        damage: {
          main: {
            type: ["physical"],
            value: {
              multiplier: "prof",
              dice: "d8",
              flatMultiplier: 1,
              bonus: null,
              custom: {
                enabled: false,
                formula: ""
              }
            },
            applyTo: "hitPoints",
            resultBased: false,
            valueAlt: {
              multiplier: "flat",
              flatMultiplier: 1,
              dice: "d6",
              bonus: null,
              custom: {
                enabled: false,
                formula: ""
              }
            },
            base: false,
            includeBase: false,
            direct: false
          },
          resources: {}
        },
        description: "",
        originItem: {
          type: "itemCollection"
        },
        actionType: "action",
        triggers: [],
        cost: [],
        uses: {
          value: null,
          max: null,
          recovery: null,
          consumeOnSuccess: false
        },
        effects: [],
        save: {
          trait: null,
          difficulty: null,
          damageMod: "none"
        }
      },
      rules: {
        attack: {
          roll: {
            trait: null
          }
        }
      }
    },
    effects: [],
    flags: {}
  },

  consumable: {
    name: "Consumable",
    type: "consumable",
    img: "systems/daggerheart/assets/icons/documents/items/round-potion.svg",
    system: {
      attribution: {},
      description: "",
      quantity: 1,
      actions: {},
      consumeOnUse: true
    },
    effects: [],
    flags: {}
  },

  // Consumes one unit of the item
  consumableActionSpendUse: {
    type: "effect",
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
      key: "quantity",
      value: 1,
      itemId: null,
      step: null,
      consumeOnSuccess: false
    }],
    uses: { value: null, max: "", recovery: null, consumeOnSuccess: false },
    effects: [],
    target: { type: "any", amount: null },
    name: "Spend Use",
    range: ""
  }
};

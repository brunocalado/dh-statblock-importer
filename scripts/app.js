/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { MODULE_ID, INSTRUCTIONS_UUID, INSTRUCTION_PAGES } from "./constants.js";
import { StatblockConfig } from "./config.js";
import { FeatureCodeDialog } from "./code-dialog.js";
import { actorFolder, featureFolder, itemFolder } from "./folders.js";
import { debugLog, defaultImage, errorLog, typeName } from "./helpers.js";
import { MODES } from "./modes.js";
import { extractFeatureFromText } from "./parsers/items.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * Main Importer Application.
 */
export class StatblockImporter extends HandlebarsApplicationMixin(ApplicationV2) {

  /** @override */
  static DEFAULT_OPTIONS = {
    id: MODULE_ID,
    tag: "form",
    window: {
      title: "Daggerheart: Statblock Importer",
      icon: "fas fa-skull",
      resizable: true,
      contentClasses: ["standard-form"]
    },
    position: {
      width: 900,
      height: 600
    },
    actions: {
      parse: StatblockImporter._onParse,
      validate: StatblockImporter._onValidate,
      config: StatblockImporter._onConfig,
      instructions: StatblockImporter._onInstructions,
      plusFeatures: StatblockImporter._onPlusFeatures,
      plusFeaturesHelp: StatblockImporter._onPlusFeaturesHelp,
      codeGenerator: StatblockImporter._onCodeGenerator,
      codeGeneratorHelp: StatblockImporter._onCodeGeneratorHelp
    }
  };

  /** @override */
  static PARTS = {
    form: {
      template: `modules/${MODULE_ID}/templates/importer.hbs`
    }
  };

  /* -------------------------------------------- */
  /* Context & Rendering                         */
  /* -------------------------------------------- */

  async _prepareContext(options) {
      const context = await super._prepareContext(options);
      context.plusFeaturesEnabled = game.settings.get(MODULE_ID, "plusFeaturesEnabled");
      context.codeGeneratorEnabled = game.settings.get(MODULE_ID, "codeGeneratorEnabled");
      return context;
  }

  _onRender(context, options) {
      super._onRender(context, options);

      // Add listener to mode select to show/hide +Features and +Code buttons
      const modeSelect = this.element.querySelector("select[name='importMode']");
      const plusFeaturesContainer = this.element.querySelector(".dh-plus-features-container");
      const codeGeneratorContainer = this.element.querySelector(".dh-code-generator-container");

      if (modeSelect) {
          const updateButtonsVisibility = () => {
              const mode = modeSelect.value;

              // +Features visible for adversary/environment
              if (plusFeaturesContainer) {
                  const showPlusFeatures = (mode === "adversary" || mode === "environment");
                  plusFeaturesContainer.style.display = showPlusFeatures ? "flex" : "";
              }

              // +Code visible for weapon/armor
              if (codeGeneratorContainer) {
                  const showCodeGenerator = (mode === "weapon" || mode === "armor");
                  codeGeneratorContainer.style.display = showCodeGenerator ? "flex" : "";
              }
          };

          // Initial state
          updateButtonsVisibility();

          // Listen for changes
          modeSelect.addEventListener("change", updateButtonsVisibility);
      }
  }

  /* -------------------------------------------- */
  /* Action Handlers                             */
  /* -------------------------------------------- */

  static _onConfig(event, target) {
      new StatblockConfig().render(true);
  }

  /**
   * Open the Instructions journal at one of its pages.
   * @param {string} page A key of INSTRUCTION_PAGES
   */
  static async #openInstructions(page) {
      const journal = await fromUuid(INSTRUCTIONS_UUID);
      journal.sheet.render({ force: true, pageId: INSTRUCTION_PAGES[page] });
  }

  static _onInstructions(event, target) {
      return StatblockImporter.#openInstructions(this.element.querySelector("select[name='importMode']").value);
  }

  static async _onPlusFeatures(event, target) {
      const currentState = game.settings.get(MODULE_ID, "plusFeaturesEnabled");
      const newState = !currentState;
      await game.settings.set(MODULE_ID, "plusFeaturesEnabled", newState);

      // Update button visual state
      const btn = target.closest("button");
      if (btn) {
          btn.classList.toggle("active", newState);
      }
  }

  static _onPlusFeaturesHelp(event, target) {
      return StatblockImporter.#openInstructions("plusFeatures");
  }

  static async _onCodeGenerator(event, target) {
      const currentState = game.settings.get(MODULE_ID, "codeGeneratorEnabled");
      const newState = !currentState;
      await game.settings.set(MODULE_ID, "codeGeneratorEnabled", newState);

      // Update button visual state
      const btn = target.closest("button");
      if (btn) {
          btn.classList.toggle("active", newState);
      }
  }

  static _onCodeGeneratorHelp(event, target) {
      return StatblockImporter.#openInstructions("codeGenerator");
  }

  /** The pasted text and the import mode. */
  #readForm() {
    return {
      text: this.element.querySelector("textarea[name='statblockText']").value.trim(),
      mode: this.element.querySelector("select[name='importMode']").value
    };
  }

  static async _onValidate(event, target) {
    const { text, mode } = this.#readForm();
    const previewBox = this.element.querySelector("#dh-importer-preview");
    if (!text) {
      previewBox.innerHTML = `<p style="color:red">Please paste text to validate.</p>`;
      return;
    }

    const blocks = MODES[mode].split(text);
    const isMultiple = blocks.length > 1;
    let fullHtml = "";

    if (isMultiple) {
      fullHtml += `<div class="dh-preview-item success" style="background:rgba(72,187,72,0.2);padding:8px;margin-bottom:10px;border-radius:4px;"><strong>Batch Mode:</strong> ${blocks.length} items detected</div>`;
    }

    for (let blockIndex = 0; blockIndex < blocks.length; blockIndex++) {
      const block = blocks[blockIndex];
      let result;

      try {
        result = await MODES[mode].parse(block, mode);
      } catch (error) {
        const firstLine = block.split(/\r?\n/)[0] || "Unknown";
        fullHtml += `<div class="dh-preview-item warning"><strong>#${blockIndex + 1} Error:</strong> ${error.message} (${firstLine})</div>`;
        continue;
      }

      // --- HTML Generation for Preview ---
      const defaultImg = result.img || defaultImage(mode, result.system.type);
      fullHtml += `<div class="dh-preview-entry">`;
      
      const labelPrefix = isMultiple ? `#${blockIndex + 1}: ` : "";
      
      fullHtml += `
          <div class="dh-preview-header">
              <img src="${defaultImg}" class="dh-preview-img" data-idx="${blockIndex}" title="Click to change image">
              <div class="dh-preview-name">${labelPrefix}${result.name}</div>
          </div>
      `;

      fullHtml += `<div class="dh-preview-body">`;
      
      const show = (label, value) => {
        if (value !== undefined && value !== null && value !== "") {
          return `<div class="dh-preview-item success"><strong>${label}:</strong> ${value}</div>`;
        }
        return `<div class="dh-preview-item warning"><strong>${label}:</strong> Not Found</div>`;
      };

      if (mode === "weapon") {
          // WEAPON PREVIEW
          fullHtml += show("Type", "Weapon");
          fullHtml += show("Tier", result.system.tier);
          fullHtml += show("Trait", result.system.attack.roll.trait);
          fullHtml += show("Range", result.system.attack.range);

          const part = result.system.attack.damage.main;
          if (part) {
              const dmgStr = `${part.value.flatMultiplier > 1 ? part.value.flatMultiplier : ""}${part.value.dice}${part.value.bonus ? (part.value.bonus > 0 ? "+"+part.value.bonus : part.value.bonus) : ""} ${part.type.join("/")}`;
              fullHtml += show("Damage", dmgStr);
          }

          fullHtml += show("Burden", result.system.burden);

          // Show combined description (Feature + Desc)
          const descPreview = result.system.description.length > 100 ? result.system.description.substring(0, 100) + "..." : result.system.description;
          fullHtml += `<div class="dh-preview-item success"><strong>Full Description:</strong><br><em style="font-size:0.9em">${descPreview}</em></div>`;

      } else if (mode === "armor") {
          // ARMOR PREVIEW
          fullHtml += show("Type", "Armor");
          fullHtml += show("Tier", result.system.tier);
          fullHtml += show("Armor Score", result.system.armor?.max);
          fullHtml += show("Thresholds", `${result.system.baseThresholds?.major || "?"}/${result.system.baseThresholds?.severe || "?"}`);

          if (result.system.description) {
              const descPreview = result.system.description.length > 100 ? result.system.description.substring(0, 100) + "..." : result.system.description;
              fullHtml += `<div class="dh-preview-item success"><strong>Description:</strong><br><em style="font-size:0.9em">${descPreview}</em></div>`;
          }

      } else if (mode === "feature") {
          // FEATURE PREVIEW
          fullHtml += show("Type", "Feature");
          const formLabel = result.system.featureForm ? (result.system.featureForm.charAt(0).toUpperCase() + result.system.featureForm.slice(1)) : "Passive";
          fullHtml += show("Action Type", formLabel);

          if (result.system.description) {
              const descPreview = result.system.description.length > 100 ? result.system.description.substring(0, 100) + "..." : result.system.description;
              fullHtml += `<div class="dh-preview-item success"><strong>Description:</strong><br><em style="font-size:0.9em">${descPreview}</em></div>`;
          }

      } else if (mode === "domainCard") {
          // DOMAIN CARD PREVIEW
          fullHtml += show("Type", "Domain Card");
          fullHtml += show("Domain", result.system.domain);
          fullHtml += show("Card Type", result.system.type);
          fullHtml += show("Level", result.system.level);
          fullHtml += show("Recall Cost", result.system.recallCost);

          if (result.system.description) {
              const descPreview = result.system.description.length > 100 ? result.system.description.substring(0, 100) + "..." : result.system.description;
              fullHtml += `<div class="dh-preview-item success"><strong>Description:</strong><br><em style="font-size:0.9em">${descPreview}</em></div>`;
          }
      
      } else if (mode === "loot" || mode === "consumable") {
          // SIMPLE ITEM PREVIEW
          fullHtml += show("Type", result.type);
          fullHtml += `<div class="dh-preview-item success"><strong>Description:</strong><br><em style="font-size:0.9em">${result.system.description}</em></div>`;
      } else {
          // ACTOR PREVIEW
          const data = result.system;
          const isEnvironment = mode === "environment";

          fullHtml += show("Actor Type", isEnvironment ? "Environment" : "Adversary");
          fullHtml += show("Tier", data.tier);
          fullHtml += show("Type", data.type && typeName(data.type));
          if (data.type === "horde") fullHtml += show("Horde HP", data.typeData?.hordeHP);
          fullHtml += show("Difficulty", data.difficulty);

          if (!isEnvironment) {
             // ADVERSARY SPECIFIC FIELDS
             fullHtml += show("HP", data.resources?.hitPoints?.max);
             fullHtml += show("Stress", data.resources?.stress?.max);

             // Damage Thresholds
             const thresholds = data.damageThresholds;
             const threshStr = !thresholds ? null
                 : (thresholds.major || thresholds.severe)
                     ? `${thresholds.major || "None"}/${thresholds.severe || "None"}`
                     : "None";
             fullHtml += show("Thresholds", threshStr);

             // Attack details - separate fields
             fullHtml += show("Attack", data.attack?.name);
             fullHtml += show("Range", data.attack?.range);
             fullHtml += show("ATK Bonus", data.attack?.roll?.bonus);

             // Damage - dice and type separate
             let dmgDice = null;
             let dmgType = null;
             const part = data.attack?.damage?.main;
             if (part) {
                 const dmgVal = part.value;
                 if (dmgVal.custom?.enabled) {
                     dmgDice = dmgVal.custom.formula;
                 } else if (dmgVal.dice) {
                     dmgDice = `${dmgVal.flatMultiplier > 1 ? dmgVal.flatMultiplier : ""}${dmgVal.dice}${dmgVal.bonus ? (dmgVal.bonus > 0 ? "+"+dmgVal.bonus : dmgVal.bonus) : ""}`;
                 }
                 if (part.type?.length > 0) dmgType = part.type.join("/");
             }
             fullHtml += show("Damage", dmgDice);
             fullHtml += show("Damage Type", dmgType);
             if (data.type === "horde") fullHtml += show("Horde Damage", data.typeData?.hordeDamage);

             // Experiences
             const expEntries = Object.values(data.experiences || {});
             const expStr = expEntries.length > 0
                 ? expEntries.map(e => `${e.name} ${e.value >= 0 ? "+"+e.value : e.value}`).join(", ")
                 : null;
             fullHtml += show("Experience", expStr);

             // Motives & Tactics
             const motivesPreview = data.motivesAndTactics
                 ? (data.motivesAndTactics.length > 80 ? data.motivesAndTactics.substring(0, 80) + "..." : data.motivesAndTactics)
                 : null;
             fullHtml += show("Motives", motivesPreview);

             // Most adversaries have no tag, so a missing one is not worth a warning
             const tags = Object.values(data.tags);
             if (tags.length > 0) fullHtml += show("Tags", tags.map(t => t.label).join(", "));
          } else {
             // ENVIRONMENT SPECIFIC FIELDS
             const impulsesPreview = data.impulses
                 ? (data.impulses.length > 80 ? data.impulses.substring(0, 80) + "..." : data.impulses)
                 : null;
             fullHtml += show("Impulses", impulsesPreview);

             // Potential Adversaries - show each actor with (Compendium) or (New), same style as features
             const potAdvPreview = result.potentialAdversaries;
             if (potAdvPreview.length > 0) {
                 // Group by label for display
                 const byLabel = {};
                 for (const item of potAdvPreview) {
                     if (!byLabel[item.label]) byLabel[item.label] = [];
                     byLabel[item.label].push(item);
                 }
                 fullHtml += `<div class="dh-preview-item success"><strong>Potential Adversaries (${potAdvPreview.length}):</strong></div>`;
                 for (const [label, actors] of Object.entries(byLabel)) {
                     fullHtml += `<div class="dh-preview-subitem" style="font-weight:bold; margin-top:4px;">— ${label}:</div>`;
                     for (const actor of actors) {
                         const sourceTag = actor.found
                             ? '<span style="color:#48bb48">(Compendium)</span>'
                             : '<span style="color:#ffaa00">(New)</span>';
                         fullHtml += `<div class="dh-preview-subitem">• ${actor.name} ${sourceTag}</div>`;
                     }
                 }
             } else if (data.notes) {
                 fullHtml += show("Potential Adversaries", data.notes);
             }
          }

          // Description (both types)
          const descPreview = data.description
              ? (data.description.length > 100 ? data.description.substring(0, 100) + "..." : data.description)
              : null;
          fullHtml += show("Description", descPreview);

          // Features - one per line with source indicator
          if (result.items?.length > 0) {
              fullHtml += `<div class="dh-preview-item success"><strong>Features (${result.items.length}):</strong></div>`;
              for (const { data: item, fromCompendium } of result.items) {
                  const sourceTag = fromCompendium ? '<span style="color:#48bb48">(Compendium)</span>' : '<span style="color:#ffaa00">(New)</span>';
                  fullHtml += `<div class="dh-preview-subitem">• ${item.name} ${sourceTag}</div>`;
              }
          } else {
              fullHtml += show("Features", null);
          }
      }

      fullHtml += `</div></div>`; 
    }

    previewBox.innerHTML = fullHtml;

    const images = previewBox.querySelectorAll(".dh-preview-img");
    images.forEach(img => {
        img.addEventListener("click", ev => {
            const FilePickerClass = foundry.applications.apps.FilePicker.implementation ?? foundry.applications.apps.FilePicker;
            const fp = new FilePickerClass({
                type: "image",
                current: img.getAttribute("src"),
                callback: (path) => {
                    img.src = path;
                    img.style.borderColor = "#9cff2e";
                }
            });
            fp.render(true);
        });
    });
  }

  static async _onParse(event, target) {
    const { text, mode } = this.#readForm();
    if (!text) {
      ui.notifications.warn("Please paste some text first.");
      return;
    }

    const { documentName, split, parse } = MODES[mode];
    const blocks = split(text);
    debugLog(`Starting import of ${blocks.length} objects (${mode})`);
    const progress = blocks.length > 1
      ? ui.notifications.info(`Importing... (0/${blocks.length})`, { progress: true })
      : null;

    const created = [];
    const results = [];
    let failed = 0;
    for (const [i, block] of blocks.entries()) {
      progress?.update({ pct: (i + 1) / blocks.length, message: `Importing... (${i + 1}/${blocks.length})` });
      try {
        const result = await parse(block, mode);
        const chosenImg = this.element.querySelector(`.dh-preview-img[data-idx="${i}"]`)?.getAttribute("src");
        const doc = documentName === "Actor"
          ? await StatblockImporter.#createActor(mode, result, chosenImg)
          : await StatblockImporter.#createItem(mode, result, chosenImg);
        if (doc) created.push(doc);
        results.push(result);
      } catch (error) {
        failed++;
        errorLog(`Failed to import block ${i + 1}`, error);
      }
    }

    if (documentName === "Actor" && game.settings.get(MODULE_ID, "plusFeaturesEnabled")) {
      progress?.update({ pct: 0.95, message: "Creating features..." });
      await StatblockImporter.#createFeatures(mode, results);
    }
    progress?.update({ pct: 1, message: "Import complete!" });

    if (created.length > 0 && blocks.length > 1) ui.notifications.info(`Imported ${created.length} objects.`);
    if (created.length === 1 && blocks.length === 1) created[0].sheet.render({ force: true });

    if (game.settings.get(MODULE_ID, "codeGeneratorEnabled")) {
      const features = results.map(r => extractFeatureFromText(r.featureText)).filter(Boolean).map(f => ({ mode, ...f }));
      if (features.length > 0) new FeatureCodeDialog({ features }).render({ force: true });
    }

    if (failed > 0) ui.notifications.warn(`Failed to import ${failed} items. Check console.`);
  }

  static async #createItem(mode, { name, type, system, img }, chosenImg) {
    const folder = await itemFolder(mode);
    return Item.implementation.create({ name, type, system, img: chosenImg || img, folder: folder.id });
  }

  static async #createActor(mode, { name, system, items }, chosenImg) {
    const img = chosenImg || defaultImage(mode, system.type);
    if (game.settings.get(MODULE_ID, "featureIconSource") === "portrait") {
      const overrideCompendium = game.settings.get(MODULE_ID, "featureIconOverrideCompendium");
      for (const { data, fromCompendium } of items) {
        if (!fromCompendium || overrideCompendium) data.img = img;
      }
    }
    const folder = await actorFolder(mode, system);
    return Actor.implementation.create({ name, type: mode, system, items: items.map(i => i.data), img, folder: folder.id });
  }

  /**
   * +Features: also creates the pasted features of the imported actors as items of their own.
   * @param {string} mode
   * @param {object[]} results - What the parser returned for each imported actor
   */
  static async #createFeatures(mode, results) {
    const features = [];
    try {
      for (const { system: { type }, items } of results) {
        for (const { data, fromCompendium } of items) {
          // The horde feature only works embedded in its horde actor (flag + effect reading typeData)
          const isHorde = data.flags?.[CONFIG.DH.id]?.[CONFIG.DH.FLAGS.actorFlags.hordeFeature];
          if (fromCompendium || isHorde) continue;
          const folder = await featureFolder(mode, type, data.system.featureForm);
          features.push({ name: data.name, type: data.type, system: data.system, img: data.img, folder: folder.id });
        }
      }
      // The system's override reads the operation, so leaving it out throws
      await Item.implementation.createDocuments(features, {});
      debugLog(`+Features: Batch created ${features.length} features`);
    } catch (error) {
      errorLog("+Features: Batch creation failed", error);
      ui.notifications.error("Failed to create features in batch. Check console.");
    }
  }
}

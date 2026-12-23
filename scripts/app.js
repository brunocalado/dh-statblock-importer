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
import { debugLog, defaultImage, errorLog } from "./helpers.js";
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
      pickImage: StatblockImporter._onPickImage,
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

  /** The blocks the preview shows, in its order. */
  #previewed = [];

  /** The image chosen for each block, by its text: the text may be edited between Validate and Create. */
  #images = new Map();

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
    const { split, parse, preview } = MODES[mode];
    this.#previewed = text ? split(text) : [];

    const entries = [];
    for (const [i, block] of this.#previewed.entries()) {
      const entry = { number: i + 1 };
      entries.push(entry);
      try {
        const result = await parse(block, mode);
        const chosen = this.#images.get(block);
        Object.assign(entry, {
          name: result.name,
          chosen,
          img: chosen ?? result.img ?? defaultImage(mode, result.system.type),
          rows: preview(result)
        });
      } catch (error) {
        Object.assign(entry, { error: error.message, firstLine: block.split(/\r?\n/)[0] });
      }
    }
    // The template escapes the pasted text
    this.element.querySelector("#dh-importer-preview").innerHTML = await foundry.applications.handlebars.renderTemplate(
      `modules/${MODULE_ID}/templates/preview.hbs`, { entries, batch: entries.length > 1 });
  }

  /** Choose the image of one previewed block. */
  static _onPickImage(event, target) {
    const block = this.#previewed[target.dataset.idx];
    const FilePickerClass = foundry.applications.apps.FilePicker.implementation ?? foundry.applications.apps.FilePicker;
    new FilePickerClass({
      type: "image",
      current: target.getAttribute("src"),
      callback: path => {
        this.#images.set(block, path);
        target.src = path;
        target.classList.add("chosen");
      }
    }).render({ force: true });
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
        const chosenImg = this.#images.get(block);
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

  static async #createActor(mode, result, chosenImg) {
    const img = chosenImg || defaultImage(mode, result.system.type);
    const folder = await actorFolder(mode, result);
    if (result.segments) return StatblockImporter.#createColossus(mode, result, img, folder);
    return Actor.implementation.create(StatblockImporter.#actorData(mode, result, img, folder));
  }

  /**
   * Creates the framework of a Colossus and an actor for each kind of segment.
   * @returns {Promise<Actor>} The framework
   */
  static async #createColossus(mode, framework, img, folder) {
    // The framework links its segments by uuid, so their ids are chosen here
    const parts = framework.segments.map(segment => ({
      ...StatblockImporter.#actorData(mode, segment, img, folder), _id: foundry.utils.randomID()
    }));
    framework.system.typeData.parts = parts.map(({ _id }, i) => ({
      uuid: `Actor.${_id}`, quantity: framework.segments[i].quantity
    }));
    // createDocuments skips the invalid ones and creates the rest, while the constructor throws
    const actors = [...parts, StatblockImporter.#actorData(mode, framework, img, folder)]
      .map(data => new Actor.implementation(data));
    const created = await Actor.implementation.createDocuments(actors, { keepId: true });
    return created.find(actor => actor.system.typeData.role === "framework");
  }

  static #actorData(mode, { name, system, items }, img, folder) {
    if (game.settings.get(MODULE_ID, "featureIconSource") === "portrait") {
      const overrideCompendium = game.settings.get(MODULE_ID, "featureIconOverrideCompendium");
      for (const { data, fromCompendium } of items) {
        if (!fromCompendium || overrideCompendium) data.img = img;
      }
    }
    return { name, type: mode, system, items: items.map(i => i.data), img, folder: folder.id };
  }

  /**
   * +Features: also creates the pasted features of the imported actors as items of their own.
   * @param {string} mode
   * @param {object[]} results - What the parser returned for each imported actor
   */
  static async #createFeatures(mode, results) {
    const features = [];
    try {
      for (const { system: { type }, items } of results.flatMap(r => [r, ...r.segments ?? []])) {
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

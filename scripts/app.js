/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { MODULE_ID, FEATURE_ICON_DEFAULTS } from "./constants.js";
import { StatblockConfig } from "./config.js";
import { TEMPLATES } from "./templates.js";
import { FeatureCodeDialog } from "./code-dialog.js";
import { TextNormalizer } from "./utils/text-normalizer.js";
import { resolveType, typeName } from "./helpers.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * Main Importer Application.
 */
export class StatblockImporter extends HandlebarsApplicationMixin(ApplicationV2) {

  /** Folder Colors based on Adversary Type */
  static TYPE_COLORS = {
      "Bruiser": "#4a0404",      // Deep Blood Red
      "Horde": "#0f3d0f",        // Dark Forest Green
      "Leader": "#5c4905",       // Dark Bronze/Brown
      "Minion": "#2f3f4f",       // Dark Slate
      "Ranged": "#002366",       // Navy Blue
      "Skulk": "#1a0033",        // Deep Indigo/Black
      "Social": "#660033",       // Deep Maroon/Pink
      "Solo": "#000000",         // Black
      "Standard": "#3b1e08",     // Dark Chocolate
      "Support": "#004d40",      // Deep Teal
      "Unknown": "#333333"       // Dark Gray
  };

  /** Folder Colors based on Environment Type */
  static ENVIRONMENT_TYPE_COLORS = {
      "Event": "#4a0404",        // Deep Blood Red
      "Traversal": "#0f3d0f",    // Dark Forest Green
      "Exploration": "#5c4905",  // Dark Bronze/Brown
      "Social": "#002366",       // Navy Blue
      "Unknown": "#333333"       // Dark Gray
  };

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
  /* Initialization Helper                       */
  /* -------------------------------------------- */

  static registerSettings() {
      // Feature Packs
      if (!game.settings.settings.has(`${MODULE_ID}.selectedCompendiums`)) {
          game.settings.register(MODULE_ID, "selectedCompendiums", {
              name: "Selected Feature Compendiums",
              scope: "client",
              config: false,
              type: Array,
              default: [`${MODULE_ID}.all-features`]
          });
      }

      // Actor Packs
      if (!game.settings.settings.has(`${MODULE_ID}.selectedActorCompendiums`)) {
          game.settings.register(MODULE_ID, "selectedActorCompendiums", {
              name: "Selected Actor Compendiums",
              scope: "client",
              config: false,
              type: Array,
              default: ["daggerheart.adversaries"]
          });
      }

      // Initialization Flag
      if (!game.settings.settings.has(`${MODULE_ID}.configInitialized`)) {
          game.settings.register(MODULE_ID, "configInitialized", {
              name: "Config Initialized",
              scope: "client",
              config: false,
              type: Boolean,
              default: false
          });
      }

      // Folder Names (Actors)
      if (!game.settings.settings.has(`${MODULE_ID}.adversaryFolderName`)) {
          game.settings.register(MODULE_ID, "adversaryFolderName", {
              name: "Adversary Folder Name",
              scope: "world",
              config: false,
              type: String,
              default: "💀 Imported Adversaries"
          });
      }

      if (!game.settings.settings.has(`${MODULE_ID}.environmentFolderName`)) {
          game.settings.register(MODULE_ID, "environmentFolderName", {
              name: "Environment Folder Name",
              scope: "world",
              config: false,
              type: String,
              default: "🏰 Imported Environments"
          });
      }

      // Folder Names (Items)
      if (!game.settings.settings.has(`${MODULE_ID}.lootFolderName`)) {
          game.settings.register(MODULE_ID, "lootFolderName", {
              name: "Loot Folder Name",
              scope: "world",
              config: false,
              type: String,
              default: "👑 Imported Loot"
          });
      }

      if (!game.settings.settings.has(`${MODULE_ID}.consumableFolderName`)) {
          game.settings.register(MODULE_ID, "consumableFolderName", {
              name: "Consumable Folder Name",
              scope: "world",
              config: false,
              type: String,
              default: "🧪 Imported Consumables"
          });
      }

      if (!game.settings.settings.has(`${MODULE_ID}.weaponFolderName`)) {
          game.settings.register(MODULE_ID, "weaponFolderName", {
              name: "Weapon Folder Name",
              scope: "world",
              config: false,
              type: String,
              default: "⚔️ Imported Weapons"
          });
      }

      if (!game.settings.settings.has(`${MODULE_ID}.armorFolderName`)) {
          game.settings.register(MODULE_ID, "armorFolderName", {
              name: "Armor Folder Name",
              scope: "world",
              config: false,
              type: String,
              default: "🛡️ Imported Armors"
          });
      }

      if (!game.settings.settings.has(`${MODULE_ID}.featureFolderName`)) {
          game.settings.register(MODULE_ID, "featureFolderName", {
              name: "Feature Folder Name",
              scope: "world",
              config: false,
              type: String,
              default: "✨ Imported Features"
          });
      }

      if (!game.settings.settings.has(`${MODULE_ID}.domainCardFolderName`)) {
          game.settings.register(MODULE_ID, "domainCardFolderName", {
              name: "Domain Card Folder Name",
              scope: "world",
              config: false,
              type: String,
              default: "📜 Imported Domain Cards"
          });
      }

      // Separator Mode (blankLine or separator)
      if (!game.settings.settings.has(`${MODULE_ID}.separatorMode`)) {
          game.settings.register(MODULE_ID, "separatorMode", {
              name: "Separator Mode",
              scope: "world",
              config: false,
              type: String,
              default: "blankLine"
          });
      }

      // Debug Mode — config: true so Foundry renders it natively in Module Settings
      if (!game.settings.settings.has(`${MODULE_ID}.debugMode`)) {
          game.settings.register(MODULE_ID, "debugMode", {
              name: "Debug Mode",
              hint: "When enabled, logs import details to the browser console (F12).",
              scope: "client",
              config: true,
              type: Boolean,
              default: false
          });
      }

      // +Features Toggle State
      if (!game.settings.settings.has(`${MODULE_ID}.plusFeaturesEnabled`)) {
          game.settings.register(MODULE_ID, "plusFeaturesEnabled", {
              name: "+Features Enabled",
              scope: "client",
              config: false,
              type: Boolean,
              default: false
          });
      }

      // +Code Generator Toggle State
      if (!game.settings.settings.has(`${MODULE_ID}.codeGeneratorEnabled`)) {
          game.settings.register(MODULE_ID, "codeGeneratorEnabled", {
              name: "+Code Generator Enabled",
              scope: "client",
              config: false,
              type: Boolean,
              default: false
          });
      }

      // Feature icons per featureForm (passive/action/reaction)
      if (!game.settings.settings.has(`${MODULE_ID}.featureIcons`)) {
          game.settings.register(MODULE_ID, "featureIcons", {
              name: "Feature Icons",
              scope: "world",
              config: false,
              type: Object,
              default: FEATURE_ICON_DEFAULTS
          });
      }

      // Feature icon source for actor imports: "type" (per featureForm) or "portrait" (actor image)
      if (!game.settings.settings.has(`${MODULE_ID}.featureIconSource`)) {
          game.settings.register(MODULE_ID, "featureIconSource", {
              name: "Feature Icon Source",
              scope: "world",
              config: false,
              type: String,
              default: "type"
          });
      }

      // GM prompts as secret blocks: "auto" (marker + trailing questions in environments), "marker" or "off"
      if (!game.settings.settings.has(`${MODULE_ID}.secretPrompts`)) {
          game.settings.register(MODULE_ID, "secretPrompts", {
              name: "GM Prompts as Secrets",
              scope: "world",
              config: false,
              type: String,
              default: "auto"
          });
      }

      // Also replace the icon of features pulled from compendiums
      if (!game.settings.settings.has(`${MODULE_ID}.featureIconOverrideCompendium`)) {
          game.settings.register(MODULE_ID, "featureIconOverrideCompendium", {
              name: "Override Compendium Feature Icons",
              scope: "world",
              config: false,
              type: Boolean,
              default: true
          });
      }
  }

  /**
   * Log debug messages if debug mode is enabled
   */
  static debugLog(message, data = null) {
      const debugMode = game.settings.get(MODULE_ID, "debugMode");
      if (debugMode) {
          console.log(`DH Importer [DEBUG] | ${message}`);
          if (data !== null) {
              console.log(data);
          }
      }
  }

  /**
   * Log error messages (always logs, but with more detail in debug mode)
   */
  static errorLog(message, error = null, context = null) {
      const debugMode = game.settings.get(MODULE_ID, "debugMode");
      console.error(`DH Importer [ERROR] | ${message}`);
      if (error) {
          console.error(error);
      }
      if (debugMode && context) {
          console.log("DH Importer [DEBUG] | Error Context:");
          console.log(context);
      }
  }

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

  /** Map of import modes to their corresponding journal page UUIDs */
  static INSTRUCTION_PAGES = {
      adversary: "Compendium.dh-statblock-importer.journal.JournalEntry.skE6HClujYrdKfKp.JournalEntryPage.nlrsgNbZXTGn1nts",
      environment: "Compendium.dh-statblock-importer.journal.JournalEntry.skE6HClujYrdKfKp.JournalEntryPage.fAxQ9BhNIrtqrrsp",
      loot: "Compendium.dh-statblock-importer.journal.JournalEntry.skE6HClujYrdKfKp.JournalEntryPage.vlcNkeXV3hQTZclx",
      consumable: "Compendium.dh-statblock-importer.journal.JournalEntry.skE6HClujYrdKfKp.JournalEntryPage.nuyINYV4GIjtC1lF",
      armor: "Compendium.dh-statblock-importer.journal.JournalEntry.skE6HClujYrdKfKp.JournalEntryPage.lvHdUjqE5GMmApWZ",
      weapon: "Compendium.dh-statblock-importer.journal.JournalEntry.skE6HClujYrdKfKp.JournalEntryPage.6v8fr6yfNI4a9OUL",
      feature: "Compendium.dh-statblock-importer.journal.JournalEntry.skE6HClujYrdKfKp.JournalEntryPage.BcLq3PdLENjijqLI",
      domainCard: "Compendium.dh-statblock-importer.journal.JournalEntry.skE6HClujYrdKfKp.JournalEntryPage.VXRK8rb5UBdOOLa2"
  };

  static async _onInstructions(event, target) {
      try {
          // Get current mode from the form
          const formElement = this.element;
          const modeSelect = formElement.querySelector("select[name='importMode']");
          const mode = modeSelect?.value || "adversary";

          // Get the page UUID for this mode
          const pageUuid = StatblockImporter.INSTRUCTION_PAGES[mode];

          if (pageUuid) {
              const page = await fromUuid(pageUuid);
              if (page) {
                  // Open the parent journal entry and navigate to the specific page
                  const journal = page.parent;
                  if (journal) {
                      journal.sheet.render(true, { pageId: page.id });
                  }
              } else {
                  ui.notifications.warn(`Instructions page for "${mode}" not found in Compendium.`);
                  console.warn(`DH Importer | Could not find JournalEntryPage with UUID: ${pageUuid}`);
              }
          } else {
              // Fallback to main journal if mode not found
              const doc = await fromUuid("Compendium.dh-statblock-importer.journal.JournalEntry.skE6HClujYrdKfKp");
              if (doc) {
                  doc.sheet.render(true);
              }
          }
      } catch (err) {
          StatblockImporter.errorLog("Error opening instructions", err);
          ui.notifications.error("Failed to open instructions.");
      }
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

  static async _onPlusFeaturesHelp(event, target) {
      try {
          const doc = await fromUuid("Compendium.dh-statblock-importer.journal.JournalEntry.skE6HClujYrdKfKp.JournalEntryPage.wvgvxX1ksmUL2Ahj");
          if (doc) {
              // Open the parent journal entry and navigate to the page
              const journal = doc.parent;
              if (journal) {
                  journal.sheet.render(true, { pageId: doc.id });
              }
          } else {
              ui.notifications.warn("+Features help page not found in Compendium.");
              console.warn("DH Importer | Could not find JournalEntryPage with UUID: Compendium.dh-statblock-importer.journal.JournalEntry.skE6HClujYrdKfKp.JournalEntryPage.wvgvxX1ksmUL2Ahj");
          }
      } catch (err) {
          StatblockImporter.errorLog("Error opening +Features help", err);
          ui.notifications.error("Failed to open +Features help.");
      }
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

  static async _onCodeGeneratorHelp(event, target) {
      try {
          const doc = await fromUuid("Compendium.dh-statblock-importer.journal.JournalEntry.skE6HClujYrdKfKp.JournalEntryPage.LiVwLebJ7Ih66gBw");
          if (doc) {
              const journal = doc.parent;
              if (journal) {
                  journal.sheet.render(true, { pageId: doc.id });
              }
          } else {
              ui.notifications.warn("+Code help page not found in Compendium.");
              console.warn("DH Importer | Could not find JournalEntryPage with UUID: Compendium.dh-statblock-importer.journal.JournalEntry.skE6HClujYrdKfKp.JournalEntryPage.LiVwLebJ7Ih66gBw");
          }
      } catch (err) {
          StatblockImporter.errorLog("Error opening +Code help", err);
          ui.notifications.error("Failed to open +Code help.");
      }
  }

  /**
   * Icon for a feature item based on its featureForm (passive/action/reaction).
   * @param {string} featureForm
   * @returns {string}
   */
  static getFeatureIcon(featureForm) {
      const icons = game.settings.get(MODULE_ID, "featureIcons");
      // Compendium items may carry a featureForm outside the three known values
      return icons[featureForm] ?? icons.passive;
  }

  /**
   * Choose among compendium features that share the pasted feature's name. The one taken from
   * this same adversary wins; otherwise the one whose text is closest to the pasted text.
   * @param {object[]} candidates Compendium index entries with the same name
   * @param {string} pastedHtml   The pasted feature description
   * @param {string} actorName    Name of the actor being imported
   * @returns {object}
   */
  static pickCompendiumFeature(candidates, pastedHtml, actorName) {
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
   * Pull GM prompts out of a feature description so they can be stored as a secret block.
   * `*text*` marks a prompt explicitly. With autoDetect (environments), the trailing run of
   * questions in the last paragraph is taken instead — every official environment feature
   * ends with its prompt questions, and the italics that set them apart are lost on paste.
   * @param {string} html        Feature description, plain or as <p> paragraphs
   * @param {boolean} autoDetect Whether to detect trailing questions when no marker is present
   * @returns {{html: string, secret: string}}
   */
  static extractSecretPrompt(html, autoDetect) {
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
  static secretBlock(text) {
      if (!text) return "";
      return `<section id="secret-${foundry.utils.randomID()}" class="secret"><p><em>${text}</em></p></section>`;
  }

  /**
   * Helper to determine the default image based on mode and subtype (actorType or item subType).
   * An adversary takes the portrait the GM chose for its homebrew type, if any.
   */
  static _getDefaultImage(mode, subtype = null, type = null) {
      if (mode === "loot") return "icons/containers/chest/chest-reinforced-steel-green.webp";
      if (mode === "consumable") return "icons/consumables/potions/potion-flask-corled-pink-red.webp";
      if (mode === "weapon") return "icons/weapons/swords/sword-guard-flanged-purple.webp";
      if (mode === "armor") return "icons/equipment/chest/breastplate-banded-leather-purple.webp";
      if (mode === "domainCard") {
          if (subtype === "grimoire") return "icons/sundries/books/book-embossed-spiral-purple-white.webp";
          if (subtype === "ability") return "icons/magic/control/silhouette-hold-change-blue.webp";
          if (subtype === "spell") return "icons/sundries/documents/document-symbol-triangle-pink.webp";
          return "icons/sundries/scrolls/scroll-runed-blue.webp";
      }

      if (subtype === "environment") return "icons/environment/wilderness/cave-entrance.webp";

      const typeImg = game.system.settings.homebrew.adversaryTypes[type]?.defaultImage.img;
      // The system fills this field with its own default icon, so that value means "not chosen"
      if (typeImg && typeImg !== CONFIG.Actor.dataModels.adversary.DEFAULT_ICON) return typeImg;
      return `modules/${MODULE_ID}/assets/images/skull.webp`;
  }

  /**
   * Builds a case-insensitive lookup map of valid domain identifiers from
   * native system choices and homebrew world settings.
   * @returns {Object<string, string>} Map of lowercased domain keys/labels to their canonical enum values
   */
  static _buildDomainMap() {
      const domainMap = {};

      // The domain field's choices getter already merges native + homebrew domains
      try {
          const domainField = CONFIG.Item?.dataModels?.domainCard?.schema?.fields?.domain;
          const choices = typeof domainField?.choices === "function"
              ? domainField.choices()
              : domainField?.choices ?? {};
          for (const key of Object.keys(choices)) {
              domainMap[key.toLowerCase()] = key;
          }
      } catch (e) {
          console.warn("dh-statblock-importer | Failed to read domain choices — domain validation may fail.", e);
      }

      return domainMap;
  }

  static async _onValidate(event, target) {
    const formElement = this.element;
    const textarea = formElement.querySelector("textarea[name='statblockText']");
    const modeSelect = formElement.querySelector("select[name='importMode']");
    const previewBox = formElement.querySelector("#dh-importer-preview");

    if (!textarea || !textarea.value.trim()) {
      previewBox.innerHTML = `<p style="color:red">Please paste text to validate.</p>`;
      return;
    }

    const text = textarea.value.trim();
    const mode = modeSelect?.value || "adversary";
    
    // Determine parsing strategy
    let blocks = [];
    let isItemMode = (mode === "loot" || mode === "consumable" || mode === "weapon" || mode === "armor" || mode === "feature" || mode === "domainCard");

    if (isItemMode) {
        blocks = StatblockImporter.splitSimpleItems(text);
    } else {
        blocks = StatblockImporter.splitStatblocks(text);
    }

    const isMultiple = blocks.length > 1;
    let fullHtml = "";

    if (isMultiple) {
      fullHtml += `<div class="dh-preview-item success" style="background:rgba(72,187,72,0.2);padding:8px;margin-bottom:10px;border-radius:4px;"><strong>Batch Mode:</strong> ${blocks.length} items detected</div>`;
    }

    for (let blockIndex = 0; blockIndex < blocks.length; blockIndex++) {
      const block = blocks[blockIndex];
      let result;

      try {
        if (mode === "weapon") {
            result = StatblockImporter.parseWeaponData(block);
        } else if (mode === "armor") {
            result = StatblockImporter.parseArmorData(block);
        } else if (mode === "feature") {
            result = StatblockImporter.parseFeatureData(block);
        } else if (mode === "domainCard") {
            result = StatblockImporter.parseDomainCardData(block);
        } else if (mode === "loot" || mode === "consumable") {
            result = StatblockImporter.parseSimpleItemData(block, mode);
        } else {
            result = await StatblockImporter.parseStatblockData(block, mode);
        }
      } catch (error) {
        const firstLine = block.split(/\r?\n/)[0] || "Unknown";
        fullHtml += `<div class="dh-preview-item warning"><strong>#${blockIndex + 1} Error:</strong> ${error.message} (${firstLine})</div>`;
        continue;
      }

      // --- HTML Generation for Preview ---
      const defaultImg = result.img || StatblockImporter._getDefaultImage(mode, result.actorType, result.systemData?.type);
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
      
      } else if (isItemMode) {
          // SIMPLE ITEM PREVIEW
          fullHtml += show("Type", result.type);
          fullHtml += `<div class="dh-preview-item success"><strong>Description:</strong><br><em style="font-size:0.9em">${result.system.description}</em></div>`;
      } else {
          // ACTOR PREVIEW
          const data = result.systemData;
          const isEnvironment = result.actorType === "environment";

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
                 if (dmgVal.custom?.enabled && dmgVal.custom?.formula) {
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
             const potAdvPreview = data._potentialAdvPreview || [];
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
              for (const item of result.items) {
                  const isCompendium = item.flags?.dhImporter?.isCompendium === true;
                  const sourceTag = isCompendium ? '<span style="color:#48bb48">(Compendium)</span>' : '<span style="color:#ffaa00">(New)</span>';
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
    const formElement = this.element;
    const textarea = formElement.querySelector("textarea[name='statblockText']");
    const modeSelect = formElement.querySelector("select[name='importMode']");
    const previewBox = formElement.querySelector("#dh-importer-preview");

    if (!textarea || !textarea.value.trim()) {
      ui.notifications.warn("Please paste some text first.");
      return;
    }

    const text = textarea.value.trim();
    const mode = modeSelect?.value || "adversary";
    const isItemMode = (mode === "loot" || mode === "consumable" || mode === "weapon" || mode === "armor" || mode === "feature" || mode === "domainCard");

    let blocks = [];
    if (isItemMode) {
        blocks = StatblockImporter.splitSimpleItems(text);
    } else {
        blocks = StatblockImporter.splitStatblocks(text);
    }

    const totalBlocks = blocks.length;
    StatblockImporter.debugLog(`Starting import of ${totalBlocks} objects (${mode})`);

    const createdObjects = [];
    const failedBlocks = [];

    // --- FOLDER SETUP ---
    let targetFolder = null;

    try {
        if (isItemMode) {
            // 1. Find or Create ROOT Item Folder (Fixed Name/Color)
            const rootName = "📦 Imported Items";
            const rootColor = "#052e00";
            
            let rootFolder = game.folders.find(f => f.name === rootName && f.type === "Item");
            if (!rootFolder) {
                rootFolder = await Folder.create({ name: rootName, type: "Item", color: rootColor });
            }

            // 2. Determine Subfolder Settings based on Mode
            let settingKey = "";
            let defaultName = "";
            let color = "#333333";

            if (mode === "loot") {
                settingKey = "lootFolderName";
                defaultName = "👑 Imported Loot";
                color = "#5c4600";
            } else if (mode === "consumable") {
                settingKey = "consumableFolderName";
                defaultName = "🧪 Imported Consumables";
                color = "#750027";
            } else if (mode === "weapon") {
                settingKey = "weaponFolderName";
                defaultName = "⚔️ Imported Weapons";
                color = "#002b3d"; // Deep Blue/Teal
            } else if (mode === "armor") {
                settingKey = "armorFolderName";
                defaultName = "🛡️ Imported Armors";
                color = "#3d2b00"; // Bronze/Brown
            } else if (mode === "feature") {
                settingKey = "featureFolderName";
                defaultName = "✨ Imported Features";
                color = "#4a3d00"; // Gold/Yellow
            } else if (mode === "domainCard") {
                settingKey = "domainCardFolderName";
                defaultName = "📜 Imported Domain Cards";
                color = "#1e0047"; // Indigo/Purple
            }

            const subFolderName = game.settings.get(MODULE_ID,settingKey) || defaultName;
            
            // 3. Find or Create Subfolder (Parent = Root)
            targetFolder = game.folders.find(f => f.name === subFolderName && f.type === "Item" && f.folder?.id === rootFolder.id);
            if (!targetFolder) {
                targetFolder = await Folder.create({ 
                    name: subFolderName, 
                    type: "Item", 
                    color: color,
                    folder: rootFolder.id // Set parent
                });
            }

        } else {
            // Actor Folder Logic (Existing)
            const advName = game.settings.get(MODULE_ID, "adversaryFolderName");
            const envName = game.settings.get(MODULE_ID, "environmentFolderName");
            
            if (mode === "environment") {
                 let f = game.folders.find(f => f.name === envName && f.type === "Actor");
                 if (!f) f = await Folder.create({ name: envName, type: "Actor", color: "#2a3d00" });
                 targetFolder = f;
            } else {
                 let f = game.folders.find(f => f.name === advName && f.type === "Actor");
                 if (!f) f = await Folder.create({ name: advName, type: "Actor", color: "#430047" });
                 targetFolder = f;
            }
        }
    } catch (error) {
        StatblockImporter.errorLog("Failed to create/find folders", error);
        return;
    }

    const progressNotification = (blocks.length > 1)
        ? ui.notifications.info(`Importing... (0/${totalBlocks})`, { progress: true })
        : null;

    // Accumulate features for batch creation (performance optimization)
    const pendingFeatures = [];

    // Accumulate features for +Code generator
    const collectedCodeFeatures = [];
    const codeGeneratorEnabled = game.settings.get(MODULE_ID, "codeGeneratorEnabled");

    for (let i = 0; i < blocks.length; i++) {
        const block = blocks[i];
        if (progressNotification) {
            progressNotification.update({ pct: (i + 1) / totalBlocks, message: `Importing... (${i + 1}/${totalBlocks})` });
        }

        try {
            // Check for Custom Image in DOM
            let finalImg = null;
            if (previewBox) {
                const imgEl = previewBox.querySelector(`.dh-preview-img[data-idx="${i}"]`);
                if (imgEl) finalImg = imgEl.getAttribute("src");
            }

            if (isItemMode) {
                let result;
                if (mode === "weapon") {
                    result = StatblockImporter.parseWeaponData(block);
                } else if (mode === "armor") {
                    result = StatblockImporter.parseArmorData(block);
                } else if (mode === "feature") {
                    result = StatblockImporter.parseFeatureData(block);
                } else if (mode === "domainCard") {
                    result = StatblockImporter.parseDomainCardData(block);
                } else {
                    result = StatblockImporter.parseSimpleItemData(block, mode);
                }

                // +Code: Extract and collect feature if enabled
                if (codeGeneratorEnabled && (mode === "weapon" || mode === "armor") && result._featureText) {
                    const extracted = StatblockImporter.extractFeatureFromText(result._featureText);
                    if (extracted) {
                        collectedCodeFeatures.push({
                            mode: mode,
                            label: extracted.label,
                            description: extracted.description
                        });
                    }
                }

                // Remove internal property before creating item
                delete result._featureText;

                const itemData = {
                    name: result.name,
                    type: result.type,
                    system: result.system,
                    img: finalImg || result.img,
                    folder: targetFolder?.id
                };
                const newItem = await Item.create(itemData);
                if (newItem) createdObjects.push(newItem);

            } else {
                const result = await StatblockImporter.parseStatblockData(block, mode);
                
                let actorFolder = targetFolder;
                if (result.actorType === "environment") {
                    actorFolder = await StatblockImporter._ensureFolderHierarchy(
                        targetFolder,
                        result.systemData.type,
                        result.systemData.tier,
                        StatblockImporter.ENVIRONMENT_TYPE_COLORS
                    );
                } else {
                    actorFolder = await StatblockImporter._ensureFolderHierarchy(
                        targetFolder, 
                        result.systemData.type, 
                        result.systemData.tier,
                        StatblockImporter.TYPE_COLORS
                    );
                }

                // Default if not custom
                const defaultActorImg = StatblockImporter._getDefaultImage(mode, result.actorType, result.systemData.type);

                // Remove preview-only properties before creating actor
                const cleanSystemData = { ...result.systemData };
                delete cleanSystemData._potentialAdvPreview;

                // Determine portrait override for feature icon, if the matching option is active
                const isEnvironment = result.actorType === "environment";
                const usePortrait = game.settings.get(MODULE_ID, "featureIconSource") === "portrait";
                const overrideCompendium = game.settings.get(MODULE_ID, "featureIconOverrideCompendium");
                // Use the actor's actual portrait as the feature icon
                const portraitImg = usePortrait ? (finalImg || defaultActorImg) : null;

                // Apply portrait override to embedded items before actor creation
                if (portraitImg && result.items?.length > 0) {
                    for (const item of result.items) {
                        if (item.flags?.dhImporter?.isCompendium !== true || overrideCompendium) {
                            item.img = portraitImg;
                        }
                    }
                }

                const actorData = {
                    name: result.name,
                    type: result.actorType,
                    system: cleanSystemData,
                    items: result.items,
                    folder: actorFolder?.id,
                    img: finalImg || defaultActorImg
                };

                const newActor = await Actor.create(actorData);
                if (newActor) createdObjects.push(newActor);

                // +Features: Accumulate features for batch creation
                const plusFeaturesEnabled = game.settings.get(MODULE_ID, "plusFeaturesEnabled");
                if (plusFeaturesEnabled && result.items?.length > 0) {
                    const colorMap = isEnvironment ? StatblockImporter.ENVIRONMENT_TYPE_COLORS : StatblockImporter.TYPE_COLORS;

                    for (const featureItem of result.items) {
                        // Skip compendium features (they already exist)
                        if (featureItem.flags?.dhImporter?.isCompendium === true) continue;
                        // The horde feature only works embedded in its horde actor (flag + effect reading typeData)
                        if (featureItem.flags?.[CONFIG.DH.id]?.[CONFIG.DH.FLAGS.actorFlags.hordeFeature]) continue;

                        // Determine feature type (action, reaction, passive)
                        const featureType = featureItem.system?.featureForm || "passive";

                        // Queue feature for batch creation
                        pendingFeatures.push({
                            featureItem,
                            isEnvironment,
                            actorType: result.systemData.type,
                            featureType,
                            colorMap,
                            portraitImg
                        });
                    }
                }
            }

        } catch (error) {
            const firstLine = block.split(/\r?\n/)[0] || "Unknown";
            failedBlocks.push({ index: i + 1, name: firstLine, error: error.message });
            StatblockImporter.errorLog(`Failed to import block ${i + 1}`, error);
        }
    }

    // Batch create all accumulated features
    if (pendingFeatures.length > 0) {
        if (progressNotification) {
            progressNotification.update({ pct: 0.95, message: `Creating ${pendingFeatures.length} features...` });
        }

        try {
            // Cache folders to avoid repeated lookups
            const folderCache = new Map();

            // Prepare all feature data with folder IDs
            const featureDataArray = [];
            for (const pending of pendingFeatures) {
                const { featureItem, isEnvironment, actorType, featureType, colorMap, portraitImg } = pending;

                // Create cache key for folder lookup
                const cacheKey = `${isEnvironment}-${actorType}-${featureType}`;

                // Get or create folder
                let featureFolder = folderCache.get(cacheKey);
                if (!featureFolder) {
                    featureFolder = await StatblockImporter._ensureFeatureFolderHierarchy(
                        isEnvironment,
                        actorType,
                        featureType,
                        colorMap
                    );
                    folderCache.set(cacheKey, featureFolder);
                }

                featureDataArray.push({
                    name: featureItem.name,
                    type: featureItem.type,
                    system: featureItem.system,
                    // Portrait override takes priority; featureItem.img already reflects the icon settings
                    img: portraitImg || featureItem.img,
                    folder: featureFolder?.id
                });
            }

            // Batch create all features at once
            const createdFeatures = await Item.createDocuments(featureDataArray);
            StatblockImporter.debugLog(`+Features: Batch created ${createdFeatures.length} features`);
        } catch (batchError) {
            StatblockImporter.errorLog(`+Features: Batch creation failed`, batchError);
            ui.notifications.error(`Failed to create features in batch. Check console.`);
        }
    }

    if (progressNotification) progressNotification.update({ pct: 1, message: "Import complete!" });

    if (createdObjects.length > 0) {
        if (blocks.length > 1) ui.notifications.info(`Imported ${createdObjects.length} objects.`);
        if (createdObjects.length === 1 && !blocks.length > 1) createdObjects[0].sheet.render(true);
    }

    // +Code: Show feature code dialog if features were collected
    if (collectedCodeFeatures.length > 0 && codeGeneratorEnabled) {
        new FeatureCodeDialog({ features: collectedCodeFeatures }).render(true);
    }

    if (failedBlocks.length > 0) {
        ui.notifications.warn(`Failed to import ${failedBlocks.length} items. Check console.`);
    }
  }

  /**
   * Extracts feature label and description from text if it matches "FeatureName: Description" pattern
   * @param {string} featureText - The text to analyze
   * @returns {Object|null} - {label: string, description: string} or null if no match
   */
  static extractFeatureFromText(featureText) {
      if (!featureText || !featureText.trim()) return null;

      // Regex to detect "Name: Description" pattern
      const featurePattern = /^([^:]+):\s*(.+)$/;
      const match = featureText.match(featurePattern);

      if (!match) return null;

      const label = match[1].trim();
      const description = match[2].trim();

      // Basic validation: label should have at least 2 characters
      if (label.length < 2) return null;

      return { label, description };
  }

  /**
   * Helper to ensure the folder hierarchy (Type -> Tier) exists inside the root folder.
   */
  static async _ensureFolderHierarchy(rootFolder, type, tier, colorMap) {
      const typeKey = type ? typeName(type) : "Unknown";
      const color = colorMap[typeKey] || colorMap["Unknown"] || "#333333";

      let typeFolder = game.folders.find(f => f.name === typeKey && f.type === "Actor" && f.folder?.id === rootFolder.id);
      
      if (!typeFolder) {
          typeFolder = await Folder.create({
              name: typeKey,
              type: "Actor",
              folder: rootFolder.id,
              color: color,
              sorting: "a"
          });
      }

      const tierName = `Tier ${tier}`;
      let tierFolder = game.folders.find(f => f.name === tierName && f.type === "Actor" && f.folder?.id === typeFolder.id);
      
      if (!tierFolder) {
          tierFolder = await Folder.create({
              name: tierName,
              type: "Actor",
              folder: typeFolder.id,
              sorting: "a"
          });
      }

      return tierFolder;
  }

  /**
   * Helper to ensure the folder hierarchy for +Features mode exists.
   * Structure: 📦 Imported Items / ✨ {Adversary|Environment} Features / {ActorType} / {FeatureType}
   * @param {boolean} isEnvironment - Whether this is an environment or adversary
   * @param {string} actorType - The type of the actor (e.g., "bruiser", "leader", "event", "traversal")
   * @param {string} featureType - The type of the feature (e.g., "action", "reaction", "passive")
   * @param {Object} colorMap - The color map to use for folder colors
   * @returns {Folder} - The target folder for the feature
   */
  static async _ensureFeatureFolderHierarchy(isEnvironment, actorType, featureType, colorMap) {
      // 1. Find or Create ROOT Item Folder
      const rootName = "📦 Imported Items";
      const rootColor = "#052e00";

      let rootFolder = game.folders.find(f => f.name === rootName && f.type === "Item");
      if (!rootFolder) {
          rootFolder = await Folder.create({ name: rootName, type: "Item", color: rootColor });
      }

      // 2. Find or Create Category Folder (Adversary Features or Environment Features)
      const categoryName = isEnvironment ? "✨ Environment Features" : "✨ Adversary Features";
      const categoryColor = isEnvironment ? "#0f3d0f" : "#4a3d00";

      let categoryFolder = game.folders.find(f => f.name === categoryName && f.type === "Item" && f.folder?.id === rootFolder.id);
      if (!categoryFolder) {
          categoryFolder = await Folder.create({
              name: categoryName,
              type: "Item",
              folder: rootFolder.id,
              color: categoryColor
          });
      }

      // 3. If no actorType provided, return category folder
      if (!actorType) return categoryFolder;

      // 4. Find or Create Actor Type Folder
      const typeKey = typeName(actorType);
      const typeColor = colorMap[typeKey] || colorMap["Unknown"] || "#333333";

      let typeFolder = game.folders.find(f => f.name === typeKey && f.type === "Item" && f.folder?.id === categoryFolder.id);
      if (!typeFolder) {
          typeFolder = await Folder.create({
              name: typeKey,
              type: "Item",
              folder: categoryFolder.id,
              color: typeColor
          });
      }

      // 5. If no featureType provided, return type folder
      if (!featureType) return typeFolder;

      // 6. Find or Create Feature Type Folder (Action, Reaction, Passive)
      const featureTypeKey = featureType.charAt(0).toUpperCase() + featureType.slice(1).toLowerCase();

      let featureTypeFolder = game.folders.find(f => f.name === featureTypeKey && f.type === "Item" && f.folder?.id === typeFolder.id);
      if (!featureTypeFolder) {
          featureTypeFolder = await Folder.create({
              name: featureTypeKey,
              type: "Item",
              folder: typeFolder.id
          });
      }

      return featureTypeFolder;
  }

  /* -------------------------------------------- */
  /* Splitter Logic                              */
  /* -------------------------------------------- */

  /**
   * Detects and splits multiple statblocks (Actors) based on "Tier X".
   */
  static splitStatblocks(text) {
    text = TextNormalizer.clean(text);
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
  static splitSimpleItems(text) {
      text = TextNormalizer.clean(text);
      const separatorMode = game.settings.get(MODULE_ID, "separatorMode") || "blankLine";

      if (separatorMode === "separator") {
          // Split by === separator
          return text.split(/^===$/m).map(t => t.trim()).filter(t => t.length > 0);
      }

      // Default: split by double newlines (one or more empty lines in between text)
      return text.split(/\n\s*\n/).map(t => t.trim()).filter(t => t.length > 0);
  }

  /* -------------------------------------------- */
  /* Parsing Logic                               */
  /* -------------------------------------------- */

  /**
   * Wraps dice rolls in [[/r ]] format for Foundry inline rolls.
   * Handles formats like: 1d6, 2d8+3, 1d4-1, 3d4 + 8, 3d4+ 8, 3d4 +8
   * @param {string} text - The text to process
   * @returns {string} - Text with dice rolls wrapped in [[/r ]]
   */
  static wrapDiceRolls(text) {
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
   * Detects actions in a description text and returns an actions object.
   * This function is used by features, loot, consumables, weapons, armors, and domain cards.
   * @param {string} description - The description text to analyze
   * @param {string} itemName - Name of the item being built, used to label created countdowns
   * @param {string|null} poolTag - The tag of the token pool the feature draws on. Only an adversary's own feature
   *   has one: the action throws when used by an actor without that tag.
   * @returns {Object} - An object containing detected actions keyed by random IDs
   */
  static detectActionsInDescription(description, itemName, poolTag = null) {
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

  /**
   * Parses feature format:
   * Line 1: Title - ActionType (optional)
   * Line 2+: Description
   *
   * ActionType can be: Action, Reaction, Passive
   * If not specified, defaults to Passive
   */
  static parseFeatureData(text) {
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
      if (lines.length === 0) throw new Error("Empty feature block");

      const firstLine = lines[0];
      let name = firstLine;
      let featureForm = "passive"; // default

      // Check for ActionType: "Name - Action", "Name - Reaction", "Name - Passive"
      const actionMatch = firstLine.match(/^(.+?)\s*[-–—]\s*(Action|Reaction|Passive)$/i);
      if (actionMatch) {
          name = actionMatch[1].trim();
          featureForm = actionMatch[2].toLowerCase();
      }

      const { html: publicDesc, secret } = StatblockImporter.extractSecretPrompt(
          lines.length > 1 ? lines.slice(1).join(" ") : "", false);

      // Wrap dice rolls in [[/r ]] format
      let description = StatblockImporter.wrapDiceRolls(publicDesc);

      const img = StatblockImporter.getFeatureIcon(featureForm);

      // Detect actions in description
      const detectedActions = StatblockImporter.detectActionsInDescription(description, name);

      const result = {
          name,
          type: "feature",
          img,
          system: {
              featureForm: featureForm,
              description: description + StatblockImporter.secretBlock(secret)
          }
      };

      // Add detected actions if any were found
      if (Object.keys(detectedActions).length > 0) {
          result.system.actions = detectedActions;
      }

      return result;
  }

  /**
   * Parses simple item format (Loot/Consumable):
   * Line 1: Title
   * Line 2+: Description
   */
  static parseSimpleItemData(text, type) {
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
      if (lines.length === 0) throw new Error("Empty item block");

      const name = lines[0];
      let description = lines.length > 1 ? lines.slice(1).join(" ") : "";

      // Wrap dice rolls in [[/r ]] format
      description = StatblockImporter.wrapDiceRolls(description);

      const img = StatblockImporter._getDefaultImage(type);

      // Detect actions in description
      const detectedActions = StatblockImporter.detectActionsInDescription(description, name);

      // For consumables, use the template base and always add a "Spend Use" action
      if (type === "consumable") {
          const result = foundry.utils.deepClone(TEMPLATES.consumable);
          result.name = name;
          result.img = img;
          result.system.description = description;

          // Add detected actions
          if (Object.keys(detectedActions).length > 0) {
              result.system.actions = detectedActions;
          }

          // Always add a "Spend Use" action for consumables
          const spendUseId = foundry.utils.randomID(16);
          const spendUseAction = foundry.utils.deepClone(TEMPLATES.consumableActionSpendUse);
          spendUseAction._id = spendUseId;
          result.system.actions[spendUseId] = spendUseAction;

          return result;
      }

      const result = {
          name,
          type,
          img,
          system: {
              description: description
          }
      };

      // Add detected actions if any were found
      if (Object.keys(detectedActions).length > 0) {
          result.system.actions = detectedActions;
      }

      return result;
  }

  /**
   * Parses Domain Card format:
   * Line 1: TITLE
   * Line 2: Level X DOMAIN TYPE
   * Line 3: Recall Cost: Y
   * Line 4+: DESCRIPTION
   */
  static parseDomainCardData(text) {
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
      if (lines.length < 3) throw new Error("Invalid Domain Card format. Needs Title, Level/Domain/Type, and Cost.");

      const name = lines[0];
      const secondLine = lines[1];
      const thirdLine = lines[2];

      // Parse Line 2: Level X DOMAIN TYPE
      // Example: Level 1 Codex Spell
      // Using greedy match for domain to allow spaces if needed, but assuming type is last word
      const typeMatch = secondLine.match(/^Level\s+(\d+)\s+(.+?)\s+(Spell|Ability|Grimoire)$/i);
      if (!typeMatch) {
          throw new Error("Invalid Line 2 format. Expected: 'Level X DOMAIN TYPE'");
      }

      const level = parseInt(typeMatch[1], 10);
      const domainRaw = typeMatch[2].trim();
      const cardType = typeMatch[3].toLowerCase(); // spell, ability, grimoire

      // Resolve domain against native + homebrew choices to satisfy DHItem enum validation
      const domainMap = StatblockImporter._buildDomainMap();
      const domain = domainMap[domainRaw.toLowerCase()];

      if (!domain) {
          throw new Error(
              `Domain "${domainRaw}" is not a valid choice. ` +
              `Check available domains in the system or homebrew settings.`
          );
      }

      // Parse Line 3: Recall Cost: Y
      const costMatch = thirdLine.match(/^Recall\s*Cost:\s*(\d+)$/i);
      if (!costMatch) {
          throw new Error("Invalid Line 3 format. Expected: 'Recall Cost: Y'");
      }
      const recallCost = parseInt(costMatch[1], 10);

      // Description is rest
      let description = lines.length > 3 ? lines.slice(3).join(" ") : "";

      // Wrap dice rolls in [[/r ]] format
      description = StatblockImporter.wrapDiceRolls(description);

      const img = StatblockImporter._getDefaultImage("domainCard", cardType);

      // Detect actions in description
      const detectedActions = StatblockImporter.detectActionsInDescription(description, name);

      const result = {
          name,
          type: "domainCard",
          img,
          system: {
              description: description,
              domain: domain,
              recallCost: recallCost,
              level: level,
              type: cardType
          }
      };

      // Add detected actions if any were found
      if (Object.keys(detectedActions).length > 0) {
          result.system.actions = detectedActions;
      }

      return result;
  }


  /**
   * Parses Weapon format:
   * Line 1: Tier(opt) Name Trait Range Damage Burden Feature(opt)
   * Line 2+: Description
   */
  static parseWeaponData(text) {
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
      if (lines.length === 0) throw new Error("Empty weapon block");

      let firstLine = lines[0];
      const descriptionLines = lines.length > 1 ? lines.slice(1) : [];

      // 1. Extract Tier (optional)
      let tier = 1;
      const tierMatch = firstLine.match(/^Tier\s+(\d+)\s+/i);
      if (tierMatch) {
          tier = parseInt(tierMatch[1], 10);
          firstLine = firstLine.substring(tierMatch[0].length); // Remove Tier X from start
      }

      // 2. Main Regex for: Trait | Range | Damage | Burden
      // We look for this sequence. Everything before is Name. Everything after is Feature.
      const traitRegex = "(Agility|Finesse|Strength|Knowledge|Presence|Instinct)";
      const rangeRegex = "(Melee|Very Close|Close|Far|Very Far)";
      const burdenRegex = "(One-Handed|Two-Handed)";
      const damageRegex = "(\\d*d\\d+(?:[+-]\\d+)?\\s+\\S+)"; // e.g. "d8 phy" or "1d8+3 mag/phy"

      // Composite regex: Trait -space- Range -space- Damage -space- Burden
      const coreRegex = new RegExp(`${traitRegex}\\s+${rangeRegex}\\s+${damageRegex}\\s+${burdenRegex}`, "i");
      
      const match = firstLine.match(coreRegex);

      if (!match) {
          throw new Error("Invalid weapon format. Could not find sequence: Trait Range Damage Burden");
      }

      // Extract parts
      const traitRaw = match[1];
      const rangeRaw = match[2];
      const damageRaw = match[3];
      const burdenRaw = match[4];

      // Name is everything before the match
      const name = firstLine.substring(0, match.index).trim();
      
      // Feature is everything after the match
      const featureText = firstLine.substring(match.index + match[0].length).trim();

      // Combine Description + Feature (description first, feature last)
      let fullDescription = "";
      if (descriptionLines.length > 0) fullDescription += `<p>${descriptionLines.join(" ")}</p>`;
      if (featureText) fullDescription += `<p><strong>${featureText}</strong></p>`;

      // Wrap dice rolls in [[/r ]] format
      fullDescription = StatblockImporter.wrapDiceRolls(fullDescription);

      // --- MAPPINGS ---
      
      // Trait -> Lowercase
      const trait = traitRaw.toLowerCase();

      // Range -> CamelCase
      const rangeMap = {
          "melee": "melee",
          "very close": "veryClose",
          "close": "close",
          "far": "far",
          "very far": "veryFar"
      };
      const range = rangeMap[rangeRaw.toLowerCase()] || "melee";

      // Burden -> CamelCase
      const burden = burdenRaw.toLowerCase() === "one-handed" ? "oneHanded" : "twoHanded";

      // Damage Parsing
      const damageParts = [];
      const dmgParse = damageRaw.match(/^(\d*)d(\d+)([+-]\d+)?\s+(.+)$/);
      
      if (dmgParse) {
          const flatMultStr = dmgParse[1]; // Empty means 1
          const dieSize = `d${dmgParse[2]}`;
          const bonusStr = dmgParse[3]; // +X or -X
          const typeStr = dmgParse[4].toLowerCase(); // phy or phy/mag

          const flatMultiplier = flatMultStr ? parseInt(flatMultStr, 10) : 1;
          const bonus = bonusStr ? parseInt(bonusStr.replace(/\s/g, ""), 10) : null;

          // Parse Types
          const rawTypes = typeStr.split("/");
          const types = [];
          rawTypes.forEach(t => {
              if (t.includes("phy")) types.push("physical");
              if (t.includes("mag")) types.push("magical");
          });

          // Construct JSON Object
          const damagePart = {
              "type": types,
              "value": {
                  "multiplier": "prof", // Default per JSON example, though weapons usually just use flat stats? Sticking to prompt.
                  "dice": dieSize,
                  "flatMultiplier": flatMultiplier,
                  "bonus": bonus,
                  "custom": { "enabled": false, "formula": "" }
              },
              "applyTo": "hitPoints",
              "resultBased": false,
              "valueAlt": { // Default boilerplate
                  "multiplier": "prof",
                  "flatMultiplier": 1,
                  "dice": "d6",
                  "bonus": null,
                  "custom": { "enabled": false, "formula": "" }
              },
              "base": false
          };
          damageParts.push(damagePart);
      }

      // Detect actions in description
      const detectedActions = StatblockImporter.detectActionsInDescription(fullDescription, name);

      // For weapons, remove "Attack" and "Damage" actions (they are redundant with the weapon's base attack)
      for (const [id, action] of Object.entries(detectedActions)) {
          if (action.name === "Attack" || action.name?.startsWith("Damage")) {
              delete detectedActions[id];
          }
      }

      // --- RESULT ---
      // Clone do template base para garantir todos campos obrigatórios
      const result = foundry.utils.deepClone(TEMPLATES.weapon);

      // Override campos parseados
      result.name = name;
      result.img = StatblockImporter._getDefaultImage("weapon");
      result.system.tier = tier;
      result.system.burden = burden;
      result.system.description = fullDescription;

      // Attack overrides
      result.system.attack._id = foundry.utils.randomID();
      result.system.attack.range = range;
      result.system.attack.roll.trait = trait;

      // Damage overrides (se parsing foi bem sucedido)
      if (damageParts.length > 0) {
          const parsed = damageParts[0];
          const dmgPart = result.system.attack.damage.main;
          dmgPart.type = parsed.type;
          dmgPart.value.dice = parsed.value.dice;
          dmgPart.value.flatMultiplier = parsed.value.flatMultiplier;
          dmgPart.value.bonus = parsed.value.bonus;
      }

      // Add detected actions if any were found
      if (Object.keys(detectedActions).length > 0) {
          result.system.actions = detectedActions;
      }

      // Store featureText for +Code generator (will be removed before Item.create)
      result._featureText = featureText;

      return result;
  }

  /**
   * Parses Armor items
   * Format: [Tier X] Name X / Y Z [FeatureName: FeatureDescription]
   * Examples:
   * Improved Gambeson Armor 7 / 16 4 Flexible: +1 to Evasion
   * Tier 2 Improved Chainmail Armor 11 / 24 5 Heavy: −1 to Evasion
   */
  static parseArmorData(text) {
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
      if (lines.length === 0) throw new Error("Empty armor block");

      let firstLine = lines[0];
      const descriptionLines = lines.length > 1 ? lines.slice(1) : [];

      // 1. Extract Tier (optional)
      let tier = 1;
      const tierMatch = firstLine.match(/^Tier\s+(\d+)\s+/i);
      if (tierMatch) {
          tier = parseInt(tierMatch[1], 10);
          firstLine = firstLine.substring(tierMatch[0].length);
      }

      // 2. Main Regex for: Thresholds (X / Y) and Base Score (Z)
      // Pattern: Name ... X / Y Z [Feature]
      const thresholdRegex = /(\d+)\s*\/\s*(\d+)\s+(\d+)(?:\s+(.*))?$/;
      const match = firstLine.match(thresholdRegex);

      if (!match) {
          throw new Error("Invalid armor format. Could not find: Thresholds (X/Y) and Base Score");
      }

      const major = parseInt(match[1], 10);
      const severe = parseInt(match[2], 10);
      const baseScore = parseInt(match[3], 10);
      const featureText = match[4]?.trim() || "";

      // Name is everything before the thresholds
      const name = firstLine.substring(0, match.index).trim();

      // Build description: Feature (if exists and not "—") + description lines
      let fullDescription = "";

      // Parse feature if it's not empty or just a dash
      if (featureText && featureText !== "—" && featureText !== "-") {
          fullDescription += `<p><strong>${featureText}</strong></p>`;
      }

      if (descriptionLines.length > 0) {
          fullDescription += `<p>${descriptionLines.join(" ")}</p>`;
      }

      // Wrap dice rolls in [[/r ]] format
      fullDescription = StatblockImporter.wrapDiceRolls(fullDescription);

      // Detect actions in description
      const detectedActions = StatblockImporter.detectActionsInDescription(fullDescription, name);

      // --- RESULT ---
      const result = {
          name,
          type: "armor",
          img: StatblockImporter._getDefaultImage("armor"),
          system: {
              tier: tier,
              armor: {
                  current: 0,
                  max: baseScore
              },
              baseThresholds: {
                  major: major,
                  severe: severe
              },
              description: fullDescription
          }
      };

      // Add detected actions if any were found
      if (Object.keys(detectedActions).length > 0) {
          result.system.actions = detectedActions;
      }

      // Store featureText for +Code generator (will be removed before Item.create)
      result._featureText = featureText;

      return result;
  }

  /**
   * Parses complex Actor Statblocks
   */
  /**
   * The tag of the token pool a feature draws on, or null. The book opens those features with "Pool." and
   * names "the Guahalan Pool"; the name alone is not enough, since other text mentions "the GM's Fear Pool".
   * @param {string} description
   * @param {string} actorName - What `@Lookup[@name]` stands for: a pool is often named after its adversary
   * @returns {string|null}
   */
  static poolLabel(description, actorName) {
      if (!/^<p>\s*Pool\./.test(description)) return null;
      return description.replaceAll("@Lookup[@name]", () => actorName)
          .match(/\b[Tt]he\s+(\p{Lu}[\p{L}\d'’-]*(?:\s+\p{Lu}[\p{L}\d'’-]*)*)\s+Pool\b/u)?.[1] ?? null;
  }

  /**
   * The tags the features read or spend tokens from: an action whose cost names a tag the actor lacks
   * throws when used. A compendium feature carries only the key, so its label comes from the provenance
   * recorded when the compendium was built.
   * @param {object[]} items
   * @returns {Object<string, {label: string}>}
   */
  static tagsFromFeatures(items) {
      const tags = {};
      for (const { system, flags } of items) {
          const costs = Object.values(system.actions ?? {}).flatMap(action => action.cost ?? []);
          const keys = [...(system.pools ?? []).map(p => p.tag), ...costs.filter(c => c.isTag).map(c => c.key)];
          for (const key of keys) tags[key] = { label: flags?.importedFrom?.tags?.[key] ?? key.capitalize() };
      }
      return tags;
  }

  static async parseStatblockData(text, forceActorType = null) {
      StatblockImporter.registerSettings();

      const rawLines = text.split(/\r?\n/)
                        .map(l => l.trim())
                        .filter(l => l.length > 0);

      if (rawLines.length === 0) throw new Error("Text content is empty.");

      // --- FEATURE COMPENDIUM SETUP ---
      const selectedFeaturePacks = game.settings.get(MODULE_ID, "selectedCompendiums") || ["dh-statblock-importer.all-features"];
      // Every match per name is kept: features that share a name differ between adversaries
      // (Group Attack deals 1 damage for one and 2 for another), so the name alone cannot pick one.
      const featureIndexMap = new Map();

      for (const packId of selectedFeaturePacks) {
          const pack = game.packs.get(packId);
          if (pack) {
              const index = await pack.getIndex({fields: ["name", "type", "system.description", "flags.importedFrom.adversary"]});
              index.forEach(i => {
                  if (i.type !== "feature") return;
                  const key = i.name.toLowerCase();
                  if (!featureIndexMap.has(key)) featureIndexMap.set(key, []);
                  featureIndexMap.get(key).push(i);
              });
          }
      }

      // --- ADVERSARY COMPENDIUM SETUP ---
      const selectedActorPacks = game.settings.get(MODULE_ID, "selectedActorCompendiums") || ["daggerheart.adversaries"];
      let adversaryIndex = [];

      for (const packId of selectedActorPacks) {
          const pack = game.packs.get(packId);
          if (pack) {
              const index = await pack.getIndex({fields: ["name", "type"]});
              index.forEach(i => adversaryIndex.push(i));
          }
      }

      // --- INITIAL SETUP ---
      const name = rawLines[0];
      let actorType = forceActorType || "adversary"; 

      const escapeRegExp = (string) => string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const nameRegex = new RegExp(escapeRegExp(name), 'gi');
      const replaceNameInText = (txt) => {
          return txt.replace(nameRegex, "@Lookup[@name]");
      };

      const systemData = {};
      const items = []; 
      const rangeMap = { "very close": "veryClose", "close": "close", "far": "far", "melee": "melee", "very far": "veryFar" };

      let featuresIndex = rawLines.findIndex(l => /^FEATURES:?$/i.test(l));
      
      let statBlockLines = featuresIndex !== -1 ? rawLines.slice(0, featuresIndex) : rawLines;
      let featureBlockLines = featuresIndex !== -1 ? rawLines.slice(featuresIndex + 1) : [];

      // --- MULTILINE PARSING ---
      let descriptionBuffer = [];
      let motivesBuffer = [];
      let impulsesBuffer = [];
      let potentialAdvBuffer = [];
      let captureState = "none"; 
      let statSegments = [];
      const tags = {};

      const isStatLine = (line) => {
          if (line.match(/Diffi\s*culty:/i)) return true;
          if (line.match(/HP:/i)) return true;
          if (line.match(/Thresholds:/i)) return true;
          if (line.match(/Stress:/i)) return true;
          if (line.match(/ATK:/i)) return true;
          if (line.match(/Experience:/i)) return true;
          if (line.includes("|")) return true; 
          return false;
      };

      for (let i = 0; i < statBlockLines.length; i++) {
          const line = statBlockLines[i];

          // Tier/Type
          const tierMatch = line.match(/^Tier\s+(\d+)\s+(.+)$/i);
          if (tierMatch) {
              systemData.tier = parseInt(tierMatch[1], 10);
              const rawType = tierMatch[2].trim();

              const types = actorType === "environment" ? CONFIG.DH.ACTOR.environmentTypes : CONFIG.DH.ACTOR.allAdversaryTypes();
              const hordeMatch = actorType === "adversary" && rawType.match(/Horde\s*\((\d+)\/HP\)/i);
              if (hordeMatch) {
                  systemData.type = "horde";
                  // System 2.10 moved horde data into the `typeData` sub-model (was `hordeHp` + `damage.main.valueAlt`).
                  systemData.typeData = { type: "horde", hordeHP: parseInt(hordeMatch[1], 10) };
              } else {
                  systemData.type = resolveType(types, rawType);
              }

              // A Colossus is a framework linked to its segments, which one actor cannot stand for
              if (!systemData.type || systemData.type === "colossus") {
                  const names = Object.keys(types).filter(id => id !== "colossus").map(typeName);
                  throw new Error(`Invalid ${actorType} type: "${rawType}". Valid types are: ${names.join(", ")}`);
              }

              captureState = "description";
              continue;
          }

          // Buffer Start Markers
          const motivesMatch = line.match(/^Motives\s*(?:&|and)\s*Tactics:\s*(.*)$/i);
          if (motivesMatch) {
              captureState = "motives";
              motivesBuffer.push(motivesMatch[1].trim());
              continue;
          }

          if (line.startsWith("Impulses:")) {
              captureState = "impulses";
              impulsesBuffer.push(line.replace("Impulses:", "").trim());
              continue;
          }

          if (line.startsWith("Potential Adversaries:")) {
              captureState = "potential";
              potentialAdvBuffer.push(line.replace("Potential Adversaries:", "").trim());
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

          // Stat Line
          if (isStatLine(line)) {
              const parts = line.split("|").map(p => p.trim()).filter(p => p.length > 0);
              statSegments.push(...parts);
              continue; 
          }

          // Free Text
          if (i > 0 && captureState !== "none") {
              if (captureState === "description") descriptionBuffer.push(line);
              else if (captureState === "motives") motivesBuffer.push(line);
              else if (captureState === "impulses") impulsesBuffer.push(line);
              else if (captureState === "potential") potentialAdvBuffer.push(line);
          }
      }

      // --- DATA STRUCTURING ---
      if (descriptionBuffer.length > 0) systemData.description = descriptionBuffer.join(" ");
      
      if (actorType === "environment") {
          if (impulsesBuffer.length > 0) systemData.impulses = impulsesBuffer.join(" ");
          
          if (potentialAdvBuffer.length > 0) {
              const advText = potentialAdvBuffer.join(" ");
              systemData.notes = advText;

              // Parse the potential adversaries text
              // Supports:
              // Pattern 1: Group1 (Actor1, Actor2), Group2 (Actor3, Actor4)
              // Pattern 2: Actor1, Actor2, Group1 (Actor3, Actor4)
              const groupedActors = {}; // { groupLabel: [actorNames] }
              let ungroupedActors = [];

              // First, extract all groups with parentheses: "GroupName (Actor1, Actor2)"
              const groupRegex = /([^,(]+?)\s*\(([^)]+)\)/g;
              let processedText = advText;
              let match;

              while ((match = groupRegex.exec(advText)) !== null) {
                  const groupLabel = match[1].trim();
                  const actorsList = match[2];
                  const actorNames = actorsList.split(",").map(a => a.trim()).filter(a => a.length > 0);

                  if (!groupedActors[groupLabel]) {
                      groupedActors[groupLabel] = [];
                  }
                  groupedActors[groupLabel].push(...actorNames);

                  // Remove this match from processedText to find ungrouped actors
                  processedText = processedText.replace(match[0], '');
              }

              // Parse remaining text for ungrouped actors (comma-separated)
              processedText = processedText.replace(/,\s*,/g, ',').replace(/^\s*,|,\s*$/g, '').trim();
              if (processedText.length > 0) {
                  ungroupedActors = processedText.split(",").map(a => a.trim()).filter(a => a.length > 0);
              }

              // Look up actors in compendiums and build potentialAdversaries
              const potentialAdversaries = {};
              const previewDetails = []; // For preview: [{name, label, found}]
              let hasFoundActors = false;

              // Process grouped actors
              for (const [groupLabel, actorNames] of Object.entries(groupedActors)) {
                  const foundUuids = [];
                  for (const actorName of actorNames) {
                      const found = adversaryIndex.find(a => a.name.toLowerCase() === actorName.toLowerCase() && a.type === "adversary");
                      if (found) {
                          foundUuids.push(found.uuid);
                          previewDetails.push({ name: actorName, label: groupLabel, found: true });
                      } else {
                          previewDetails.push({ name: actorName, label: groupLabel, found: false });
                      }
                  }

                  if (foundUuids.length > 0) {
                      hasFoundActors = true;
                      const groupId = foundry.utils.randomID();
                      potentialAdversaries[groupId] = {
                          label: groupLabel,
                          adversaries: foundUuids
                      };
                  }
              }

              // Process ungrouped actors under "Adversaries" label
              if (ungroupedActors.length > 0) {
                  const foundUuids = [];
                  for (const actorName of ungroupedActors) {
                      const found = adversaryIndex.find(a => a.name.toLowerCase() === actorName.toLowerCase() && a.type === "adversary");
                      if (found) {
                          foundUuids.push(found.uuid);
                          previewDetails.push({ name: actorName, label: "Adversaries", found: true });
                      } else {
                          previewDetails.push({ name: actorName, label: "Adversaries", found: false });
                      }
                  }

                  if (foundUuids.length > 0) {
                      hasFoundActors = true;
                      const groupId = foundry.utils.randomID();
                      potentialAdversaries[groupId] = {
                          label: "Adversaries",
                          adversaries: foundUuids
                      };
                  }
              }

              // Store preview details for display (not saved to actor)
              systemData._potentialAdvPreview = previewDetails;

              // Only add potentialAdversaries if any actors were found
              if (hasFoundActors) {
                  systemData.potentialAdversaries = potentialAdversaries;
              }
          }
      } else {
          if (motivesBuffer.length > 0) systemData.motivesAndTactics = motivesBuffer.join(" ");
          systemData.resources = { hitPoints: { value: 0 }, stress: { value: 0 } };
          systemData.attack = null;
          systemData.experiences = {};
      }

      // The attack exists once a segment describes it: an adversary may have none, stored as null. The id
      // and path are the ones the system gives its own standard attack; without them the schema's defaults
      // point at an action in `system.actions`, which adversaries do not have.
      const attack = () => systemData.attack ??= {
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

      // --- PROCESS SEGMENTS ---
      for (let segment of statSegments) {
          const difficultyMatch = segment.match(/Diffi\s*culty:\s*(\d+)/i);
          if (difficultyMatch) systemData.difficulty = parseInt(difficultyMatch[1], 10);

          if (actorType === "environment") continue;

          // Statblocks write a missing threshold as "None": "5/None" for an adversary with no Severe
          // threshold, a bare "None" for minions. The system stores a missing threshold as 0.
          const thresholdsMatch = segment.match(/Thresholds:\s*(?:(\d+|none)\s*\/\s*(\d+|none)|none\b)/i);
          if (thresholdsMatch) {
              const threshold = (value) => parseInt(value, 10) || 0;
              systemData.damageThresholds = { major: threshold(thresholdsMatch[1]), severe: threshold(thresholdsMatch[2]) };
          }

          const hpMatch = segment.match(/HP:\s*(\d+)/i);
          if (hpMatch) systemData.resources.hitPoints.max = parseInt(hpMatch[1], 10);

          const stressMatch = segment.match(/Stress:\s*(\d+)/i);
          if (stressMatch) systemData.resources.stress.max = parseInt(stressMatch[1], 10);

          // Since system 2.10.4 the attack bonus is a formula string, so dice bonuses like "+2d4" are valid.
          const atkMatch = segment.match(/^ATK:\s*([+\-\u2013\u2014\u2212]?\s*\d+(?:d\d+)?)/i);
          if (atkMatch) {
              // Drop a leading "+": the system's signedNumber() would otherwise render it as "++2".
              let bonusClean = atkMatch[1].replace(/[\u2013\u2014\u2212]/g, "-").replace(/\s/g, "").replace(/^\+/, "");
              attack().roll.bonus = bonusClean;
          }

          const rangeRegex = /^(.+):\s*(Very Close|Close|Far|Melee|Very Far)$/i;
          const nameRangeMatch = segment.match(rangeRegex);
          if (nameRangeMatch) {
              const pName = nameRangeMatch[1].trim();
              const pRange = nameRangeMatch[2].trim().toLowerCase();
              if (rangeMap[pRange] && !segment.includes("Diffi") && !segment.includes("Tier")) {
                  Object.assign(attack(), { name: pName, range: rangeMap[pRange] });
              }
          }

          const damageDiceRegex = /^(\d*)d(\d+)(?:\s*([+\-]\s*\d+))?\s+(.+)$/i;
          const damageStaticRegex = /^(\d+)\s+(.+)$/i;
          let dmgMatch = segment.match(damageDiceRegex);
          let isStatic = false;

          if (!dmgMatch) { 
              dmgMatch = segment.match(damageStaticRegex); 
              isStatic = !!dmgMatch; 
          }

          if (dmgMatch) {
              const types = [];
              const rawTypeString = isStatic ? dmgMatch[2] : dmgMatch[4];
              const rawTypes = rawTypeString.split("/").map(t => t.trim().toLowerCase());
              if (rawTypes.includes("phy") || rawTypes.includes("physical")) types.push("physical");
              if (rawTypes.includes("mag") || rawTypes.includes("magical")) types.push("magical");

              const damagePart = {
                  value: { custom: { enabled: false, formula: "" }, flatMultiplier: 1, dice: "d6", bonus: null, multiplier: "flat" },
                  type: types, applyTo: "hitPoints", includeBase: false, direct: false
              };

              if (isStatic) {
                  damagePart.value.custom.enabled = true;
                  damagePart.value.custom.formula = dmgMatch[1];
              } else {
                  damagePart.value.flatMultiplier = dmgMatch[1] ? parseInt(dmgMatch[1], 10) : 1;
                  damagePart.value.dice = `d${dmgMatch[2]}`;
                  if (dmgMatch[3]) {
                      const cleanBonus = dmgMatch[3].replace(/\s/g, "");
                      damagePart.value.bonus = parseInt(cleanBonus, 10);
                  }
              }
              if (types.length > 0) attack().damage.main = damagePart;
          }
          
           if (segment.startsWith("Experience:")) {
                const expContent = segment.substring("Experience:".length).trim();
                const expItems = expContent.split(",").map(e => e.trim());
    
                for (let item of expItems) {
                    const expMatch = item.match(/(.+?)\s+([+-]?\d+)$/);
                    if (expMatch) {
                        const expName = expMatch[1].trim();
                        const expValue = parseInt(expMatch[2], 10);
                        const id = foundry.utils.randomID();
                        systemData.experiences[id] = { name: expName, value: expValue, description: "" };
                    }
                }
            }
      }

      // --- FEATURE PARSING ---
      let currentFeature = null;

      const pushCurrentFeature = async () => {
          if (!currentFeature) return;

          const matches = featureIndexMap.get(currentFeature.name.toLowerCase());
          const found = matches && StatblockImporter.pickCompendiumFeature(matches, currentFeature.system.description, name);
          if (found) {
              try {
                  const doc = await fromUuid(found.uuid);
                  if (doc) {
                      const itemData = doc.toObject();
                      foundry.utils.mergeObject(itemData, { flags: { dhImporter: { isCompendium: true } } });
                      if (game.settings.get(MODULE_ID, "featureIconOverrideCompendium")) {
                          itemData.img = StatblockImporter.getFeatureIcon(itemData.system?.featureForm);
                      }
                      items.push(itemData);
                      return;
                  }
              } catch (error) {
                  StatblockImporter.errorLog(`Failed to load compendium feature: ${currentFeature.name}`, error, { uuid: found.uuid });
              }
          }
          
          const { html: publicDesc, secret } = StatblockImporter.extractSecretPrompt(
              currentFeature.system.description, actorType === "environment");
          let finalDesc = publicDesc;
          if (finalDesc.includes("•") || finalDesc.includes("- ")) {
              const lines = finalDesc.split("</p>").map(l => l.replace("<p>", "").trim()).filter(l => l);
              let listBuffer = [];
              let htmlParts = [];
              for (let l of lines) {
                  if (l.startsWith("•") || l.startsWith("- ")) {
                      listBuffer.push(`<li>${l.substring(1).trim()}</li>`);
                  } else {
                      if (listBuffer.length > 0) {
                          htmlParts.push(`<ul>${listBuffer.join("")}</ul>`);
                          listBuffer = [];
                      }
                      htmlParts.push(`<p>${l}</p>`);
                  }
              }
              if (listBuffer.length > 0) htmlParts.push(`<ul>${listBuffer.join("")}</ul>`);
              finalDesc = htmlParts.join("");
          }

          // Wrap dice rolls in [[/r ]] format
          finalDesc = StatblockImporter.wrapDiceRolls(finalDesc);

          currentFeature.system.description = finalDesc + StatblockImporter.secretBlock(secret);

          const pool = actorType === "adversary" ? StatblockImporter.poolLabel(finalDesc, name) : null;
          const poolTag = pool?.slugify();
          if (pool) {
              currentFeature.system.pools = [{ tag: poolTag }];
              tags[poolTag] ??= { label: pool };
          }

          // Detect actions in description and add them to system.actions; the prompt is left out
          const detectedActions = StatblockImporter.detectActionsInDescription(finalDesc, currentFeature.name, poolTag);

          // Add detected actions to feature if any were found
          if (Object.keys(detectedActions).length > 0) {
              currentFeature.system.actions = detectedActions;
          }

          items.push(currentFeature);
      };

      for (const line of featureBlockLines) {
          // Support both formats:
          // "Name - Type: Description" (with colon, description on same line)
          // "Name - Type" (without colon, description on following lines)
          const featureMatch = line.match(/^(.+?)\s*[-–—]\s*(Passive|Action|Reaction)(?::\s*(.*))?$/i);
          if (featureMatch) {
              if (currentFeature) {
                  await pushCurrentFeature();
                  currentFeature = null;
              }

              const featureName = featureMatch[1].trim();
              let featureDesc = (featureMatch[3] || "").trim();
              featureDesc = replaceNameInText(featureDesc);

              currentFeature = {
                  name: featureName,
                  type: "feature",
                  img: StatblockImporter.getFeatureIcon(featureMatch[2].toLowerCase()),
                  system: {
                      featureForm: featureMatch[2].toLowerCase(),
                      description: featureDesc ? `<p>${featureDesc}</p>` : ""
                  },
                  flags: { dhImporter: { isCompendium: false } }
              };
          } else {
              if (currentFeature) {
                  let cleanedLine = replaceNameInText(line);
                  let desc = currentFeature.system.description;

                  if (desc === "") {
                      // First line of description (when format is "Name - Type" without colon)
                      desc = `<p>${cleanedLine}</p>`;
                  } else {
                      // Reopen the last paragraph; replacing the first </p> nested every later line into it
                      desc = desc.replace(/<\/p>$/, "");
                      if (line.trim().startsWith("•") || line.trim().startsWith("- ")) {
                          desc += `</p><p>${cleanedLine}</p>`;
                      } else {
                          desc += " " + cleanedLine + "</p>";
                      }
                  }
                  currentFeature.system.description = desc;
              }
          }
      }
      if (currentFeature) await pushCurrentFeature();

      if (actorType === "adversary") systemData.tags = { ...StatblockImporter.tagsFromFeatures(items), ...tags };

      if (actorType === "adversary" && systemData.type === "horde") {
          systemData.typeData ??= { type: "horde" };

          // System 2.10 drives the horde damage swap from a flagged "Horde" feature whose effect replaces the
          // standard attack damage with `typeData.hordeDamage` at half HP. The system only creates that feature
          // when an existing actor's type changes, so an actor created directly as a horde needs it supplied.
          // Mirrors the feature built in DhpAdversary#_onUpdate and replaces the plain "Horde (XdY)" text feature.
          const hordeIndex = items.findIndex(i => /^Horde\s*(\(.+\))?$/i.test(i.name));
          if (hordeIndex !== -1) {
              const diceMatch = items[hordeIndex].name.match(/^Horde\s*\(\s*(\d+)d(\d+)([+-]\d+)?\s*\)$/i);
              if (diceMatch) systemData.typeData.hordeDamage = `${diceMatch[1]}d${diceMatch[2]}${diceMatch[3] ?? ""}`;
              items.splice(hordeIndex, 1);
          }

          items.push({
              name: "Horde",
              type: "feature",
              img: StatblockImporter.getFeatureIcon("passive"),
              system: {
                  featureForm: "passive",
                  description: "When the @Lookup[@name] have marked half or more of their HP, their standard attack deals @Lookup[@system.typeData.hordeDamage] @Lookup[@system.attackDamageType] damage instead."
              },
              flags: {
                  [CONFIG.DH.id]: { [CONFIG.DH.FLAGS.actorFlags.hordeFeature]: true },
                  dhImporter: { isCompendium: false }
              },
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
          });
      }

      return { name, systemData, items, actorType };
  }
}
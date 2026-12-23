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
import { ENVIRONMENT_TYPE_COLORS, TYPE_COLORS, ensureFeatureFolderHierarchy, ensureFolderHierarchy } from "./folders.js";
import { debugLog, defaultImage, errorLog, typeName } from "./helpers.js";
import { extractFeatureFromText, parseArmor, parseDomainCard, parseFeature, parseSimpleItem, parseWeapon } from "./parsers/items.js";
import { splitSimpleItems, splitStatblocks } from "./parsers/split.js";
import { parseStatblock } from "./parsers/statblock.js";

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
        blocks = splitSimpleItems(text);
    } else {
        blocks = splitStatblocks(text);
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
            result = parseWeapon(block);
        } else if (mode === "armor") {
            result = parseArmor(block);
        } else if (mode === "feature") {
            result = parseFeature(block);
        } else if (mode === "domainCard") {
            result = parseDomainCard(block);
        } else if (mode === "loot" || mode === "consumable") {
            result = parseSimpleItem(block, mode);
        } else {
            result = await parseStatblock(block, mode);
        }
      } catch (error) {
        const firstLine = block.split(/\r?\n/)[0] || "Unknown";
        fullHtml += `<div class="dh-preview-item warning"><strong>#${blockIndex + 1} Error:</strong> ${error.message} (${firstLine})</div>`;
        continue;
      }

      // --- HTML Generation for Preview ---
      const defaultImg = result.img || defaultImage(mode, result.actorType, result.systemData?.type);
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
        blocks = splitSimpleItems(text);
    } else {
        blocks = splitStatblocks(text);
    }

    const totalBlocks = blocks.length;
    debugLog(`Starting import of ${totalBlocks} objects (${mode})`);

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
        errorLog("Failed to create/find folders", error);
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
                    result = parseWeapon(block);
                } else if (mode === "armor") {
                    result = parseArmor(block);
                } else if (mode === "feature") {
                    result = parseFeature(block);
                } else if (mode === "domainCard") {
                    result = parseDomainCard(block);
                } else {
                    result = parseSimpleItem(block, mode);
                }

                // +Code: Extract and collect feature if enabled
                if (codeGeneratorEnabled && (mode === "weapon" || mode === "armor") && result._featureText) {
                    const extracted = extractFeatureFromText(result._featureText);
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
                const result = await parseStatblock(block, mode);
                
                let actorFolder = targetFolder;
                if (result.actorType === "environment") {
                    actorFolder = await ensureFolderHierarchy(
                        targetFolder,
                        result.systemData.type,
                        result.systemData.tier,
                        ENVIRONMENT_TYPE_COLORS
                    );
                } else {
                    actorFolder = await ensureFolderHierarchy(
                        targetFolder, 
                        result.systemData.type, 
                        result.systemData.tier,
                        TYPE_COLORS
                    );
                }

                // Default if not custom
                const defaultActorImg = defaultImage(mode, result.actorType, result.systemData.type);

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
                    const colorMap = isEnvironment ? ENVIRONMENT_TYPE_COLORS : TYPE_COLORS;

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
            errorLog(`Failed to import block ${i + 1}`, error);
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
                    featureFolder = await ensureFeatureFolderHierarchy(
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
            debugLog(`+Features: Batch created ${createdFeatures.length} features`);
        } catch (batchError) {
            errorLog(`+Features: Batch creation failed`, batchError);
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

}
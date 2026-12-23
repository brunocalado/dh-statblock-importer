/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { MODULE_ID } from "./constants.js";
import { typeName } from "./helpers.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * Statblock Exporter Application - Converts actors to formatted statblock text.
 */
export class StatblockExporter extends HandlebarsApplicationMixin(ApplicationV2) {

    /** @override */
    static DEFAULT_OPTIONS = {
        id: "dh-statblock-exporter",
        tag: "form",
        window: {
            title: "Daggerheart: Statblock Exporter",
            icon: "fas fa-file-export",
            resizable: true,
            contentClasses: ["standard-form"]
        },
        position: {
            width: 800,
            height: 500
        },
        actions: {
            clearActor: StatblockExporter._onClearActor,
            copyStatblock: StatblockExporter._onCopyStatblock
        }
    };

    /** @override */
    static PARTS = {
        form: {
            template: `modules/${MODULE_ID}/templates/exporter.hbs`
        }
    };

    /** Currently dropped actor */
    _droppedActor = null;

    /** Currently dropped item (for class export) */
    _droppedItem = null;

    /* -------------------------------------------- */
    /* Rendering                                    */
    /* -------------------------------------------- */

    /** @override */
    _onRender(context, options) {
        super._onRender(context, options);
        this._setupDropZone();
    }

    /**
     * Setup the drop zone event handlers
     */
    _setupDropZone() {
        const dropZone = this.element.querySelector("#dh-exporter-dropzone");
        if (!dropZone) return;

        dropZone.addEventListener("dragover", (ev) => {
            ev.preventDefault();
            dropZone.classList.add("drag-over");
        });

        dropZone.addEventListener("dragleave", (ev) => {
            ev.preventDefault();
            dropZone.classList.remove("drag-over");
        });

        dropZone.addEventListener("drop", async (ev) => {
            ev.preventDefault();
            dropZone.classList.remove("drag-over");
            await this._handleDrop(ev);
        });
    }

    /**
     * Handle the drop event, supporting both Actor and Item document types.
     * @param {DragEvent} ev
     */
    async _handleDrop(ev) {
        let data;
        try {
            data = JSON.parse(ev.dataTransfer.getData("text/plain"));
        } catch (e) {
            ui.notifications.warn("Invalid drop data.");
            return;
        }

        if (data.type === "Actor") {
            let actor;
            if (data.uuid) {
                actor = await fromUuid(data.uuid);
            } else if (data.id) {
                actor = game.actors.get(data.id);
            }

            if (!actor) {
                ui.notifications.warn("Could not find the actor.");
                return;
            }

            if (actor.type !== "adversary" && actor.type !== "environment") {
                ui.notifications.warn("Only Adversary or Environment actors are supported.");
                return;
            }

            this._droppedActor = actor;
            this._droppedItem = null;

        } else if (data.type === "Item") {
            let item;
            if (data.uuid) {
                item = await fromUuid(data.uuid);
            } else if (data.id) {
                item = game.items.get(data.id);
            }

            if (!item) {
                ui.notifications.warn("Could not find the item.");
                return;
            }

            const supportedItemTypes = ["class", "ancestry", "community"];
            if (!supportedItemTypes.includes(item.type)) {
                ui.notifications.warn("Only Class, Ancestry, or Community items are supported.");
                return;
            }

            this._droppedItem = item;
            this._droppedActor = null;

        } else {
            ui.notifications.warn("Please drop an Actor or an Item.");
            return;
        }

        this._updateDropZoneDisplay();
        await this._generateStatblock();
    }

    /**
     * Update the drop zone to show the dropped actor or item.
     */
    _updateDropZoneDisplay() {
        const placeholder = this.element.querySelector(".dh-drop-placeholder");
        const droppedDisplay = this.element.querySelector(".dh-dropped-actor");
        const doc = this._droppedActor || this._droppedItem;

        if (doc) {
            placeholder.style.display = "none";
            droppedDisplay.style.display = "flex";

            const img = droppedDisplay.querySelector(".dh-dropped-img");
            const name = droppedDisplay.querySelector(".dh-dropped-name");
            const type = droppedDisplay.querySelector(".dh-dropped-type");

            img.src = doc.img;
            name.textContent = doc.name;

            if (this._droppedItem) {
                // Item drops show their document type directly
                type.textContent = doc.type.charAt(0).toUpperCase() + doc.type.slice(1);
            } else {
                const actorType = doc.type.charAt(0).toUpperCase() + doc.type.slice(1);
                const subType = doc.system.type ? typeName(doc.system.type) : "";
                type.textContent = subType ? `${actorType} - ${subType}` : actorType;
            }
        } else {
            placeholder.style.display = "flex";
            droppedDisplay.style.display = "none";
        }
    }

    /**
     * Generate the statblock text from the dropped actor or item.
     * Async to handle UUID resolution for environments and classes.
     */
    async _generateStatblock() {
        const doc = this._droppedActor || this._droppedItem;
        if (!doc) return;

        const textarea = this.element.querySelector("textarea[name='statblockOutput']");
        if (!textarea) return;

        textarea.value = "Generating statblock...";

        let statblock = "";
        try {
            if (this._droppedItem?.type === "class") {
                statblock = await this._formatClass(this._droppedItem);
            } else if (this._droppedItem?.type === "ancestry") {
                statblock = await this._formatAncestry(this._droppedItem);
            } else if (this._droppedItem?.type === "community") {
                statblock = await this._formatCommunity(this._droppedItem);
            } else if (this._droppedActor?.type === "adversary") {
                statblock = await this._formatAdversary(this._droppedActor);
            } else if (this._droppedActor?.type === "environment") {
                statblock = await this._formatEnvironment(this._droppedActor);
            }
            textarea.value = statblock;
        } catch (error) {
            console.error(error);
            textarea.value = "Error generating statblock. Check console.";
        }
    }

    /**
     * Format an adversary actor to statblock text. The framework of a Colossus brings its segments with it.
     * @param {Actor} actor
     * @returns {Promise<string>}
     */
    async _formatAdversary(actor) {
        const { type, typeData } = actor.system;
        if (type !== "colossus") return this._formatSingleAdversary(actor);
        if (typeData.role === "part") return this._formatSegment(actor);

        // A segment whose actor was deleted comes back as null
        const parts = (await typeData.fetchParts()).filter(p => p.actor);
        return [this._formatFramework(actor, parts), ...parts.map(p => this._formatSegment(p.actor, p.quantity))].join("\n\n");
    }

    _formatSingleAdversary(actor) {
        const sys = actor.system;
        const { hitPoints, stress } = sys.resources;

        const stats = [];
        if (sys.difficulty) stats.push(`Difficulty: ${sys.difficulty}`);
        stats.push(this._thresholdsText(sys.damageThresholds));
        if (hitPoints.max) stats.push(`HP: ${hitPoints.max}`);
        if (stress.max) stats.push(`Stress: ${stress.max}`);

        return [
            ...this._adversaryHeader(actor),
            ...this._tagLines(sys),
            stats.join(" | "),
            ...this._attackLines(actor),
            ...this._experienceLines(sys),
            ...this._adversaryFeatures(actor, "FEATURES")
        ].join("\n");
    }

    /** What the whole Colossus shares. Difficulty and HP are left out, since only its segments have them. */
    _formatFramework(actor, parts) {
        const sys = actor.system;
        const segments = parts.map(p => `${p.quantity || 1} ${p.actor.name}`);
        const { max: stress } = sys.resources.stress;
        return [
            ...this._adversaryHeader(actor),
            ...segments.length > 0 ? [`Segments: ${segments.join(", ")}`] : [],
            ...this._tagLines(sys),
            this._thresholdsText(sys.damageThresholds) + (stress ? ` | Stress: ${stress}` : ""),
            ...this._attackLines(actor),
            ...this._experienceLines(sys),
            ...this._adversaryFeatures(actor, "FEATURES")
        ].join("\n");
    }

    /** A segment of a Colossus. Tier, Stress, thresholds and experiences are its framework's, so they are left out. */
    _formatSegment(actor, quantity = 1) {
        const { difficulty, resources, typeData, tags } = actor.system;
        // On a linked token the prepared description is the framework's
        const description = this._stripHtml(actor._source.system.description, actor.name);
        return [
            quantity > 1 ? `${actor.name} (${quantity})` : actor.name,
            ...description ? [description] : [],
            ...typeData.adjacentParts ? [`Adjacent Segments: ${typeData.adjacentParts}`] : [],
            ...this._tagLines({ tags }),
            `Difficulty: ${difficulty} | HP: ${resources.hitPoints.max || "None"}`,
            ...this._attackLines(actor),
            ...this._adversaryFeatures(actor)
        ].join("\n");
    }

    /** Name, tier and type, description and motives. */
    _adversaryHeader(actor) {
        const sys = actor.system;
        const type = sys.type === "horde" && sys.typeData?.hordeHP ? `Horde (${sys.typeData.hordeHP}/HP)` : typeName(sys.type);
        const lines = [actor.name.toUpperCase(), `Tier ${sys.tier || 1} ${type}`];

        const description = this._stripHtml(sys.description, actor.name);
        if (description) lines.push(description);
        const motives = this._stripHtml(sys.motivesAndTactics, actor.name);
        if (motives) lines.push(`Motives & Tactics: ${motives}`);
        return lines;
    }

    /** The pools of the tags are the state of a fight, not part of the statblock. */
    _tagLines({ tags }) {
        const labels = Object.values(tags).map(t => t.label);
        return labels.length > 0 ? [`Tags: ${labels.join(", ")}`] : [];
    }

    /**
     * The system stores a missing threshold as 0; statblocks write it as "None" ("5/None"), and a minion,
     * which has neither, as a bare "None".
     */
    _thresholdsText({ major, severe }) {
        return major || severe ? `Thresholds: ${major || "None"}/${severe || "None"}` : "Thresholds: None";
    }

    /** ATK | Weapon Name: Range | Damage Type */
    _attackLines(actor) {
        const attack = actor.system.attack;
        if (!attack) return [];
        const parts = [];

        // System 2.10.4 made the bonus a formula string ("2", "-1", "2d4"), so sign it textually.
        const bonus = String(attack.roll?.bonus ?? "").trim();
        if (bonus) parts.push(`ATK: ${/^[+-]/.test(bonus) ? bonus : `+${bonus}`}`);
        if (attack.name) parts.push(`${attack.name}: ${attack.range ? this._formatRange(attack.range) : ""}`);

        // Read the stored damage, not the prepared one: at half HP a horde's Horde effect swaps the
        // prepared formula for "@system.typeData.hordeDamage", which is not a statblock value.
        const damage = this._formatDamage(actor._source.system.attack?.damage?.main);
        if (damage) parts.push(damage);
        return parts.length > 0 ? [parts.join(" | ")] : [];
    }

    _experienceLines({ experiences }) {
        const texts = Object.values(experiences).map(({ name, value }) => `${name} ${value >= 0 ? "+" : ""}${value}`);
        return texts.length > 0 ? [`Experience: ${texts.join(", ")}`] : [];
    }

    /**
     * One "Name - Passive: text" line for each feature.
     * @param {Actor} actor
     * @param {string} [title] - The line above them; the segments of a Colossus have none
     */
    _adversaryFeatures(actor, title) {
        const { type, typeData } = actor.system;
        const lines = actor.items.filter(i => i.type === "feature").map(({ name, system }) => {
            // System 2.10 stores the damage of a horde as a formula in `typeData.hordeDamage`; statblocks
            // write it in the name of the feature.
            const isHorde = type === "horde" && typeData?.hordeDamage && name.trim().toLowerCase() === "horde";
            const label = isHorde ? `Horde (${typeData.hordeDamage})` : name;
            // Resolve data lookups such as the system horde feature's
            // @Lookup[@system.typeData.hordeDamage]; unresolved ones are left for _stripHtml.
            const description = (system.description || "").replace(/@Lookup\[@(system\.[^\]]+)\]/g,
                (match, path) => foundry.utils.getProperty(actor, path) ?? match);
            return `${label} - ${(system.featureForm || "passive").capitalize()}: ${this._stripHtml(this._markSecrets(description), actor.name)}`;
        });
        return title && lines.length > 0 ? [title, ...lines] : lines;
    }

    /**
     * Format an environment actor to statblock text
     * @param {Actor} actor
     * @returns {Promise<string>}
     */
    async _formatEnvironment(actor) {
        const sys = actor.system;
        const lines = [];
        const actorName = actor.name;

        // Name (uppercase)
        lines.push(actorName.toUpperCase());

        // Tier and Type
        const tier = sys.tier || 1;
        const type = sys.type ? (sys.type.charAt(0).toUpperCase() + sys.type.slice(1)) : "Exploration";
        lines.push(`Tier ${tier} ${type}`);

        // Description (strip HTML)
        if (sys.description) {
            const desc = this._stripHtml(sys.description, actorName);
            if (desc) lines.push(desc);
        }

        // Impulses
        if (sys.impulses) {
            const impulses = this._stripHtml(sys.impulses, actorName);
            if (impulses) lines.push(`Impulses: ${impulses}`);
        }

        // Difficulty
        if (sys.difficulty) {
            lines.push(`Difficulty: ${sys.difficulty}`);
        }

        // Potential Adversaries - Needs Async Lookup
        const potAdv = sys.potentialAdversaries;
        if (potAdv && Object.keys(potAdv).length > 0) {
            const groups = [];
            
            // Iterate over each group (e.g. Beasts, Guardians)
            for (const group of Object.values(potAdv)) {
                // Determine adversaries list (might be Array or Set in some DataModels)
                const rawAdversaries = group.adversaries instanceof Set 
                    ? Array.from(group.adversaries) 
                    : (Array.isArray(group.adversaries) ? group.adversaries : []);

                if (rawAdversaries.length === 0) continue;
                
                const label = group.label || "Group";
                
                // Fetch names for all UUIDs in this group
                const namePromises = rawAdversaries.map(async (entry) => {
                    // Normalize UUID: entry might be string or object {uuid: "..."}
                    const uuid = (typeof entry === 'object' && entry?.uuid) ? entry.uuid : entry;
                    
                    if (!uuid || typeof uuid !== 'string') return "Invalid UUID";

                    try {
                        let actorDoc = await fromUuid(uuid);
                        
                        // Fallback 1: If fromUuid returns null, try searching World Actors by ID
                        if (!actorDoc) {
                            const idParts = uuid.split(".");
                            const id = idParts[idParts.length - 1]; // Get last part as ID
                            actorDoc = game.actors.get(id);
                        }

                        if (actorDoc) return actorDoc.name;

                        // Log failure for debugging
                        console.warn(`Statblock Exporter | Failed to resolve adversary UUID: ${uuid}`);
                        return "Unknown Actor";

                    } catch (err) {
                        console.error(`Statblock Exporter | Error fetching UUID ${uuid}:`, err);
                        return "Unknown Actor";
                    }
                });
                
                const names = await Promise.all(namePromises);
                
                // Format: Label (Name1, Name2, Name3)
                groups.push(`${label} (${names.join(", ")})`);
            }

            if (groups.length > 0) {
                lines.push(`Potential Adversaries: ${groups.join(", ")}`);
            }
        }

        // Features
        const features = actor.items.filter(i => i.type === "feature");
        if (features.length > 0) {
            lines.push("FEATURES");
            for (const feature of features) {
                const featureForm = feature.system.featureForm || "passive";
                const formLabel = featureForm.charAt(0).toUpperCase() + featureForm.slice(1);
                const desc = this._stripHtml(this._markSecrets(feature.system.description || ""), actorName);
                lines.push(`${feature.name} - ${formLabel}: ${desc}`);
            }
        }

        return lines.join("\n");
    }

    /**
     * Resolve an item document from a UUID string, with fallback to the world items collection.
     * @param {string} uuid - Compendium or world UUID
     * @returns {Promise<Item|null>}
     */
    async _resolveItem(uuid) {
        if (!uuid || typeof uuid !== "string") return null;
        try {
            let doc = await fromUuid(uuid);
            if (!doc) {
                const idParts = uuid.split(".");
                const id = idParts[idParts.length - 1];
                doc = game.items.get(id);
            }
            if (!doc) {
                console.warn(`Statblock Exporter | Failed to resolve item UUID: ${uuid}`);
            }
            return doc;
        } catch (err) {
            console.error(`Statblock Exporter | Error fetching item UUID ${uuid}:`, err);
            return null;
        }
    }

    /**
     * Normalize a Foundry DataModel collection (Array, Set, or other iterable) into a plain Array.
     * Foundry's DataModel can convert arrays into Sets, which lack .length and .map().
     * @param {Array|Set|*} collection
     * @returns {Array}
     */
    _toArray(collection) {
        if (Array.isArray(collection)) return collection;
        if (collection instanceof Set) return Array.from(collection);
        if (collection && typeof collection[Symbol.iterator] === "function") return Array.from(collection);
        return [];
    }

    /**
     * Format a class item to a structured plain-text statblock.
     * Resolves nested UUIDs for features, subclasses, and inventory items.
     * @param {Item} item - A Daggerheart class item document
     * @returns {Promise<string>}
     */
    async _formatClass(item) {
        const { name, system } = item;
        return [
            ...this._classHeader(item),
            ...await this._classInventory(system),
            ...await this._classFeatures(item),
            ...await this._classSubclasses(item),
            ...this._numberedList("Background Questions", system.backgroundQuestions, name),
            ...this._numberedList("Connections", system.connections, name)
        ].join("\n");
    }

    /** Name, domains, HP, Evasion, suggested traits and description of a class. */
    _classHeader(item) {
        const sys = item.system;
        const lines = [`${item.name} (${this._toArray(sys.domains).map(d => d.capitalize()).join(", ")})`];

        const statParts = [];
        if (sys.hitPoints !== undefined) statParts.push(`HP: ${sys.hitPoints}`);
        if (sys.evasion !== undefined) statParts.push(`Evasion: ${sys.evasion}`);
        if (statParts.length > 0) lines.push(statParts.join(" | "));

        const traits = Object.entries(sys.characterGuide?.suggestedTraits ?? {});
        if (traits.length > 0) lines.push(traits.map(([key, value]) => `${key.capitalize()}: ${value}`).join(" "));

        const description = this._stripHtml(sys.description ?? "", item.name);
        if (description) lines.push(description);
        return lines;
    }

    /** The INVENTORY section of a class: suggested equipment and starting choices. */
    async _classInventory(sys) {
        const lines = ["", "INVENTORY"];

        const guide = sys.characterGuide;
        const equipment = [];
        for (const ref of [guide?.suggestedPrimaryWeapon, guide?.suggestedSecondaryWeapon, guide?.suggestedArmor]) {
            const name = ref?.name ?? (typeof ref === "string" ? (await this._resolveItem(ref))?.name : null);
            if (name) equipment.push(name);
        }
        if (equipment.length > 0) lines.push(`Suggested Equipment: ${equipment.join(", ")}`);

        // Inventory lists hold plain UUID strings (system 2.12), so resolve them through the class model.
        const inventory = await sys.fetchInventoryChoices();
        const inventoryLines = [
            ["Starting Items", inventory.take, ", "],         // items the class always grants
            ["Common Items Choice", inventory.choiceA, " or "], // pick one consumable
            ["Class Items Choice", inventory.choiceB, " or "]   // pick one class-specific item
        ];
        for (const [label, docs, separator] of inventoryLines) {
            const names = docs.filter(Boolean).map(d => d.name);
            if (names.length > 0) lines.push(`${label}: ${names.join(separator)}`);
        }
        return lines;
    }

    /** The hope feature of a class, then its class features. */
    async _classFeatures(item) {
        const entries = this._toArray(item.system.features);
        if (entries.length === 0) return [];

        const features = await this._featureLines(entries, item.name);
        const hope = features.findLast(f => f.type === "hope");
        const others = features.filter(f => f.type !== "hope");
        return [
            "",
            ...(hope ? [`Hope Feature: ${hope.line}`] : []),
            ...(others.length > 0 ? ["CLASS FEATURES", ...others.map(f => f.line)] : [])
        ];
    }

    /** The SUBCLASSES section. A class does not store them: each subclass points back through system.linkedClass. */
    async _classSubclasses(item) {
        const subclasses = await item.system.fetchSubclasses();
        const lines = subclasses.length > 0 ? ["", "SUBCLASSES"] : [];

        for (const { name, system } of subclasses) {
            lines.push("", name);
            if (system.spellcastingTrait) lines.push(`Spellcasting Trait: ${system.spellcastingTrait.capitalize()}`);

            const description = this._stripHtml(system.description ?? "", item.name);
            if (description) lines.push(description);

            const features = await this._featureLines(this._toArray(system.features), item.name);
            const tiers = ["foundation", "specialization", "mastery"].flatMap(tier => {
                const ofTier = features.filter(f => (f.type || "foundation") === tier);
                return ofTier.length > 0 ? [`${tier.capitalize()}:`, ...ofTier.map(f => f.line)] : [];
            });
            if (tiers.length > 0) lines.push("Features:", ...tiers);
        }
        return lines;
    }

    /**
     * The features of a class or subclass as "Name: text" lines, with the type of their entry.
     * `entry.item` is a non-enumerable getter that returns an index entry with a `uuid`.
     */
    async _featureLines(entries, className) {
        const features = [];
        for (const { type, item } of entries) {
            const uuid = item?.uuid ?? item;
            const feature = uuid ? await this._resolveItem(uuid) : null;
            if (!feature) continue;
            features.push({ type, line: `${feature.name}: ${this._stripHtml(feature.system?.description || "", className)}` });
        }
        return features;
    }

    /** A titled list of texts, each with its position in the stored list. */
    _numberedList(title, entries, className) {
        const texts = this._toArray(entries);
        if (texts.length === 0) return [];
        const lines = texts.map((text, i) => [i + 1, this._stripHtml(text, className)]).filter(([, text]) => text);
        return ["", `${title}:`, ...lines.map(([n, text]) => `${n}. ${text}`)];
    }

    /**
     * Format an ancestry item to plain-text statblock.
     * Resolves feature UUIDs for name and description.
     * @param {Item} item - A Daggerheart ancestry item document
     * @returns {Promise<string>}
     */
    async _formatAncestry(item) {
        const sys = item.system;
        const lines = [];

        lines.push(item.name);

        if (sys.description) {
            const desc = this._stripHtml(sys.description, item.name);
            if (desc) lines.push(desc);
        }

        // Ancestry features: array of {type, item} where item is a getter returning index entry
        const featuresList = this._toArray(sys.features);
        for (const entry of featuresList) {
            const featureRef = entry.item || entry;
            const featureUuid = (typeof featureRef === "object") ? featureRef?.uuid : featureRef;
            const featureDoc = featureUuid ? await this._resolveItem(featureUuid) : null;
            if (!featureDoc) continue;

            const fName = featureDoc.name;
            const fDesc = this._stripHtml(featureDoc.system?.description || "", item.name);
            lines.push(`${fName}: ${fDesc}`);
        }

        return lines.join("\n");
    }

    /**
     * Format a community item to plain-text statblock.
     * Resolves feature UUIDs for name and description.
     * @param {Item} item - A Daggerheart community item document
     * @returns {Promise<string>}
     */
    async _formatCommunity(item) {
        const sys = item.system;
        const lines = [];

        lines.push(item.name);

        if (sys.description) {
            const desc = this._stripHtml(sys.description, item.name);
            if (desc) lines.push(desc);
        }

        // Community features: can be plain UUID strings or {item} objects
        const featuresList = this._toArray(sys.features);
        for (const entry of featuresList) {
            const featureRef = entry.item || entry;
            const featureUuid = (typeof featureRef === "object") ? featureRef?.uuid : featureRef;
            const featureDoc = featureUuid ? await this._resolveItem(featureUuid) : null;
            if (!featureDoc) continue;

            const fName = featureDoc.name;
            const fDesc = this._stripHtml(featureDoc.system?.description || "", item.name);
            lines.push(`${fName}: ${fDesc}`);
        }

        return lines.join("\n");
    }

    /**
     * Turn secret blocks into the importer's *marker* so an exported statblock re-imports with its secrets.
     * @param {string} html
     * @returns {string}
     */
    _markSecrets(html) {
        if (game.settings.get(MODULE_ID, "secretPrompts") === "off") return html;
        return html.replace(/<section[^>]*class="secret"[^>]*>([\s\S]*?)<\/section>/g,
            (match, inner) => ` *${inner.replace(/<[^>]+>/g, "").trim()}*`);
    }

    /**
     * Strip HTML tags from a string and replace @Lookup[@name] with actor name.
     * Also replaces @UUID[...] links with just their label/name.
     * @param {string} html
     * @param {string} actorName - The actor's name to replace @Lookup[@name] with
     * @returns {string}
     */
    _stripHtml(html, actorName = "") {
        if (!html) return "";
        // Replace common HTML patterns
        let text = html
            .replace(/<br\s*\/?>/gi, " ")
            .replace(/<\/p>\s*<p>/gi, " ")
            .replace(/<li>/gi, "- ")
            .replace(/<\/li>/gi, " ")
            .replace(/<[^>]+>/g, "")
            .replace(/&nbsp;/g, " ")
            .replace(/&amp;/g, "&")
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/\[\[\/r\s+([^\]]+)\]\]/g, "$1") // Remove [[/r ]] wrappers
            .replace(/@Lookup\[@name\]/gi, actorName) // Replace @Lookup[@name] with actor name
            // Remove @UUID links, keeping only the text inside {}
            // Example: @UUID[Compendium...]{Sylvan Soldiers} -> Sylvan Soldiers
            .replace(/@UUID\[[^\]]+\]\{([^}]+)\}/g, "$1") 
            .replace(/\s+/g, " ")
            .trim();
        return text;
    }

    /**
     * Format a range value
     * @param {string} range
     * @returns {string}
     */
    _formatRange(range) {
        const rangeMap = {
            "melee": "Melee",
            "veryClose": "Very Close",
            "close": "Close",
            "far": "Far",
            "veryFar": "Very Far"
        };
        return rangeMap[range] || range;
    }

    /**
     * Format damage from a damage part
     * Checks the 'type' array to properly format 'phy', 'mag', or 'phy/mag'
     * @param {object} dmgPart
     * @returns {string}
     */
    _formatDamage(dmgPart) {
        if (!dmgPart) return "";

        const val = dmgPart.value;
        let diceStr = "";

        if (val.custom?.enabled && val.custom?.formula) {
            diceStr = val.custom.formula;
        } else if (val.dice) {
            // Statblocks always spell the dice count out ("1d10+2", never "d10+2"), which is
            // also the form the importer's parser expects back, so never elide a count of 1.
            const mult = val.flatMultiplier ?? 1;
            const bonus = val.bonus ? (val.bonus > 0 ? `+${val.bonus}` : `${val.bonus}`) : "";
            diceStr = `${mult}${val.dice}${bonus}`;
        }

        // Logic to format damage type (physical/magical)
        // Defensively ensure typeList is an Array to prevent crashes
        let typeList = dmgPart.type || [];

        if (typeof typeList === "string") {
            typeList = [typeList];
        } else if (typeList instanceof Set) {
            typeList = Array.from(typeList);
        } else if (!Array.isArray(typeList)) {
            // Fallback for unexpected objects to avoid "includes is not a function" error
            typeList = [];
        }

        let typeStr = "";

        const hasPhy = typeList.includes("physical");
        const hasMag = typeList.includes("magical");

        if (hasPhy && hasMag) {
            typeStr = "phy/mag";
        } else if (hasPhy) {
            typeStr = "phy";
        } else if (hasMag) {
            typeStr = "mag";
        } else {
            // Fallback for other potential types, capitalizing them
            typeStr = typeList.map(t => t.charAt(0).toUpperCase() + t.slice(1)).join("/");
        }

        if (diceStr && typeStr) {
            return `${diceStr} ${typeStr}`;
        } else if (diceStr) {
            return diceStr;
        }
        return "";
    }

    /* -------------------------------------------- */
    /* Actions                                      */
    /* -------------------------------------------- */

    /**
     * Clear the dropped actor
     */
    static _onClearActor(event, target) {
        this._droppedActor = null;
        this._droppedItem = null;
        this._updateDropZoneDisplay();

        const textarea = this.element.querySelector("textarea[name='statblockOutput']");
        if (textarea) textarea.value = "";
    }

    /**
     * Copy the statblock to clipboard
     */
    static async _onCopyStatblock(event, target) {
        const textarea = this.element.querySelector("textarea[name='statblockOutput']");
        if (!textarea || !textarea.value.trim()) {
            ui.notifications.warn("No statblock to copy. Drop an actor or class item first.");
            return;
        }

        try {
            await navigator.clipboard.writeText(textarea.value);
        } catch (e) {
            // Fallback for older browsers
            textarea.select();
            document.execCommand("copy");
        }
    }
}
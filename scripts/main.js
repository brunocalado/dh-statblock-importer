/*!
 * Daggerheart: Stats Toolbox
 * 2025 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

import { StatblockImporter } from "./app.js";
import { StatblockExporter } from "./export.js";
import { registerSettings } from "./settings.js";

/**
 * Global API object for the module.
 */
const SI = {
  /**
   * Opens the Statblock Importer window.
   */
  Open: () => {
    new StatblockImporter().render(true);
  },

  /**
   * Opens the Statblock Exporter window (Create Statblock from Actor).
   */
  CreateStatblock: () => {
    new StatblockExporter().render(true);
  }
};

/* -------------------------------------------- */
/* Hooks                                       */
/* -------------------------------------------- */

Hooks.once("init", () => {
  registerSettings();
  window.SI = SI;
});

/**
 * A button that opens one of this module's windows.
 * @param {string} icon
 * @param {string} label
 * @param {Function} open
 * @param {...string} classes
 * @returns {HTMLButtonElement}
 */
function windowButton(icon, label, open, ...classes) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.classList.add(...classes);
  btn.innerHTML = `<i class="fas ${icon}"></i> ${label}`;
  btn.addEventListener("click", () => open());
  return btn;
}

Hooks.on("renderActorDirectory", (app, element) => {
  if (!game.user.isGM) return;
  element.querySelector(".header-actions")
    ?.append(windowButton("fa-file-import", "Statblock Importer", SI.Open, "create-actor", "dh-si-directory-btn"));
});

Hooks.on("renderDaggerheartMenu", (app, element) => {
  if (!game.user.isGM) return;
  const fieldset = document.createElement("fieldset");
  const legend = document.createElement("legend");
  legend.innerText = "Statblock Importer";
  fieldset.append(
    legend,
    windowButton("fa-file-import", "Open Statblock Importer", SI.Open, "dh-si-menu-btn"),
    windowButton("fa-plus-square", "Create Statblock", SI.CreateStatblock, "dh-si-menu-btn")
  );
  element.querySelector("fieldset").after(fieldset);
});

/**
 * Ordered Selection Card for Home Assistant.
 *
 * Pick items from a list and drag them into order. The result is stored in an
 * input_text or text entity as a comma-separated list of item ids, in order,
 * with a "-" in front of the items that are switched off:
 *
 *   kitchen,living_room,-bathroom,-office
 *
 * Scripts and automations read that value (see the README for templates).
 *
 * https://github.com/fickledestiny/ordered-selection-card
 */

export const VERSION = "1.0.1";
export const CARD_TYPE = "ordered-selection-card";

export const DEFAULTS = Object.freeze({
  separator: ",",
  disabled_prefix: "-",
  show_numbers: true,
  show_toggles: true,
});

const STRINGS = {
  en: {
    drag: "Drag to reorder, or use the arrow keys",
    include: "Include {name}",
    empty: "No items to show. Add areas or items in the card configuration.",
    missing: "Entity not found: {entity}",
    too_long: "The selection does not fit in {entity} (at most {max} characters).",
    entity: "Entity (input_text or text)",
    title: "Title",
    areas: "Areas (leave empty for all areas)",
    show_numbers: "Show position numbers",
    show_toggles: "Show on/off switches",
    yaml_items: "Items are defined in YAML (items:). Use the code editor to change them.",
  },
  fr: {
    drag: "Glisser pour changer l'ordre, ou utiliser les flèches du clavier",
    include: "Inclure {name}",
    empty: "Rien à afficher. Ajoutez des pièces ou des éléments dans la configuration de la carte.",
    missing: "Entité introuvable : {entity}",
    too_long: "La sélection ne tient pas dans {entity} ({max} caractères au plus).",
    entity: "Entité (input_text ou text)",
    title: "Titre",
    areas: "Pièces (vide pour toutes les pièces)",
    show_numbers: "Afficher les numéros de position",
    show_toggles: "Afficher les interrupteurs",
    yaml_items: "Les éléments sont définis en YAML (items:). Utilisez l'éditeur de code pour les modifier.",
  },
};

export function localize(hass, key, vars = {}) {
  const lang = ((hass && (hass.locale?.language || hass.language)) || "en").split("-")[0];
  const text = (STRINGS[lang] || STRINGS.en)[key] ?? STRINGS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

export function withDefaults(config) {
  return { ...DEFAULTS, ...config };
}

/**
 * Items shown by the card, as [{ id, name, icon }]: the configured items, or
 * the configured areas, or every area of the home (sorted by name).
 */
export function resolveItems(config, hass) {
  const areas = (hass && hass.areas) || {};
  const area = (id) => areas[id] || {};
  if (Array.isArray(config.items) && config.items.length) {
    return config.items
      .map((item) => (typeof item === "string" ? { id: item } : item || {}))
      .filter((item) => item.id !== undefined && item.id !== null && String(item.id) !== "")
      .map((item) => {
        const id = String(item.id);
        return { id, name: item.name || area(id).name || id, icon: item.icon || area(id).icon || "" };
      });
  }
  const ids = Array.isArray(config.areas) && config.areas.length
    ? config.areas.map(String)
    : Object.values(areas)
      .sort((a, b) => String(a.name).localeCompare(String(b.name)))
      .map((a) => a.area_id);
  return ids.map((id) => ({ id, name: area(id).name || id, icon: area(id).icon || "" }));
}

// A new helper reads "unknown" until something is saved, so treat that as empty.
const NO_VALUE_STATES = new Set(["unknown", "unavailable"]);

export function stateValue(state) {
  if (!state || NO_VALUE_STATES.has(state.state)) return "";
  return state.state;
}

/**
 * Reads a stored value against the known item ids.
 * Returns the known items in stored order (missing ones appended, switched
 * off) and the unknown tokens, which are kept so that no data is lost when an
 * item is removed from the card configuration.
 */
export function parseValue(value, ids, options = DEFAULTS) {
  const { separator, disabled_prefix: prefix } = { ...DEFAULTS, ...options };
  const known = new Set(ids);
  const items = [];
  const unknown = [];
  const seen = new Set();
  for (const raw of String(value ?? "").split(separator)) {
    const token = raw.trim();
    if (!token) continue;
    const off = prefix !== "" && token.startsWith(prefix);
    const id = off ? token.slice(prefix.length) : token;
    if (seen.has(id)) continue;
    seen.add(id);
    if (known.has(id)) items.push({ id, on: !off });
    else unknown.push(token);
  }
  for (const id of ids) if (!seen.has(id)) items.push({ id, on: false });
  return { items, unknown };
}

export function serialize(items, unknown = [], options = DEFAULTS) {
  const { separator, disabled_prefix: prefix } = { ...DEFAULTS, ...options };
  return items.map((item) => (item.on ? "" : prefix) + item.id).concat(unknown).join(separator);
}

export function moveItem(items, from, to) {
  const list = items.slice();
  if (from < 0 || from >= list.length) return list;
  const target = Math.max(0, Math.min(list.length - 1, to));
  const [item] = list.splice(from, 1);
  list.splice(target, 0, item);
  return list;
}

/** The ids of the items that are switched on, in order. */
export function selectedIds(value, ids, options = DEFAULTS) {
  return parseValue(value, ids, options).items.filter((item) => item.on).map((item) => item.id);
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

const STYLES = `
  ha-card { padding: 8px 0; overflow: hidden; }
  .title { padding: 8px 16px 12px; font-size: var(--ha-card-header-font-size, 20px); color: var(--ha-card-header-color, var(--primary-text-color)); }
  .row { display: flex; align-items: center; gap: 12px; min-height: 40px; padding: 4px 16px;
         border-top: 1px solid var(--divider-color); position: relative;
         background: var(--ha-card-background, var(--card-background-color)); }
  .row:first-child { border-top: none; }
  .row.dragging { z-index: 2; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35); outline: 1px solid var(--primary-color); }
  .handle { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; flex: none;
            cursor: grab; touch-action: none; user-select: none; border: none; background: none; padding: 0;
            color: var(--secondary-text-color); border-radius: 4px; --mdc-icon-size: 20px; }
  .handle:focus-visible { outline: 2px solid var(--primary-color); }
  .dragging .handle { cursor: grabbing; }
  .num { width: 24px; height: 24px; display: inline-flex; align-items: center; justify-content: center; flex: none;
         border: 1px solid var(--divider-color); border-radius: 4px; color: var(--secondary-text-color); font-size: 13px; }
  .on .num { border-color: var(--primary-color); color: var(--primary-color); }
  .icon { color: var(--state-icon-color, var(--secondary-text-color)); --mdc-icon-size: 22px; flex: none; }
  .on .icon { color: var(--state-active-color, var(--primary-color)); }
  .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--secondary-text-color); }
  .on .name, .all-on .name { color: var(--primary-text-color); }
  .toggle { width: 40px; height: 22px; flex: none; border-radius: 11px; border: 1px solid var(--divider-color);
            background: transparent; position: relative; cursor: pointer; padding: 0; }
  .toggle:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  .toggle span { position: absolute; top: 3px; left: 3px; width: 14px; height: 14px; border-radius: 50%;
                 background: var(--secondary-text-color); transition: left 0.15s; }
  .on .toggle { border-color: var(--primary-color); background: color-mix(in srgb, var(--primary-color) 25%, transparent); }
  .on .toggle span { left: 21px; background: var(--primary-color); }
  .message { padding: 12px 16px; color: var(--secondary-text-color); }
  .message.error { color: var(--error-color); }
`;

if (typeof customElements !== "undefined" && typeof HTMLElement !== "undefined") {
  class OrderedSelectionCard extends HTMLElement {
    static getConfigElement() {
      return document.createElement(`${CARD_TYPE}-editor`);
    }

    static getStubConfig(hass) {
      const entity = Object.keys(hass.states).find((id) => id.startsWith("input_text.") || id.startsWith("text.")) || "";
      return { entity, areas: Object.keys(hass.areas || {}).slice(0, 4) };
    }

    setConfig(config) {
      if (!config || !config.entity) throw new Error("Please define an entity (input_text or text).");
      const domain = config.entity.split(".")[0];
      if (domain !== "input_text" && domain !== "text") throw new Error("The entity must be an input_text or a text entity.");
      this._config = withDefaults(config);
      this._key = undefined;
      if (!this.shadowRoot) this.attachShadow({ mode: "open" });
      if (this._hass) this._update();
    }

    set hass(hass) {
      this._hass = hass;
      this._update();
    }

    getCardSize() {
      return 1 + (this._items ? this._items.length : 4);
    }

    getGridOptions() {
      return { columns: 12, min_columns: 6, rows: "auto" };
    }

    _update() {
      if (!this._config || !this._hass || this._dragging) return;
      const state = this._hass.states[this._config.entity];
      const value = stateValue(state);
      const items = resolveItems(this._config, this._hass);
      // Rebuild only when something the card shows has changed.
      const key = JSON.stringify([value, items, this._hass.locale?.language || this._hass.language]);
      if (key === this._key) return;
      this._key = key;
      this._value = value;
      this._items = items;
      this._render(state);
    }

    _render(state) {
      const c = this._config;
      const t = (k, v) => localize(this._hass, k, v);
      const title = c.title ? `<div class="title">${escapeHtml(c.title)}</div>` : "";
      let body;
      if (!state) {
        body = `<div class="message error">${escapeHtml(t("missing", { entity: c.entity }))}</div>`;
      } else if (!this._items.length) {
        body = `<div class="message">${escapeHtml(t("empty"))}</div>`;
      } else {
        const names = Object.fromEntries(this._items.map((i) => [i.id, i]));
        const { items, unknown } = parseValue(this._value, this._items.map((i) => i.id), c);
        this._unknown = unknown;
        body = `<div class="list ${c.show_toggles ? "" : "all-on"}">` + items.map((item) => {
          const info = names[item.id];
          const on = item.on || !c.show_toggles;
          return `
          <div class="row ${on ? "on" : ""}" data-id="${escapeHtml(item.id)}">
            <button class="handle" title="${escapeHtml(t("drag"))}" aria-label="${escapeHtml(t("drag"))}"><ha-icon icon="mdi:drag"></ha-icon></button>
            ${c.show_numbers ? `<span class="num"></span>` : ""}
            ${info.icon ? `<ha-icon class="icon" icon="${escapeHtml(info.icon)}"></ha-icon>` : ""}
            <span class="name">${escapeHtml(info.name)}</span>
            ${c.show_toggles ? `<button class="toggle" role="switch" aria-checked="${on}" aria-label="${escapeHtml(t("include", { name: info.name }))}"><span></span></button>` : ""}
          </div>`;
        }).join("") + "</div>";
      }
      this.shadowRoot.innerHTML = `<style>${STYLES}</style><ha-card>${title}${body}<div class="message error save-error" hidden></div></ha-card>`;
      this._renumber();
      for (const row of this.shadowRoot.querySelectorAll(".row")) {
        const toggle = row.querySelector(".toggle");
        if (toggle) toggle.addEventListener("click", () => {
          row.classList.toggle("on");
          toggle.setAttribute("aria-checked", String(row.classList.contains("on")));
          this._renumber();
          this._save();
        });
        const handle = row.querySelector(".handle");
        handle.addEventListener("pointerdown", (e) => this._drag(e, row));
        handle.addEventListener("keydown", (e) => this._keyMove(e, row));
      }
    }

    _rows() {
      return [...this.shadowRoot.querySelectorAll(".row")].map((row) => ({
        id: row.dataset.id,
        on: !this._config.show_toggles || row.classList.contains("on"),
      }));
    }

    // Position numbers count only the items that are switched on.
    _renumber() {
      let n = 0;
      for (const row of this.shadowRoot.querySelectorAll(".row")) {
        const num = row.querySelector(".num");
        const on = !this._config.show_toggles || row.classList.contains("on");
        if (on) n += 1;
        if (num) num.textContent = on ? String(n) : "·";
      }
    }

    _save() {
      const c = this._config;
      const value = serialize(this._rows(), this._unknown || [], c);
      const state = this._hass.states[c.entity];
      const max = state && Number(state.attributes.max);
      const error = this.shadowRoot.querySelector(".save-error");
      if (max && value.length > max) {
        error.textContent = localize(this._hass, "too_long", { entity: c.entity, max });
        error.hidden = false;
        return;
      }
      error.hidden = true;
      this._value = value;
      const domain = c.entity.split(".")[0];
      this._hass.callService(domain, "set_value", { entity_id: c.entity, value });
    }

    // Keyboard: arrow keys on a focused handle move its row.
    _keyMove(e, row) {
      const step = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
      if (!step) return;
      e.preventDefault();
      const sibling = step < 0 ? row.previousElementSibling : row.nextElementSibling;
      if (!sibling) return;
      row.parentNode.insertBefore(row, step < 0 ? sibling : sibling.nextElementSibling);
      row.querySelector(".handle").focus();
      this._renumber();
      this._save();
    }

    // Pointer drag (mouse, touch, pen): the row follows the pointer and swaps
    // places with a neighbour once it passes the neighbour's middle.
    _drag(e, row) {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      const handle = e.currentTarget;
      try { handle.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
      this._dragging = true;
      row.classList.add("dragging");
      const list = row.parentNode;
      const start = [...list.children].indexOf(row);
      let lastY = e.clientY;
      let offset = 0;
      const move = (ev) => {
        offset += ev.clientY - lastY;
        lastY = ev.clientY;
        const prev = row.previousElementSibling;
        const next = row.nextElementSibling;
        if (prev && offset < -prev.offsetHeight / 2) {
          list.insertBefore(row, prev);
          offset += prev.offsetHeight;
        } else if (next && offset > next.offsetHeight / 2) {
          list.insertBefore(next, row);
          offset -= next.offsetHeight;
        }
        row.style.transform = `translateY(${offset}px)`;
        this._renumber();
      };
      const end = () => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", end);
        handle.removeEventListener("pointercancel", end);
        row.style.transform = "";
        row.classList.remove("dragging");
        this._dragging = false;
        if ([...list.children].indexOf(row) !== start) this._save();
      };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", end);
      handle.addEventListener("pointercancel", end);
    }
  }

  class OrderedSelectionCardEditor extends HTMLElement {
    setConfig(config) {
      this._config = config;
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      if (this._form) this._form.hass = hass;
      else this._render();
    }

    _schema() {
      const schema = [
        { name: "entity", required: true, selector: { entity: { domain: ["input_text", "text"] } } },
        { name: "title", selector: { text: {} } },
      ];
      if (!Array.isArray(this._config.items)) schema.push({ name: "areas", selector: { area: { multiple: true } } });
      schema.push(
        { name: "show_numbers", selector: { boolean: {} } },
        { name: "show_toggles", selector: { boolean: {} } },
      );
      return schema;
    }

    _render() {
      if (!this._config || !this._hass) return;
      if (!this._form) {
        this._note = document.createElement("p");
        this._note.style.color = "var(--secondary-text-color)";
        this._form = document.createElement("ha-form");
        this._form.computeLabel = (s) => localize(this._hass, s.name);
        this._form.addEventListener("value-changed", (e) => {
          const config = { ...e.detail.value };
          if (Array.isArray(config.areas) && !config.areas.length) delete config.areas;
          if (!config.title) delete config.title;
          this._config = config;
          this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
        });
        this.append(this._note, this._form);
      }
      this._note.textContent = Array.isArray(this._config.items) ? localize(this._hass, "yaml_items") : "";
      this._note.hidden = !Array.isArray(this._config.items);
      this._form.hass = this._hass;
      this._form.schema = this._schema();
      this._form.data = withDefaults(this._config);
    }
  }

  if (!customElements.get(CARD_TYPE)) customElements.define(CARD_TYPE, OrderedSelectionCard);
  if (!customElements.get(`${CARD_TYPE}-editor`)) customElements.define(`${CARD_TYPE}-editor`, OrderedSelectionCardEditor);

  window.customCards = window.customCards || [];
  if (!window.customCards.some((card) => card.type === CARD_TYPE)) {
    window.customCards.push({
      type: CARD_TYPE,
      name: "Ordered Selection Card",
      description: "Pick items and drag them into order; the result is stored in an input_text or text entity.",
      preview: true,
      documentationURL: "https://github.com/fickledestiny/ordered-selection-card",
    });
  }

  console.info(`%c ORDERED-SELECTION-CARD %c ${VERSION} `, "color: white; background: #555; font-weight: 700;", "color: white; background: #1e88e5;");
}

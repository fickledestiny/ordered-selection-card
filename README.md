# Ordered Selection Card

[![HACS Custom](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](https://hacs.xyz/docs/faq/custom_repositories)
[![Validate](https://github.com/fickledestiny/ordered-selection-card/actions/workflows/validate.yml/badge.svg)](https://github.com/fickledestiny/ordered-selection-card/actions/workflows/validate.yml)

A Home Assistant dashboard card to pick items from a list and drag them into
order. The result goes into an `input_text` (or `text`) entity, so scripts and
automations can use it.

![Ordered Selection Card](images/screenshot.png)

Typical uses:

- the rooms a robot vacuum cleans, and in which order;
- the order of a wake-up or bedtime routine;
- the rooms a heating schedule covers;
- any "which ones, and in what order" choice.

## Features

- Drag the handle with a mouse, a finger or a pen; the arrow keys move a
  focused row too.
- An on/off switch per item; position numbers count only the items that are on.
- Items are your areas (all of them or a chosen few), or a list you define.
- Visual editor, with no YAML needed for areas.
- Follows your Home Assistant theme. English and French.
- One small file with no dependencies.

## Installation

### HACS

[![Open your Home Assistant instance and open a repository inside the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=fickledestiny&repository=ordered-selection-card&category=plugin)

_or_

1. In Home Assistant, open **HACS** and search for **Ordered Selection Card**.
2. Download it, and reload the page.

If the card does not show up in the search, add it as a custom repository
first: **HACS → ⋮ → Custom repositories**, add
`https://github.com/fickledestiny/ordered-selection-card` with the type
**Dashboard**, then search again.

### Manual

1. Download `ordered-selection-card.js` from the
   [latest release](https://github.com/fickledestiny/ordered-selection-card/releases/latest)
   into `/config/www/`.
2. Add it as a dashboard resource: **Settings → Dashboards → ⋮ → Resources →
   Add resource**, URL `/local/ordered-selection-card.js`, type **JavaScript
   module**.

## Setup

1. Create a text helper to store the selection: **Settings → Devices & services
   → Helpers → Create helper → Text**. Set its maximum length to 255.
2. Add the card to a dashboard and choose the helper. With no other setting,
   the card lists all your areas.

```yaml
type: custom:ordered-selection-card
entity: input_text.vacuum_rooms
title: Cleaning order
areas:
  - kitchen
  - living_room
  - bathroom
```

Or with your own items (ids and names of your choice):

```yaml
type: custom:ordered-selection-card
entity: input_text.morning_routine
items:
  - id: blinds
    name: Open the blinds
    icon: mdi:blinds-open
  - id: coffee
    name: Start the coffee machine
  - radio
```

### Options

| Option | Default | Description |
| --- | --- | --- |
| `entity` | required | `input_text` or `text` entity that stores the selection. |
| `title` | none | Card title. |
| `areas` | all areas | Area ids to show, in their default order. Ignored when `items` is set. |
| `items` | none | Items to show: ids, or objects with `id`, `name` and `icon`. An id that is also an area id takes the area's name and icon unless you give them. |
| `show_numbers` | `true` | Show each item's position. |
| `show_toggles` | `true` | Show the on/off switches. Without them, every item is on and the card only sets the order. |
| `separator` | `,` | Separator between items in the stored value. |
| `disabled_prefix` | `-` | Prefix that marks a switched-off item. |

## The stored value

The entity holds the item ids in order, separated by commas, with a `-` in
front of the items that are off:

```text
kitchen,living_room,-bedroom,bathroom
```

Here the selection is kitchen, then living room, then bathroom; the bedroom
keeps its place but is off. Items missing from the value are shown at the end,
switched off. Ids that the card does not know are kept as they are, so changing
the card's items never loses anything.

The value must fit in the entity's maximum length; the card shows an error and
saves nothing if it does not. With 255 characters you have room for about 20
items with ids of 10 characters.

## Using the selection

The selected ids, in order, as a list:

```jinja
{{ states('input_text.vacuum_rooms').split(',')
   | map('trim') | reject('match', '-') | reject('eq', '') | list }}
```

### Example: clean rooms in order

Robot vacuums that support cleaning by area (`vacuum.clean_area`, for example
over Matter) take a list of area ids, cleaned in that order:

```yaml
script:
  vacuum_clean_selected_rooms:
    alias: Clean the selected rooms
    sequence:
      - variables:
          rooms: >-
            {{ states('input_text.vacuum_rooms').split(',')
               | map('trim') | reject('match', '-') | reject('eq', '') | list }}
      - condition: template
        value_template: "{{ rooms | length > 0 }}"
      - action: vacuum.clean_area
        target:
          entity_id: vacuum.robot
        data:
          cleaning_area_id: "{{ rooms }}"
```

### Example: switch everything off after a run

```yaml
- action: input_text.set_value
  target:
    entity_id: input_text.vacuum_rooms
  data:
    value: >-
      {{ states('input_text.vacuum_rooms').split(',')
         | map('trim') | map('regex_replace', '^-?', '-') | join(',') }}
```

## Development

The card is a single ES module in `dist/`, with no build step.

```sh
node --test test/*.test.mjs          # logic tests
chromium --headless=new --allow-file-access-from-files --dump-dom \
  file://$PWD/test/browser/index.html  # browser test: the title reads "ALL PASS"
```

## License

[MIT](LICENSE). If you find it useful and we meet some day, a beer is welcome.

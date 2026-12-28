# Enter for new line

Adds a small checkbox labeled **Press enter for new line** to the composer
toolbar, next to the agent-preset chip.

## Usage

- Check the box: pressing **Enter** in the chat input now inserts a new line
  instead of sending the message.
- Uncheck it (the default): Enter sends, as usual.
- While checked, send with **Ctrl+Enter** (**Cmd+Enter** on macOS).

The choice is remembered in this browser (localStorage) and applies to every
session's composer. It never affects Enter in other inputs, IME candidate
selection, Shift+Enter, or focused buttons.

## Notes

- With an autocomplete (slash/@) menu open, a checked box turns Enter into a
  line break there too — dismiss the menu with Escape and pick entries with
  Tab, or leave the box unchecked while completing.
- The plugin is browser-side only; uninstalling or unchecking restores the
  default gesture completely.

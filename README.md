# Bionic Reader & Focus Ruler

A lightweight Chromium browser extension (**Google Chrome** and **Brave**, Manifest V3) designed to boost reading speed and help you stay focused on any website.

## Key Features

- **Safe Bionic Reading**: Bolds the opening letters of each word to guide your eyes faster across the page. Processes only visible text nodes without breaking links, scripts, styles, code blocks, or form fields, and cleanly restores the original DOM when turned off.
- **Focus Ruler with 2 Modes**:
  - **Highlight Band**: Displays a customizable translucent band (color, height, and opacity) that smoothly follows your cursor vertically so you never lose your line.
  - **Dark Focus**: Dims the rest of the screen above and below the active reading band to isolate the line you are reading.
- **Configurable Quick Shortcut (`Alt + B` by default)**: Smart toggle from any tab without opening the popup menu — if either Bionic Reading or the Focus Ruler is enabled, pressing the shortcut turns both off and remembers the active pair; pressing it again restores that saved pair (defaulting to enabling Bionic Reading on first use). You can customize or disable the shortcut from the popup (`Alt + B`, `Alt + R`, `Alt + F`, `Alt + Shift + B`, `Ctrl + Shift + Y`, or disabled).
- **Automatic Persistence with `chrome.storage.sync`**: Saves your preferences (toggle states, bold intensity, focus ruler mode, height, color, opacity, and keyboard shortcut) and syncs them across sessions and devices signed in to your profile.

## File Structure

```text
bionic-reading/
├── manifest.json        # Manifest V3 configuration, permissions, and script injection
├── content.js           # Safe Bionic Reading engine, Focus Ruler, and configurable shortcut
├── styles.css           # Scoped styles for Bionic highlights and the Focus Ruler
├── popup.html           # Extension popup user interface
├── popup.css            # Popup styles
├── popup.js             # Controls logic and chrome.storage.sync synchronization
├── icons/
│   ├── icon16.png       # 16×16 px icon (toolbar)
│   ├── icon48.png       # 48×48 px icon (extensions page)
│   └── icon128.png      # 128×128 px icon (store / large views)
├── LICENSE              # MIT License
└── README.md            # Documentation and installation instructions
```

## Installation in Developer Mode

No build step or external dependencies required.

### In Google Chrome

1. Open Google Chrome and navigate to `chrome://extensions` in the address bar (press **Enter**).
2. Enable the **Developer mode** toggle in the top-right corner.
3. Click the **Load unpacked** button in the top-left corner.
4. Select the project root folder (`bionic-reading`).
5. (Optional) Click the puzzle piece icon in Chrome's toolbar and pin **Bionic Reader & Focus Ruler** for quick access.

### In Brave

1. Open Brave and navigate to `brave://extensions` in the address bar (press **Enter**).
2. Enable the **Developer mode** toggle in the top-right corner.
3. Click the **Load unpacked** button in the top-left corner.
4. Select the project root folder (`bionic-reading`).
5. (Optional) Pin the extension from the extensions menu in the toolbar.

## Quick Usage

- Click the **Bionic Reader & Focus Ruler** icon to open the control panel and customize Bionic Reading or the Focus Ruler.
- Press **`Alt + B`** (or your chosen shortcut from the popup) on any web page to pause both active features and remember them, or press it again to restore your saved pair (enables Bionic Reading on first use). You can also disable the shortcut in the popup.
- Reload any tabs that were already open before installing the extension so the content scripts can attach.

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

# Item 18: Tactile & Motion UI Lab (Kitchen UI, Vanta & React Bits, Hue DESIGN.md)

Standalone interactive studio combining the three frontend design saves in MASTER_TODO item 18:

- **Kitchen UI (`DeO7DugISSR`, upstream `dqnamo.com/kitchen`)**: copy-pasteable physical-object UI blocks with a `Preview` / `Code` switcher and `Copy` button on every component: a matte-black Receipt Printer Checkout terminal that slides out a serrated paper receipt, a Hold-to-Confirm Delete modal, a dual-reel Cassette Audio Player with Web Audio synth, and a Magnetic Drop Zone folder stack.
- **Vanta.js & React Bits (`Dej3oaeqrry`)**: live WebGL/Three.js background studio (Vanta Net, Vanta Waves, React Bits Aurora, React Bits Topography) with speed, density, color swatches, and copyable config snippets, plus interactive React Bits motion primitives (Decrypted Text, Spotlight Card, 3D Tilt Foil Card, and Magnetic Dock).
- **Hue & Extract `DESIGN.md` (`DfF8VO_IUGR`)**: live design-token workbench that extracts CSS variables from the current page or pasted CSS, previews the system live, and generates/downloads a ready-to-use `DESIGN.md` for coding agents.

## How it was made

- Pure vanilla HTML, CSS, and ES modules (`index.html`, `styles.css`, `app.js`) with zero `node_modules` and zero build step.
- Bundled local Three.js `r169` (`vendor/three.module.min.js`, 671 KB) for the 3D Net/Waves scenes and custom GLSL fragment shaders (Aurora and Topography).
- Built-in Web Audio API hardware foley and synth engine for mechanical clicks, cassette lo-fi melodies, thermal printer stepper ticks, and rotary dial detents.

## How to run it

Serve the folder with any static HTTP server:

```bash
python3 -m http.server 8018 --directory /Users/ishu_mac/Documents/Antigravity_Lab/18-frontend-ui-kits
```

Then open `http://127.0.0.1:8018` in a browser.

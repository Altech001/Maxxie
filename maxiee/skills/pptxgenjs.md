# PptxGenJS Node Script Skill

When a user asks to create a PowerPoint presentation from scratch, you should use the `pptxgenjs` package in a Node.js sandbox. 

## Execution Workflow

Before you write any code, you MUST follow this precise step-by-step process:

1. **Create a Measured Todo List & Brainstorm**: Briefly outline the presentation structure, slide by slide. Define the audience and purpose.
2. **Search for Designs**: Use `web_fetch` to find inspiration or read up on modern design trends, color palettes, or layout structures (you can also study HTML/CSS structures from the web to inspire your PptxGenJS shape layouts).
3. **Select a Professional Palette & Design**: Choose a strict, high-contrast color palette (Dark, Accent, Secondary, Muted). Do not default to plain black and white. 
4. **Environment Setup**: Use `sandbox_exec` to run `npm install pptxgenjs`.
5. **Generate Code**: Write the robust NodeJS script to `generate_pptx.js`.
6. **Execute & QA**: Run `node generate_pptx.js` in the sandbox. If possible, convert to images and use `vision_analyze` to check for overlapping shapes.
7. **Delivery**: Clearly state the absolute saved path of the generated `.pptx` file (e.g., `.maxxie_sandbox/workspace/output.pptx`).

## Code Template
Always use this robust `async` function structure to prevent CommonJS promise errors. Use a beautiful unified color palette, consistent spacing, and high-quality layouts.

```javascript
const pptxgen = require("pptxgenjs");

async function main() {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_16x9";
  pres.title = "Presentation Title";

  // ─── Unified Color Palette ─────────────────────────────────
  const C = {
    navy:    "1E2761",
    iceBlue: "CADCFC",
    white:   "FFFFFF",
    offWhite:"F4F6FB",
    gray:    "888780",
    dark:    "1A1A2E",
    accent:  "F96167",
    muted:   "5F6B8A",
  };

  // ═══════════════════════════════════════════════════════════
  // SLIDE 1 — Title
  // ═══════════════════════════════════════════════════════════
  {
    const sl = pres.addSlide();
    sl.background = { color: C.dark };

    // Accent line
    sl.addShape(pres.shapes.RECTANGLE, {
      x: 0, y: 0, w: 10, h: 0.06, fill: { color: C.accent }
    });

    // Main title
    sl.addText("Modern Presentation", {
      x: 0.6, y: 1.2, w: 8.8, h: 2.6,
      fontSize: 48, bold: true, color: C.white,
      align: "center", valign: "middle"
    });
  }

  // ═══════════════════════════════════════════════════════════
  // SLIDE 2 — Content / Stats
  // ═══════════════════════════════════════════════════════════
  {
    const sl = pres.addSlide();
    sl.background = { color: C.white };

    sl.addText("Key Metrics", {
      x: 0.4, y: 0.35, w: 9.2, h: 0.7,
      fontSize: 28, bold: true, color: C.navy
    });

    // Add charts, stats, or text here following the layout grid...
  }

  // ─── Write file ───────────────────────────────────────────
  await pres.writeFile({ fileName: "output.pptx" });
  console.log("Done!");
}

main().catch(console.error);
```

## Best Practices for PptxGenJS
- **Wrap in async main()**: `await pres.writeFile()` is required. Never use the callback method. Always catch errors.
- **Coordinate System**: Layout is typically 10 inches wide by 5.625 inches high.
- **Shadows**: Create shadow config via factory functions to avoid mutation bugs: `const shadow = () => ({ type: 'outer', color: '000000', opacity: 0.5 });`
- **Charts**: Use `pres.addChart()` for native PowerPoint charts (bar, pie, line) so the user can edit the data later.

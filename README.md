# Waylands Path

Sister app to [Wayland Forge](https://warwicklewis1970-oss.github.io/wayland-forge/). Turn AI line art, a drawing, a logo or a messy SVG into clean laser lines, tidy them with simple Inkscape-style node tools, and export LaserGRBL files.

**Open it:** https://warwicklewis1970-oss.github.io/waylands-path/ (install it from the browser menu; it works offline).

1. **Picture** – PNG, JPG or SVG line drawing. Transparent areas count as white. (Photo tracing was removed in v3.)
2. **Trace** (v3.1) – one clean centre line per drawn line; small pictures are enlarged first so fine lines survive, faint thin lines are picked up, and solid dark shapes (filled windows, hinges) are traced round their edge instead of down the middle. Junctions meet exactly on a shared point, lines carry straight on through crossings, nearly level/upright lines are made exactly level/upright, and there are points only where a line turns, curves or ends (real curves, not hundreds of dots). The **grey line** is the outside edge of the design = the laser cut; it goes round every etch line and can be edited like any other line. Sliders: *Detail*, *Corners*. Advanced: straighten, invert, trace again.
3. **Tools (v4)** – seven big tools; one finger does the tool, two fingers move/zoom, ⤢ Fit re-centres. **Point to point** (tap, tap: straight lines that snap onto lines; drag a line to bend it, drag a dot to move it), **Draw** (freehand, smoothed, ends snap), **Break** (tap two points: remove the bit between, or add a line across a gap; preview + Confirm), **Eraser** (rub out; brush size; *Doubled lines only*; tap = remove to the junctions), **Thickness** (per line width in mm and *Double line* with a 0.01 mm distance stepper; *Apply to all lines*), **Cut out** (tap inside an area → it becomes a cut hole; drag any cut line or point), **Clear space** (v4.2: tap inside closed areas to shade them – tap again to unselect – or drag a box; optional *Include border lines*; advanced *Points* mode shades a polygon; Clear removes every etch line inside, clipped at the edge). Everything else is in **☰ Menu** (incl. *Add shape*); **Export** is in the top bar. The older Nodes / Line / Pen tools are still in the code but no longer on the toolbar.
4. **Tidy** – close small gaps, remove doubled-up lines, remove stray bits. Undo / Redo, pinch zoom.
5. **Size & cut** – width in mm of the whole piece (cut line included), line width, cut out along the red line.
6. **Laser steps** – Engrave lines (Vector, 25 %, F3000) then Cut outside (Vector, 100 %, F1000, 3 passes). Etch first, cut last, same 0,0. Every move between strokes is laser off (`M5`, `G0 … S0`, `M4 S0`); strokes are chained and ordered to keep travel short.
7. **Export** – (v4.5) tapping Export opens the **Burn settings** sheet, the same layout and wording as Wayland Forge: *Step 1 – Etch lines* and *Step 2 – Cut out*, each with Mode, Power %, Speed and Passes (cut also keeps *Pass order*), a speed check, and *More laser settings* (Laser max S, Blank & copies…, Reset to defaults). Choose *Save as* (one .zip / separate files / Share / SVG only) and tap Export. The files are unchanged from v4.4: a Windows-ready zip with one `.nc` per step, an SVG in mm (true curves), one SVG per step and a read-me.

Your last project is kept on the device (IndexedDB).

## v4.1
- **Select** tool (first, on by default): tap a line and the whole line turns blue (pieces that carry straight on through a junction are included). Action bar: **Delete line**, **Break** (tap where it stops, then where it starts again - snaps along the line - red dashed preview, Confirm), **Thickness**, **Make cut / Make etch**. Drag moves the picture.
- **Updates arrive by themselves:** the app checks `version.json` when it opens and whenever it comes back to the front; a new version reloads by itself once you have stopped touching the screen for a few seconds (your project is saved and reopened), or tap the **Update now** banner. Version shown in the top bar.
- No laser changes.

## v4
- **Simple editor:** the 7 tools above replace Move / Nodes / Line / Shapes / Pen / Delete. Menu sheet closed by default. Taps pick the nearest etch line - the outer cut never steals a tap.
- **Thickness / double line (laser change, only on lines you set):** a line with a thickness W is burnt as ceil((W−lw)/lw)+1 passes side by side, spread evenly across W−lw (lw = Line width, 0.3 mm default), e.g. 0.8 mm = 3 passes at −0.25 / 0 / +0.25 mm. A double line at distance D is two such lines at ±D/2 (passes that would land on top of each other are dropped). Applies to Vector, Line To Line and Dithering exports and the SVGs; the read-me lists it. Lines without a thickness are byte-for-byte what v3.3 wrote.
- **Outer cut:** *Make outer cut line* now goes round the existing outline too (before, it could cut through traced outlines such as battlements and leaves), defaults to a 0.5 mm **Outline gap** (was 3 mm) and a **Tightness** of 8 (1.5 mm bridging, was 4 mm minimum). The traced cut itself is unchanged.
- The faint picture behind the lines is off by default (☰ Menu › Picture to show it) so the only extra colour on screen is the red cut line.

## v3.3
- **Cut order:** holes, windows and slots (cut lines inside another closed cut line) are cut first, deepest first, each with all its passes; outer outlines last. Option in Laser steps › Cut: *Passes per line (safer)* (default) or *All lines each pass* (still holes first in every pass).
- **Any line can be a cut:** (v4: Cut out tool) Nodes › tap a line › **Make cut** / **Make etch**. Open cut lines are allowed but warned about.
- **Trace mode:** *Dark lines on light paper* / *Light lines on dark* / *Auto*, and it really forces the mode. Light paper is flattened for uneven lighting and coloured ruled lines fade; **Remove faint lines** slider for pencil rules and smudges.
- **Tracing helper:** if js/worker.js can't load, errors, or stays silent, tracing runs on the main screen with a message - never "Tracing…" forever.
- **Laser steps:** defaults live in one place (laser.js `DEF`), changes are kept per device, **Reset to defaults** button.
- **Sheet:** blank width × height (200 × 200 mm), margin (5 mm), Centre or Bottom-left at margin, copies across × down with a gap, Fit as many as possible, preview. With Sheet on, laser 0,0 = the blank's bottom-left corner in every file.

## v4.3
- **Cut out**: add as many cut outs as you like, one after another. Every cut-away part is **shaded red** (holes and everything outside the red outer edge), so you can see what the laser will remove. A tap inside an area picks the area even near a grey line (only a tap right on a grey line picks the line). Tap a grey cut out to pick it → **Make etch line** turns it back. Each cut out is its own Undo step.
- Cut outs are kept when the picture is traced again (they were lost before), and saved when the app goes to the background.
- If a trace finds no outside edge, a red outer cut line is made automatically.
- **Draw / pen**: a stylus is never treated as a second finger; the palm is ignored while the pen is down; an extra finger no longer cancels a stroke; ink appears from the first pixel (no dead zone), every pen sample is used, and the live stroke is drawn on its own layer without redrawing the picture. Smoothing happens on pen-up.

## v5.20 - Threshold and Smoothing
- **Threshold** (10-245) and **Smoothing** (0-5) sliders in Menu › 2 · Trace, like Wayland Forge's Vector trace, and in **🔍 Detail area** for just that box. Threshold: slide right to pick up fainter lines, left for only the darkest. Smoothing: more = rounder, fewer points.
- Blue quick preview while dragging, full trace when you let go. **↺ Auto** puts back what the tracer picked. Colour pictures show Smoothing only; photos hide both.
- Saved in the project and .wayland.json once moved. Designs that do not use these: laser files and .wayland.json byte-identical to v5.19. Laser settings unchanged. Fallback /v5.8/ unchanged.

## v5.19 - Detail area + Area save / export
- **🔍 Detail area** (Menu › 2 · Trace): drag a box over part of the picture. That part is traced again from the stored picture, enlarged 3-8× (Detail slider Less…More) with a finer curve fit; **Traced as** can be chosen. Preview inside the box: green = new lines, red dashed = old lines. **✓ Use** replaces the lines inside the box; lines crossing the edge are cut exactly on the edge and joined to the new lines (no gaps, no doubled lines). ✗ Cancel. Undo/redo. Several areas allowed. Detail areas are stored in the project and the .wayland.json and put back after ↻ Trace again.
- **⬚ Area save / export** (Menu › 2 · Trace or 7 · Export): drag a box, then Export this area (laser zip: etch 25 % F3000, cut 100 % F1000 ×3, etch first, cut last), SVG of this area, Save area as Wayland design, Save area as new project (My projects), Copy area to a new layer, Send area to Forge / Post. Lines crossing the edge are cut at the box; **Whole pieces only** leaves crossing lines out instead. The laser 0,0 is the bottom-left corner of the box (no border). The full design is not changed.
- Designs that do not use these: laser files and .wayland.json byte-identical to v5.18. Fallback /v5.8/ unchanged.

## v5.18 - ✨ Smart trace (smooth curves, auto-detect, colour layers, small pictures)

- New **✨ Smart trace**, the default for NEW pictures. Saved designs keep the tracer they were made with, and all older choices stay: **Auto (v5.17)**, Sharp trace, Outline, Centre line, Previous tracer, Old tracer, Keep as picture.
- **Smooth curves:** starts from the Sharp trace (straight lines snapped, sharp corners kept) and re-fits the outlines and centre lines with cubic Bézier curves, keeping the corner points. Far fewer points (e.g. 256 px logo 625 → 43). Points can still be edited. Laser files flatten the curves finely (0.02 mm), as before; no G2/G3 arcs are used.
- **Auto-detect:** shows "Detected: line art / colour illustration / photo". **Traced as** lets you override: Auto detect, Line art, Colour layers, Photo.
- **Colour illustration:** split into the main colours (Colours slider 2-8, default 6). Every border between colours is traced once, so neighbouring colours share one edge (no gaps, no double lines). Each border goes on the layer of the darker colour (or the non-background colour), so each colour is its own layer in ▤ Layers, shown in its colour on screen. All colours are etched. The background colour is not a layer. Hide a colour with 👁, or delete it; export burns all layers unless "Export visible layers only" is ticked.
- **Photos:** suggests **Keep as picture**, or tick **Posterised colour layers** to split the photo into a few colour layers.
- **Small pictures** (under about 1000 px) are enlarged 2-4× on the device (cubic enlargement + edge-directed smoothing, plus a light softening for stair-stepped pictures) before tracing. A note says when this was done. No online service.
- Laser files: saved designs and all older tracer choices give exactly the same files as v5.17 (checked byte for byte). A NEW picture traced with Smart trace gets new, smoother lines - check the preview before burning. Colour layers mean more etched lines (every colour border).

## v5.17 - ▦ Arrange (space lines evenly) + ▤ Layers

- New **Arrange** tool (next to Name). Tap lines to pick them (tap again to unpick) or drag a box round them. Lines that touch or sit inside each other move as one piece, and a typed name moves as one piece.
- **Space evenly ↔ Across / ↕ Down** (needs 3 or more pieces): *Equal gaps* (same space between them) or *Equal centres* (same distance centre to centre). The two end pieces stay where they are.
- **Line up**: left, centre, right, top, middle, bottom.
- **More ▸** *Gap* in mm + *Set this gap* ↔/↕ (exact mm gaps); *Copies* + *↓ Rows / → Across* (copies spaced by the gap: with Equal centres, 3 mm = rows exactly 3 mm apart, good for hatching); *Size* −10% / % / +10% (holes and slots keep their mm size); *Put on layer…*. Drag a picked piece to move it. ↶ Undo works for all of it.
- New **▤ Layers** button in the bottom bar (shows the layer you are editing). A slim sheet lists the layers: 👁 show/hide, 🔒 lock, tap the name to edit that layer (only that layer can be changed, the others show faded), ⋯ for *Move / size layer*, *Put picked lines here*, Rename, ▲ ▼ order, 🗑 Delete (asks first, ↶ Undo brings it back). ＋ New layer.
- Names typed with the Name tool go on their own **Names** layer automatically once layers are used. Layers are saved in the project and the `.wayland.json` (`S.layers`, `p.ly`); older files open with everything on "Layer 1". Wayland Forge and Waylands Post get all lines as before.
- Layers do not change what is ETCH and what is CUT, and do not change the burn order (etch first, cut holes first, outer cut last).
- **Export:** every layer is burned, hidden or not, unless you tick **Export visible layers only** in Burn settings (only shown when a layer is hidden). Then hidden layers are left out; the rest keep their exact mm size.
- Laser files: unchanged for any design where Arrange/Layers have not been used (checked byte for byte against v5.16).

## v5.16 - ✏️ Name tool (personalise a design)

- New **Name** tool (bottom row of tools). Tap an empty spot to add a name, or tap a name to change it. Type it, pick a font, set the **Letter height** (height of a capital letter, in mm), ✓ Done, then **📤 Export**.
- **Names stay editable.** The text, font, size, place and line are saved in the project and in the `.wayland.json` (`p.tx` / `p.txt` on the letter lines), so a stored design can be reopened, tap **Name**, type the new name, Export. Wayland Forge and Waylands Post just see the letters as ordinary lines.
- **Along a line:** tap a line with the Name tool → *〰 Along this line*. The name is centred where you tapped and follows the curve; drag it to slide it along. More ▸ *⇅ Other side*, *↻ Read the other way*, *Gap from the line*.
- **Old designs** (names already turned into lines): **♻ Replace an old name** - drag a box round it, *Replace with a new name*, type. The old lines go and the new name auto-sizes to fit the same space (a long name gets smaller to fit).
- Six free fonts built in (SIL Open Font License, work offline): Lilita, Pacifico, Great Vibes, Abril, Bebas, Stencil. Joined scripts are merged into one clean outline (no lines across the joins). See `fonts/LICENSES-OFL.txt`. Font reader: opentype.js (MIT); outline joiner: Clipper (Boost licence).
- More ▸ ETCH the letters / CUT them out, Turn, Letter spacing. Default is ETCH, which uses your Etch step (25% at 3000).
- Laser files: unchanged for any design without a name (checked byte for byte against v5.15). A name adds its letter outlines to the Etch step (or to the cut lines if you choose CUT).

## v5.15 - Sharp trace, nothing lost on the way in, Keep as picture
- **New Sharp trace** (Trace › How to read it › Auto, or tap **Sharp trace**). Built for AI-made black-and-white line art. Straight lines are snapped dead straight (no wobble), corners are sharp (never rounded or cut), thick strokes and solid shapes are traced round their true edge, hair-thin pen lines become ONE clean line down the middle (no more double loops), and no small lines are dropped. Each part of a picture is judged on its own, so a bold outline with thin hatching in the same picture is handled correctly.
- **Auto** now uses Sharp trace for any line art, including photos of a drawing on paper. Shaded photographs still use the older tracer. The earlier tracers are still there: **Outline**, **Centre line**, **Previous tracer** (v5.12-v5.14 Auto) and **Old tracer** (v5.11).
- **Nothing lost on the way in:** line art keeps up to 3000 px (was 1600 / 2400) and is stored lossless (was re-saved as JPEG for anything not pure black-and-white).
- **Keep as picture (no trace)** (Trace section and Export section): when a picture needs no cut lines, etch it exactly as it is. Saves one Line To Line .nc (10 lines/mm, dark burns, white skipped, greys burn lighter; uses your etch power and speed). 0,0 is the bottom-left of the picture.
- **Laser:** saved designs and their laser files are unchanged. A NEW trace gives different (straighter, sharper) lines than v5.14, thin lines are a single line instead of a double loop, so check the preview and do a test burn. Defaults unchanged: etch 25 % at F3000, cut 100 % at F1000 x3, etch first, cut last.

## v5.14 - Nothing covers the drawing, 🔍 target zoom, safer pinch
- **Messages stay off the drawing.** They are one small line at the top edge, short, and vanish the moment a finger touches the drawing. Instructions ("Rub over lines to erase", "Tap a line") appear **once ever** (remembered); the **?** button shows help for the tool you are using. The long tool descriptions in the panel are hidden until you tap **?**. While you edit, the ETCH/CUT legend and Photo button step aside.
- **After you start erasing or drawing, the options stay folded away** (the bar says e.g. "Eraser · tools"; tap it to bring them back). The options never take more than half the screen.
- **Always-visible zoom bar** under the drawing: ↶ Undo, ↷ Redo, **🔍 Zoom here**, **−**, **+**, **⤢ Fit**. 🔍 shows a crosshair: tap the spot (or drag the crosshair there and lift) and the picture zooms 2x centred on it; touches in 🔍 mode can never edit. − and + zoom out/in, ⤢ Fit shows everything.
- **Pinch safety:** a second finger always cancels the stroke in progress completely (the erase or move is undone, drawing strokes with a finger too); an edit tool only starts after the finger has rested 0.09 s or moved, a quick flick is not a tap. Menu › **View & safety**: *Zoom with buttons only (turn pinch zoom off)* and *Magnifier circle above my finger while I edit* (off by default).
- A tap on the drawing that makes the panel change size can no longer "click" a button that slides under your finger.
- No laser change: laser files and the design file are byte-identical to v5.13 for untouched designs. v5.8 copy and fallback tags untouched.

## v5.13 - Calm editing, Place mode and selective Restore
- **✋ Hand is the starting mode.** One finger pans, two fingers zoom, and nothing can be moved or erased. Eraser, Select, Point to point, Draw, Break, Shapes, Clone and the rest only act after you pick them. After about 30 seconds idle (and nothing half-done) it goes back to Hand by itself, or tap the big **✋ Hand** button. A tap or small jitter (under 10 px on a finger) never edits. A second finger always cancels the edit in progress. **🔒** locks the whole design so no edit tool can act (Undo still works).
- **Big Undo / Redo** float on the picture at all times.
- **Slim tools bar:** **▾ Hide tools / ▴ Show tools** collapses the options to one bar. It also hides by itself while you drag a shape, clone or selection, and remembers how you left it.
- **Place mode:** after a shape or **+ Clone this area** the options hide, one finger drags the piece, and a pill shows **✓ Done**, **✕ Cancel** and **⚙** (peek at options). Picking a shape hides the options so you can drag out its size on the design.
- **↩ Restore (selective):** every line remembers its earlier versions (up to 8, saved with the project). Pick **Line** (tap), **Points**, **Box** or **Lasso**, then **↩ Restore picked**: only what you picked goes back to how it was before your last change to it, including erased parts. Everything else is untouched. Undo reverses a Restore.
- Messages no longer block your finger on the picture.
- No laser change: files of untouched designs are byte-identical to v5.12, and so are files after an edit followed by a Restore. The design file carries no extra fields. The v5.8 copy and the fallback tags are untouched.

## v5.12 - Exact tracer for black-and-white pictures
- **A new tracer reads clean black-and-white / line-art pictures exactly.** No blur, no paper-flattening guesses, no "make nearly level lines level": every edge is placed where the picture crosses half-way between ink and paper (to a fraction of a pixel), small pictures are first enlarged with a smooth bicubic curve, **corners are rebuilt as true sharp points**, curves become smooth Béziers and straight edges stay straight. Small features, holes, thin lines and text are kept. Typical match with the picture: 98-100 %, against 90-95 % (and sometimes far less) before.
- **Trace section → "How to read it":** **Auto (best)** (clean black-and-white → exact outline; hair-thin pen lines → centre line; shaded / photographed pictures → the old tracer), **Outline (exact shapes)**, **Centre line** (one line down the middle of every pen stroke, for hair-thin drawings where an outline would be a double line) and **Old tracer** (the v5.11 way, unchanged). One **Detail** slider: higher = tighter fit and keeps tiny bits.
- Clean black-and-white pictures now keep up to 2400 px when opened (was 1600) and are stored as PNG.
- Pictures made of several separate pieces get **no automatic cut from the tracer**; the usual red cut line is made round them (Size & cut: Outline gap / Tightness).
- **Saved designs are untouched:** a project saved before v5.12 has no tracer setting, so it keeps the old tracer when traced again; laser files of saved designs are byte-identical to v5.11 (checked). The old tracer button reproduces v5.11 lines exactly.
- **Laser output:** the laser steps are unchanged (etch 25 % at F3000, cut 100 % at F1000 x3, etch first, cut last). A *new* trace of the same picture gives different lines (sharper, usually more accurate), so the file is different - look at it on screen before you burn.
- A saved v5.8 copy is still at `/v5.8/`.

## v5.11 - One big ETCH | CUT switch

* A big **Editing: ETCH lines | CUT lines** switch is always on screen above the tools.
* Tapping **Cut out** turns CUT mode on straight away: the cut lines light up red and glow, etch lines fade and are locked, and a red banner says **CUT MODE**. Tap **Cut out** again (or **ETCH lines**) to go back. Draw the cut, Tap an area and Lasso are still inside Cut out.
* In CUT mode **Select** (tap, drag, delete), **Point to point** (dots, bend, new lines), **Draw**, **Eraser**, **Break**, **Shapes**, **Trace edge**, **Clone** and **Clear space** work on cut lines exactly as they do on etch lines. New lines and shapes are red cuts. Etch lines are never touched in CUT mode, and cut lines are never touched in ETCH mode.
* The editor always opens in ETCH mode.

**Laser:** no change. A design you do not edit exports byte-for-byte the same files as v5.10, whichever mode you were in.

## v5.10 - Edit CUT lines or ETCH lines, and Send to Waylands Post

**Editing: ETCH lines | CUT lines** sits on Select, Point to point, Draw, Eraser, Break, Trace edge and Clone.

* **CUT lines** — tools only work on red cut lines (the outside cut, inner cuts, holes, slots and tabs). Etch lines are faded and locked: they cannot be snapped to, erased, selected or dragged.
* **ETCH lines** — the same tools only work on black etch lines, and cut lines are faded and locked.
* In CUT mode, **Draw** and **Point to point** make a red cut line. Edits keep the line as a cut.
* **Select**: tap a cut line, then drag it to move the whole line. **Point to point** still has dots you can drag, and you can add or remove points or bend a segment.
* If you reshape a tab, slot or hole by hand, it becomes a plain cut shape, with a warning. Undo brings the last change back.

☰ Menu › Export & share also has **📦 Send to Waylands Post (make the files)**. On this same phone or tablet it opens the design in [Waylands Post](https://warwicklewis1970-oss.github.io/waylands-post/). To send it to a laptop, still use **Save as Wayland design**.

The usual **Share laser files**, **Save laser zip**, **SVG only** and **Export** buttons are unchanged. A saved copy of v5.8 stays at https://warwicklewis1970-oss.github.io/waylands-path/v5.8/.

**Laser:** unchanged unless you use the new tools. Files you already have, and new exports of a design you do not edit, are byte-for-byte the same as v5.9.

## v5.9 - Wayland design file, and a saved copy of v5.8

You can save a project as a **Wayland design** (`.wayland.json`) and open it in Wayland Forge, or later in a third app. **✏️ Send to Wayland Forge** hands it over on the same phone or tablet. To send it to a laptop, use **Save as Wayland design** and open the file there.

* Menu › Export & share: **💾 Save as Wayland design** and **✏️ Send to Wayland Forge**. The usual **Share laser files**, **Save laser zip** and **SVG only** buttons are unchanged.
* Menu › Project: the same **Save as Wayland design** button, and **📂 Open Wayland design**.
* A saved copy of v5.8 stays at https://warwicklewis1970-oss.github.io/waylands-path/v5.8/ (and as a GitHub release zip) if you ever need to go back.
* **No laser changes.** Files you already have, and new exports of the same design, are byte-for-byte the same as v5.8.

## v5.8 - Draw the cut, and Trace edge

- **Cut out › ✏ Draw the cut** (the usual way): drag your finger around the area you want. The red line follows you, snaps to nearby lines if you leave Snap to lines ticked (about 1.5 mm, only where a line is close), and closes when you let go. Drag the white dots to adjust, then tap **✓ Make this a cut** or **✕ Cancel**. The cut is exactly the line you drew - the app no longer invents zig-zag joins between leftover bits.
- **👆 Tap an area** only uses a genuinely closed region (a flood-fill of the white area, traced as one smooth loop). If it cannot find one, it says "Couldn't find a closed shape here - draw round it instead" and switches to Draw the cut.
- **➰ Lasso** in Cut out: the cut is the loop you drew, not a guess at the lines inside it.
- **Trace edge** (new toolbar tool): type a Distance (default 2 mm, remembered), tap a start and a finish on a line, preview a teal parallel line, **⇄ Swap side**, **ETCH | CUT**, then **✓ Add this line**. Closed lines offer Shorter way / Longer way / Whole loop. Undo takes it back.
- Laser settings are unchanged. Saved projects you do not add a cut or an edge line to stay byte-identical to v5.7. New cuts and edge lines use the existing etch/cut power, speed, passes and order (etch first, holes and slots, then the outside cut).

## v5.7 - Red cuts, whole-shape cuts, and crush bumps every 5 mm

- **Red = CUT, black = ETCH.** Cut lines (the outside, holes, slots and tabs) show in red on screen, with a small key on the stage. Engraved lines stay black. This is a screen colour only: G-code and the SVG in a saved project are unchanged if you don't switch a line or add new tabs/slots.
- **ETCH | CUT switch.** When you pick a line (Select, Nodes, Clone, or before you draw), a big ETCH | CUT toggle switches it. **Select › CUT** turns the whole connected shape into one closed cut, not just the one piece you tapped.
- **Cut out a whole area.** In Cut out, tap inside a star, slot or window, or lasso the shape. The app joins nearby pieces (within about 0.5 mm), prefers the outer edge of a thick outline, and shows the whole loop in red. Nothing changes until you tap **✓ Make this a cut**. If the loop has a gap, you get a clear warning ("This cut has a gap of X mm") and a one-tap **✓ Close the gap**.
- **Crush bumps every 5 mm** on both tabs and slots (or one halfway if the side is shorter than 5 mm). A 10 mm side gets bumps at 2.5 and 7.5 mm; a 4 mm tab side stays one bump at 2 mm. Tick boxes for "Bumps on tabs" and "Bumps on slots" (both on; together they make the fit tighter). Saved tabs and slots keep their old bumps until you tap Standard tabs or Reset.
- Laser settings are unchanged (etch 25% at 3000, cut 100% at 1000 ×3, etch first, holes/slots first, outer last). Saved projects you don't retrace or add new tabs/slots to, and whose lines you don't switch, burn the same as v5.6.

## v5.6 - Sharper traces, tabs and slots, add another picture
- Line art is traced as tight contours (both edges of each stroke, sharp star tips, smooth curves, rings and faces kept). Pictures are enlarged first. Photo tracing is unchanged.
- **Tabs & slots:** tabs on a chosen edge (Bottom / Top / Left / Right), matching slots you tap to place and can turn 90°, crush bumps, and a Kerf setting (how much wood the laser burns away). Tabs are cut a little larger and slots a little smaller so the finished sizes match the typed boxes. Standard (all adjustable): 10 × 4 mm tabs, 2 tabs, 35 mm gap, 0.15 × 0.8 mm bumps, 4 mm plywood, 10 × 3.9 mm slots, 0.1 mm kerf. No bases are built. Reset to defaults is in the panel.
- **Add another picture** (Menu › Picture): traces a second line drawing or photo and places it as a group you can move, size, turn or flip, then ✓ Done. Optional: only keep lines inside the red outside cut. Undo takes it off.
- Saved projects that do not use the new tabs, slots or overlay stay byte-identical on export. New traces of a picture will differ (more faithful). Cut settings are unchanged.

## v5.5 - Cleaner tracing, and you can edit the outside cut
- Bold black-and-white line art (thick outlined shapes, stars, moons, faces) keeps both edges of each stroke, plus eyes, smiles, rings, slots and holes.
- The grey cut line follows the real outer outline of the piece. It is not a coarse blob, and a line is only omitted from the etching when it really is that same outer line.
- The grey outside cut can be tapped and edited like any other line: Select (Delete line, Make cut / Make etch), Eraser, Break, Point to point, and Thickness (thickness applies once you Make etch). Deleting it leaves no outside cut, and it is not put back automatically (Undo brings it back; *Make outer cut line* makes a new one if you want one).
- Clone: 👆 Tap one can copy the outside cut. A Lasso, Box or All does not include it.
- Already-saved projects are unchanged if you do not edit the cut. A new import or a Retrace will produce different, more faithful lines. If you edit the cut, the cut file follows your new path, with the same cut settings and cut-last order.

## v5.4 - The lasso waits for you
- In **Clone**, after drawing a **➰ Lasso** loop or a **⬚ Box** (or tapping **▣ All**), the area stays on screen with white squares round it. Nothing is picked or copied yet.
- Drag a **corner square** to make the area bigger or smaller, a **side dot** to change just the width or height, or drag **inside** it to move it. The lines inside turn orange and the panel and the label over the area show how many are picked (for example "12 lines picked").
- **+ Clone this area** makes the copy (then size / turn / flip / Reset / Delete / Done as before). **➰ Draw again** clears the area so you can draw a new one. **✕ Cancel** drops it with no change.
- **Trace an area** has the same squares: resize or move the loop and it is traced again before you tap **✓ Use these lines**.
- Laser files: unchanged. A copy made with + Clone this area burns byte-for-byte the same as v5.3 for the same area.

## v5.3 - Clone with a lasso, Flip, Trace an area
- **Clone**: choose **👆 Tap one**, **➰ Lasso** (draw a loop with one finger) or **⬚ Box** (drag a rectangle), or **▣ Select all**. Everything inside (etch lines, cut outs, hanging holes) is picked as **one group**. Lines partly inside come whole; tick **Trim lines at the edge** to cut them at the loop instead (cut outs and holes always stay whole). The outer cut is never included.
- **+ Clone** copies the whole group; move, size (keeps shape), turn, nudge, **↔ Flip horizontal**, **↕ Flip vertical**, **↺ Reset to original** (also undoes flips) and **🗑 Delete copy** all work on the group. Holes stay true circles. Groups go into **Recent clones** (last 3, with a picture) to drop into other projects.
- **Photo: 🔍 Trace an area in more detail** (Trace section): draw round one part (a face, the eyes) and only that part is traced again from the full-size photo with more lines and points (own Detail / Smoothness / Ignore small bits, live orange preview). **♻ Replace lines inside** (lines crossing the edge are cut there) or **＋ Add to the lines**. One Undo.
- New photo traces start richer: Detail 6, Smoothness 4, Ignore small bits 3 (was 5 / 5 / 4). Photos already traced keep their saved lines and settings.
- Laser: nothing changes unless you use these. Copies, flipped copies and area lines burn like any other lines (etch first; holes and cut outs inside the outer cut before it). A copy placed outside the outer cut is its own outline and is cut after it.

## v5.2 - Photo to line drawing, faint photo behind
- Home → **📷 Turn a photo into a line drawing** (or Menu → Picture → Photo). Pets, people, buildings, objects.
- Trace section: choose **✏️ A line drawing** or **📷 A photo**. Photo sliders: **Detail**, **Smoothness**, **Ignore small bits**, plus **↺ Reset to defaults**. The last values are remembered.
- Runs offline on the phone (edge finding → joined, smoothed centre lines).
- The original photo shows **faintly behind the lines** while you edit, with the 🖼 Photo button to turn it on or off and a **How faint** slider (default 25%). It is screen only: never in the G-code or SVG. This works for line-art projects too.
- Draw, Point to point, Break, Eraser, Clear space and Clone all work over the faint photo.
- Laser: line-art tracing is unchanged (byte-identical to v5.1). Photo mode gives ordinary etch lines. **No automatic cut line is added for photos**: use ⬡ Add shape (or Make cut) if you want it cut out.

## v5.1 - Break fix, recent clones
- **Break**: two buttons at the top, **✂ Remove a section** (the default) and **＋ Add a line**. In Remove, the first tap picks the
  whole joined line (shown blue, even if it is made of several traced pieces), the second tap on the same line marks the end, red dashes show
  what goes, then **✓ Remove it**. Undo puts it back. Before, a line made of several pieces (most traced lines) nearly always became "add a line".
- **Clone**: the last 3 things you cloned are kept on this device (across projects and restarts) as a **Recent clones** row with pictures.
  Tap one to place a fresh copy in the middle of the screen, same type and size in mm, ready to move, size, turn or Reset.
- **File names**: every export is named after the project plus the date and time, e.g.
  `Tower door 2026-11-19 2300 1 engrave lines VEC P25 F3000.nc`, `... 2 cut outside VEC P100 F1000 x3.nc`, `... laser.zip`, `... artwork 150x162mm.svg`,
  so exports never overwrite or get "(1)" copies in Downloads and are easy to tell apart in LaserGRBL. Names are Windows-safe.
  The G-code and SVG contents are byte-for-byte the same; only the read me lists the new names.
- **Projects**: a new or renamed project never takes a name another project already has ("dog" -> "dog 2"); older same-name projects
  are flagged in My projects with "tap ✎ to rename".
- Laser output is unchanged unless you use these: a removed section is not burnt, a placed recent clone burns like the original.

## v5.0 - Clone tool

New **Clone** button at the end of the editor toolbar. Copy a line, shape, cut out or hanging hole, then size, turn and move the copy, with **Reset to original**.

1. Tap **Clone** in the toolbar, then tap the line, shape, cut out (tap inside it) or hanging hole you want.
2. Tap **+ Clone**: a copy appears 5 mm down and right, picked and outlined in blue.
3. Drag the copy to move it, drag the round **corner handle** to make it bigger or smaller, drag the **turn handle** above it to turn it (it clicks to 15° steps). Or type Width / Height mm, Size % (Keep shape ties width and height), Turn ° (⟲15° ⟳15° 90° buttons), and nudge with the arrows (0.5 / 1 / 5 / 10 mm).
4. **Reset to original** puts the copy back exactly as it was when cloned. **Delete copy** removes it (originals can't be deleted here). **Undo** takes back each step. **Done** goes back to Select.

* Size, turn and move also work on an original you pick (Reset brings it back too).
* Copies keep their type: etch lines keep their thickness and double-line, cut outs stay inner cuts (grey), hanging holes stay true circles at their typed size (the size boxes change the diameter; holes can't be turned).
* The outside cut line can't be cloned - it follows the design (rebuild it with Cut out › Outer cut). Changing copies never changes the mm size of the rest of the design.
* Copies are saved in the project and in synced files. **Laser files are unchanged unless you use Clone**; copies burn exactly like the originals (etch first, holes and cut outs before the outer cut).

## v4.9 - Laser border (zero is a free corner)

When no blank is set, the laser files now leave a **border** (default **10 mm**, typed in mm, remembered on this device) round the design, like Wayland Forge's page border. Every etch and cut line (and the SVGs) moves right and up by the border, so laser 0,0 is a free corner and nothing burns closer than the border to zero - the tabs no longer sit right on the machine's edge.

* Set it in Export › More laser settings › **Border (no blank)**, or Menu › Sheet › **Border**. 0 = the old v4.8 behaviour (exactly the same files).
* Set your laser's zero the border distance below and left of where the design's bottom-left (the tab bottoms) should go. The read-me says so too.
* Files with **Place on a blank** turned on are unchanged (the blank already has its own margin).
* Curves at the very edge are no longer clipped by up to 0.04 mm (they were clamped to the design box before).

## v4.8 - Tabs for stands

Menu › Add shape › **Tabs** (after Hanging hole). Rectangular tabs joined to the bottom of the outside cut line, so the outside cut is one closed line that goes down and around each tab.

* **Standard tabs** button: 2 tabs, 10 mm wide, 4 mm deep, 35 mm gap between them, centred under the lowest edge, with 0.15 × 0.8 mm crush bumps in the middle of each tab's side faces (for the 10 × 3.9 mm base slot).
* Every size is a typed mm box (width, depth, number, gap, bump size, bump width). The last values used are remembered; **Reset to standard** puts the standard back.
* Shows the door body size; **Set body height** resizes the design so the body is exactly the typed height (standard 100 mm, 104 mm overall with tabs).
* Tap a tab to pick it, drag it along the bottom, remove it or all of them; Undo works.
* Holes and inner cuts are still cut first; the outside cut with the tabs is cut last with your cut passes. Remaking the outside cut keeps the tabs.
* Designs without tabs produce exactly the same G-code as v4.7.

## v4.7 – Hanging hole (exact size in mm)

☰ Menu › **Add shape** › **Hanging hole**. Type the hole Ø in mm (default 4 mm, the same as Wayland Forge; the last size used is remembered for every project), then tap the design where it goes, or tap **⤒ Centre at top** (it leaves the typed mm of wood above the hole, default 3 mm). The size shows on screen next to each hole (Ø 4 mm). The hole is a cut by default (untick *Cut it out* to etch a ring), a true circle cut as one line, inside cuts first with your cut passes. Drag it to move it (Shapes › Hanging hole or the Cut out tool); type a new Ø to resize it. Its mm size is rebuilt exactly whenever anything changes, so a new Size, the outer cut rebuild, Clear space or the eraser can't change it. Optional **Kerf** (default 0): the laser follows a line Ø − kerf so the finished hole equals the typed Ø. Designs without a hanging hole give byte-identical laser files to v4.6.

## v4.6 – Designs from Wayland Forge

Wayland Forge's **✏️ Send to Waylands Path** button opens its design here as a new project: the true mm size is kept, letters arrive as outlines, Forge's cut lines stay cuts (shaded grey), ring lines keep their width, and laser 0,0 is the bottom-left corner of the design. If Waylands Path was opened another way, the home screen shows "A design from Wayland Forge is waiting" with Open it / Not now. Laser output for existing designs is byte-for-byte the same as v4.5.

## v4.5 – Export opens Burn settings (like Wayland Forge)

Export now opens the Burn settings sheet before saving. The laser files are byte-for-byte the same as v4.4 for the same settings (checked on defaults, custom power/speed/passes with a 2-copy blank, and Line To Line etch). Defaults are unchanged: etch Vector 25% at 3000 mm/min, cut Vector 100% at 1000 mm/min, 3 passes, holes first.

## v4.4 – My projects + Google Drive sync
- **My projects** on the home screen: every design is saved on the device as you work, by name, with date and size. Tap to open, ✎ to rename, 🗑 to delete. The project from v4.3 is added to the list automatically.
- **Sign in with Google to sync**: projects go into the app's hidden Google Drive app-data folder (files `wpp-<id>.json`; Wayland Forge uses `wfp-` files in the same hidden folder, so the two apps never mix). Same Google sign-in client as Wayland Forge.
- Syncs a few seconds after each save, straight away when the app goes to the background, and when the app is opened or comes back. Newest save wins; if the same project was changed on both devices before syncing, the older one is kept as a copy "(other device …)". Deletes and renames reach the other device.
- Status: "☁ Synced 2 min ago" on the home screen and in the Menu. Google sign-in lasts about an hour; after that the app never pops up by itself – tap **Sync now**.
- Size: each project shows its size. Over 4 MB uploads in one go with the large-file upload; over 20 MB the lines and settings sync but the picture stays on that device.
- Fix: the service worker no longer deletes Wayland Forge's offline cache (same website).


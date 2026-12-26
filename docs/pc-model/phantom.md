# Phantom workbench preview

The workbench starts with an empty, generic dual-chamber case. It has no product ID and contributes nothing to the build total. Its geometry does not establish product compatibility.

## Source and scale

The original Three.js geometry and procedural textures live in `src/frontend/src/components/pc-builder/phantom-model.ts`. They were created for TechBondhu using the project’s AI-generated Phantom concept as a visual reference. No third-party model, logo or texture was imported. The static WebP is a render of this scene. The concept images are design references only.

One scene unit represents one millimetre. The origin is near the chassis centre. Positive X points toward the front glass, positive Y toward the top and positive Z toward the removable side glass. The nominal frame is 460 units long and 280 wide. The fan centres are spaced 121 units apart.

## Assembly references

Use the exported `mounts` positions in the unexpanded root coordinate system. These are proposed visual anchors, not validated manufacturer mounting holes.

| Anchor | Position (X, Y, Z) | Placement |
| --- | --- | --- |
| Board | −79, 31, −36 | Board centre parallel to the tray, components facing +Z |
| Graphics | −47, −67, 40 | Card centre with rear bracket toward −X |
| Radiator | 0, 207, 35 | Top mounting plane, fans extending down |
| PSU | −145, −162, −91 | Rear chamber, exhaust toward −X |

## Checks

Open `/pc-builder/build`. Drag to orbit, scroll or pinch to zoom, or focus the canvas and use the arrow keys, plus, minus and Home. Check both finishes, side glass, lighting and exploded view. Reset returns the camera and panels to their starting positions while preserving finish and lighting.

With reduced motion, expansion should be immediate. With WebGL unavailable, the static case image should appear and processor selection should still work. Keep actual product dimensions, fit checks and pricing independent of the preview.

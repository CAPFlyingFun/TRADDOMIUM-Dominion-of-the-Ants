# TRADDOMIUM — Environment Textures v2
Additive package for the v3.0.6 environment audit. Eight new materials, 40 RGB WebP files, plus a machine-readable manifest. All are original, deterministic, procedurally generated native 2048x2048 pixels. No borrowed photographs, alpha, or flipped source imagery. Lower tiers use repeated 2x2 area filtering, preserving the exact same tile layout. Texture content approximates nature; gameplay review and real photography later can refine it.

## Integration
Do not replace the four v1 textures. Copy the eight new files from the corresponding quality folders into the existing environment-texture asset tree. Keep each game's original material as the Original fallback. Use color maps in sRGB. Keep geometry, physics, real-world size, procedural tints, and authored lighting independent of selected texture quality. Avoid double-multiplying dark material colors; compare in shade and daylight. Do not add new per-object instances or download inactive tiers.

| Asset | World repeat | Use |
|---|---:|---|
| sand.webp | 4 cm | Dry sand, wind ripples, wet sand, sea floor; tint wet in code |
| lava-rock.webp | 24 cm; 5 cm close | Bare rock, boulders, stones, pebbles (scale pebble UV as needed) |
| grass-blade.webp | 2 cm | Grass, reeds and flower stems; tint straw dry; veins run vertically |
| tree-foliage.webp | 60 cm tree; 30 cm shrub; 20 cm beach plant | Opaque overlapping leaf clusters; no alpha or sky; existing solid geometry |
| leaf-litter.webp | 8 cm | Decomposed fragments over soil under trees, not whole leaf or twig props |
| moss.webp | 2 cm | Dense moss cushions and green film |
| palm-bark.webp | 40 cm | Ring scars run horizontally |
| flower-petal.webp | 2 cm | Neutral off-white longitudinal fiber/vein base, game tint as needed |

Texture quality: ultra-low 128x128, low 256x256, medium 512x512, high 1024x1024, ultra 2048x2048. Each file name is identical between tiers. Base color ONLY: no normal, roughness, AO, height, or other maps; retain the current procedural relief. Do not use the art pack to change sky or sea/foam (already maintained by Claude).

## Recommended sequence
1. Six material fixes and procedural sky in v3.0.7; no new art needed for those.
2. Sand + lava rock.
3. Grass blade + tree foliage.
4. Leaf litter + moss + palm bark + flower petal.
5. Benchmark before considering new normal maps. Later use aligned maps for bark, lava rock and forest soil. Defer roughness maps until the land material shader supports them.

Apply one stage on claude-work, test at the same beach/forest/meadow and texture quality, share screenshots and wait for approval before pushing. Monitor actual FPS, frame time, texture residency, memory and loading on the iPhone. Small compressed download does not imply small decoded GPU memory. An uncompressed RGBA8 2048 square texture with mipmaps is ~21.33 MiB; eight new ones add about 170.67 MiB if all remain resident in that form. Keep the Original and lower-tier fallback. Consider per-material residency or GPU-compressed textures separately, only after testing readability and performance.

## Source
The source directory contains the self-contained procedural generator (Node.js; install sharp and @napi-rs/canvas). It is optional and should NOT be copied into the shipped game assets. Run: node generate.cjs /path/to/output. Seed and asset file metadata are in texture-manifest.json.

Artwork is original and intended for the user's projects, with no third-party source textures.

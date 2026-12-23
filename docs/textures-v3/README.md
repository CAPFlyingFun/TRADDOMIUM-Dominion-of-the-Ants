# Environment textures, third pass

Twelve pictures, each in five sizes, each with its height in the same file. For reference: none of this ships with the game.

| Picture | Colour from | Height from |
|---|---|---|
| forest-soil, dry-leaf, green-leaf, tree-bark | the first pack (commit `7ffae64`) | the picture |
| lava-rock, grass-blade, tree-foliage, palm-bark, flower-petal | ChatGPT's pack, `docs/textures-v2` (commit `1f6abe9`) | the picture |
| leaf-litter, moss, sand | drawn here, `lay.c` | drawn, so it is true |

- **`lay.c`** drops thousands of grains, shoots, leaf scraps and stalks onto a square that wraps, each with a height. What lies on top hides what is under it; what is low between things is darker. The litter wears the first pack's soil and dry leaf.
- **`make.py`** runs it at 4096 and halves the result.
- **`pack.py`** writes `public/tex/env/<quality>/`: colour in red, green and blue, height where see-through would be, from half to full so that no browser rounds the colour away. A picture that has no height of its own gets it from Joshua's Local Texture Lab v0.4 (its Convert, ported), stretched to fit.

```
mkdir /tmp/laid && cd /tmp/laid
python3 <repo>/docs/textures-v3/make.py litter moss sand
python3 <repo>/docs/textures-v3/pack.py
```

It needs gcc, and python with numpy, opencv and pillow. How tall each picture is in cm is `tall` in `src/game/ground/materials.ts`.

To use a photograph, make it wrap (Texture Lab does), save it under the same name at the five sizes with its height where see-through would be, and raise `VERSION` in `materials.ts`. Without a height it is simply flat.

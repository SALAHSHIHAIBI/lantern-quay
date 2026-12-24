# Models of the Blender look

Each script makes one model from nothing: `blender -b --factory-startup -P art/goose.py -- src/designs/manchester-blender/models/goose.glb`.
`city.py` makes all the buildings in the middle of the board, and `street.py` the houses, the traffic and what lies on the pub table. Both build with `town.py`.

Set `SHOW=some/path` to get pictures as well. `kit.py` has the shared tools. The game does not need Blender, only the finished `.glb` files.

A detailed version is baked onto a light one, so a model stays near 300 KB and draws in one go.

The buildings, and the brick round the edge of the board (`models/brick.webp`), use three photo textures from Poly Haven, all [CC0](https://polyhaven.com/license), free for any use:
[Factory Brick](https://polyhaven.com/a/factory_brick), [Roof Slates 02](https://polyhaven.com/a/roof_slates_02) and
[Large Sandstone Blocks 01](https://polyhaven.com/a/large_sandstone_blocks_01). To make a building again, put their 1k
`diff`, `nor_gl` and `rough` JPGs in `.work/art/ph/` as `factory_brick-diff.jpg` and so on.

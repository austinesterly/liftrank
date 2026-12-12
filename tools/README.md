# Rebuilding the 3D body

`build_body.mjs` turns BodyParts3D meshes into `body.bin` and `body.json`.

Inputs:
1. `public/models` from https://github.com/ashemag/human-atlas (BodyParts3D 4.0, already simplified, with `atlas.json`).
2. A folder with four STL files from https://github.com/Kevin-Mattheus-Moerman/BodyParts3D (`assets/BodyParts3D_data/stl`): `FMA13358`, `FMA13359` (latissimus dorsi) and `FMA13377`, `FMA13378` (rectus abdominis), which the 4.0 set lacks.

```sh
npm install meshoptimizer@0.21.0
node build_body.mjs <human-atlas>/public/models <stl folder> <output folder>
```

Muscle grouping, triangle budgets and fibre directions are tables at the top of the script.

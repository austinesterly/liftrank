# Credits

## 3D anatomy model (`body.bin`, `body.json`)

BodyParts3D, © The Database Center for Life Science, licensed under Creative Commons Attribution.

- Database and license: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html
- Publication: Mitsuhashi et al. (2009), BodyParts3D: 3D structure database for anatomical concepts. https://doi.org/10.1093/nar/gkn613
- Most meshes come from BodyParts3D 4.0 as packaged by the MIT-licensed [human-atlas](https://github.com/ashemag/human-atlas) project (data CC BY 4.0). The latissimus dorsi and rectus abdominis come from the BodyParts3D 3.0 STL set mirrored in [Kevin-Mattheus-Moerman/BodyParts3D](https://github.com/Kevin-Mattheus-Moerman/BodyParts3D), whose files carry the earlier CC BY-SA 2.1 Japan terms.

Adaptations made for Liftrank: selected the muscles, main bones and tendons that are visible from outside; kept the skin only for the hands and feet, and rebuilt the head as a smooth faceless shape measured from the skin's outline; removed the tendon sheet over the abdomen and pressed three grooves into each rectus abdominis; simplified every mesh; baked ambient shading and fibre directions; grouped muscles into fifteen training groups; quantized and compressed the result.

To respect both source licenses, the adapted model files `body.bin` and `body.json` are shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). This is a simplified educational model of an adult male reference body, not a clinical tool.

## Libraries

- [three.js](https://threejs.org) r160, MIT License (`vendor/three.module.min.js`)
- [meshoptimizer](https://github.com/zeux/meshoptimizer) decoder, MIT License (`vendor/meshopt_decoder.module.js`)
- [html5-qrcode](https://github.com/mebjas/html5-qrcode), Apache-2.0, loaded on demand for barcode scanning

## Food data

Food search uses [USDA FoodData Central](https://fdc.nal.usda.gov/) (public domain) and [Open Food Facts](https://world.openfoodfacts.org/) (Open Database License).

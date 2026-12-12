import { DIM } from '../config/constants.js';

export function addHorizontalCloudStrip(scene, texture, depth) {
    const source = scene.textures.get(texture).getSourceImage();
    const strip = scene.add.tileSprite(0, DIM.HEIGHT, DIM.WIDTH, source.height, texture)
        .setOrigin(0, 1)
        .setDepth(depth);

    // Keep exactly one source tile visible vertically; only X repeats/moves.
    strip.tilePositionY = 0;
    strip.tileScaleY = 1;
    return strip;
}

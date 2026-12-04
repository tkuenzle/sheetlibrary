// ImageTools for Node, so the benchmark shrinks photos with the app's
// shrinkPhoto, at the app's size and quality. The browser's tools are in
// app/photos/shrink.ts.
import sharp from "sharp";

import {
  type Decoded,
  type ImageTools,
  JPEG_QUALITY,
} from "../../app/photos/shrink";

interface NodeImage extends Decoded {
  bytes: Buffer;
}

export const nodeImageTools: ImageTools<NodeImage> = {
  // Turned upright from its orientation tag, as the browser does. Throws for
  // a photo sharp can't read.
  decode: async (photo) => {
    const bytes = Buffer.from(await photo.arrayBuffer());
    const { width, height } = (await sharp(bytes).metadata()).autoOrient;
    return { bytes, width, height, close: () => undefined };
  },
  encode: async (image, width, height) => {
    const jpeg = await sharp(image.bytes, { autoOrient: true })
      .resize(width, height, { fit: "fill" })
      .jpeg({ quality: Math.round(JPEG_QUALITY * 100) })
      .toBuffer();
    return new Blob([new Uint8Array(jpeg)], { type: "image/jpeg" });
  },
};

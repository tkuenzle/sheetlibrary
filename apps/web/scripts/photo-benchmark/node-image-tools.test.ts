import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { LONG_EDGE, shrinkPhoto } from "../../app/photos/shrink";
import { nodeImageTools } from "./node-image-tools";

describe("Node image tools", () => {
  it("shrinks a photo upright to the long edge, as a JPEG", async () => {
    // Stored lying down, 3000 x 2000, with a tag that turns it upright.
    const photo = await sharp({
      create: {
        width: 3000,
        height: 2000,
        channels: 3,
        background: "white",
      },
    })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    const shrunk = await shrinkPhoto(
      new Blob([new Uint8Array(photo)], { type: "image/jpeg" }),
      nodeImageTools,
    );
    expect(shrunk?.type).toBe("image/jpeg");
    const metadata = await sharp(
      Buffer.from(await (shrunk ?? new Blob()).arrayBuffer()),
    ).metadata();
    expect(metadata.format).toBe("jpeg");
    expect([metadata.width, metadata.height]).toEqual([
      Math.round((2000 * LONG_EDGE) / 3000),
      LONG_EDGE,
    ]);
    expect(metadata.orientation).toBeUndefined();
  });

  it("gives nothing for a file that isn't a photo", async () => {
    const text = new Blob(["not a photo"], { type: "image/jpeg" });
    expect(await shrinkPhoto(text, nodeImageTools)).toBeUndefined();
  });
});

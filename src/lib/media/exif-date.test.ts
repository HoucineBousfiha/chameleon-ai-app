/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { exifDate } from "@/lib/media/exif-date";

// When a photo added from the gallery was taken: only a real date counts,
// so nothing shows the time it was added as when it was taken.

const NOW = Date.parse("2026-11-01T12:00:00.000Z");

describe("photo dates from EXIF", () => {
  it("uses the original time with its offset", () => {
    const date = exifDate(
      { DateTimeOriginal: "2026:10:30 14:22:05", OffsetTimeOriginal: "+01:00" },
      NOW,
    );
    assert.equal(date?.toISOString(), "2026-10-30T13:22:05.000Z");
  });

  it("reads the grouped tags iOS returns", () => {
    const date = exifDate(
      {
        "{Exif}": {
          DateTimeOriginal: "2026:10:30 14:22:05",
          OffsetTimeOriginal: "-04:00",
        },
      },
      NOW,
    );
    assert.equal(date?.toISOString(), "2026-10-30T18:22:05.000Z");
  });

  it("reads a time without offset as local time", () => {
    const date = exifDate({ DateTimeOriginal: "2026:10:30 14:22:05" }, NOW);
    assert.equal(date?.getTime(), new Date(2026, 9, 30, 14, 22, 5).getTime());
  });

  it("falls back to the digitized time", () => {
    const date = exifDate(
      { DateTimeDigitized: "2026:10:29 09:00:00", OffsetTime: "+00:00" },
      NOW,
    );
    assert.equal(date?.toISOString(), "2026-10-29T09:00:00.000Z");
  });

  it("refuses missing, malformed, clockless and future dates", () => {
    assert.equal(exifDate(null, NOW), null);
    assert.equal(exifDate({}, NOW), null);
    assert.equal(exifDate({ DateTimeOriginal: "unknown" }, NOW), null);
    assert.equal(
      exifDate({ DateTimeOriginal: "1970:01:01 00:00:00" }, NOW),
      null,
    );
    assert.equal(
      exifDate(
        {
          DateTimeOriginal: "2027:06:01 10:00:00",
          OffsetTimeOriginal: "+00:00",
        },
        NOW,
      ),
      null,
    );
  });
});

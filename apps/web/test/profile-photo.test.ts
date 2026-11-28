import { createHash } from "node:crypto";

import {
  removeProfilePhoto,
  uploadProfilePhoto,
} from "../src/lib/profile-photo";

const image = "data:image/png;base64,iVBORw0KGgo=";
const env = { ...process.env };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

beforeEach(() => {
  process.env.CLOUDINARY_CLOUD_NAME = "demo";
  process.env.CLOUDINARY_API_KEY = "key";
  process.env.CLOUDINARY_API_SECRET = "secret";
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  process.env = { ...env };
  jest.restoreAllMocks();
});

describe("uploadProfilePhoto", () => {
  it("uploads with a valid signature and saves the photo", async () => {
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json({ data: { id: "member-1" } }))
      .mockResolvedValueOnce(
        json({ secure_url: "https://res.cloudinary.com/demo/x.png" }),
      )
      .mockResolvedValueOnce(json({ data: {} }));

    await expect(uploadProfilePhoto("token", image)).resolves.toEqual({
      ok: true,
      url: "https://res.cloudinary.com/demo/x.png",
    });

    const form = fetchMock.mock.calls[1][1]?.body as FormData;
    const expected = createHash("sha1")
      .update(
        `folder=acms/members&overwrite=true&public_id=member-1-profile&timestamp=${form.get("timestamp")}secret`,
      )
      .digest("hex");
    expect(form.get("signature")).toBe(expected);
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({
      profilePhotoUrl: "https://res.cloudinary.com/demo/x.png",
    });
  });

  it("returns Cloudinary's reason instead of a generic failure", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json({ data: { id: "member-1" } }))
      .mockResolvedValueOnce(
        json({ error: { message: "Invalid Signature" } }, 401),
      );

    await expect(uploadProfilePhoto("token", image)).resolves.toEqual({
      ok: false,
      error: "The photo service refused the request: Invalid Signature.",
    });
  });

  it("explains when Cloudinary cannot be reached", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json({ data: { id: "member-1" } }))
      .mockRejectedValueOnce(new TypeError("fetch failed"));

    const result = await uploadProfilePhoto("token", image);
    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.error).toMatch(/could not be reached/);
  });

  it("returns the API's reason when saving fails", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json({ data: { id: "member-1" } }))
      .mockResolvedValueOnce(
        json({ secure_url: "https://res.cloudinary.com/demo/x.png" }),
      )
      .mockResolvedValueOnce(
        json({ message: "Use an uploaded Cloudinary image." }, 400),
      );

    await expect(uploadProfilePhoto("token", image)).resolves.toEqual({
      ok: false,
      error: "Use an uploaded Cloudinary image.",
    });
  });

  it("flags a missing configuration and an expired session", async () => {
    delete process.env.CLOUDINARY_API_SECRET;
    const missing = await uploadProfilePhoto("token", image);
    expect(!missing.ok && missing.error).toMatch(/aren't set up/);

    process.env.CLOUDINARY_API_SECRET = "secret";
    jest.spyOn(globalThis, "fetch").mockResolvedValueOnce(json({}, 401));
    await expect(uploadProfilePhoto("token", image)).resolves.toMatchObject({
      ok: false,
      signedOut: true,
    });
  });

  it("rejects files that are not small images before calling anything", async () => {
    const fetchMock = jest.spyOn(globalThis, "fetch");
    const result = await uploadProfilePhoto(
      "token",
      "data:text/plain;base64,aGk=",
    );
    expect(result.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("removeProfilePhoto", () => {
  it("destroys the Cloudinary image and clears the saved reference", async () => {
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json({ data: { id: "member-1" } }))
      .mockResolvedValueOnce(json({ result: "ok" }))
      .mockResolvedValueOnce(json({ data: {} }));

    await expect(removeProfilePhoto("token")).resolves.toEqual({
      ok: true,
      url: null,
    });
    const form = fetchMock.mock.calls[1][1]?.body as FormData;
    expect(form.get("public_id")).toBe("acms/members/member-1-profile");
  });
});

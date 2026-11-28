import {
  removeProfilePhoto,
  uploadProfilePhoto,
} from "../src/lib/profile-photo";

const image = "data:image/png;base64,iVBORw0KGgo=";
const api = "http://localhost:4000/api/v1";
const stored = {
  key: "2026/11/photo.webp",
  url: "https://acms.test/media/2026/11/photo.webp",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

beforeEach(() => {
  delete process.env.API_URL;
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe("uploadProfilePhoto", () => {
  it("uploads to the church server, then saves the photo", async () => {
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json({ success: true, data: stored }))
      .mockResolvedValueOnce(json({ data: {} }));

    await expect(uploadProfilePhoto("token", image)).resolves.toEqual({
      ok: true,
      url: stored.url,
    });

    const [uploadUrl, upload] = fetchMock.mock.calls[0];
    expect(uploadUrl).toBe(`${api}/media`);
    expect(upload?.headers).toEqual({ Authorization: "Bearer token" });
    const form = upload?.body as FormData;
    expect(form.get("purpose")).toBe("PROFILE_PHOTO");
    expect((form.get("file") as Blob).type).toBe("image/png");
    expect(fetchMock.mock.calls[1][0]).toBe(`${api}/members/me/profile-photo`);
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      profilePhotoUrl: stored.url,
    });
  });

  it("returns the server's reason when the upload is refused", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        json({ message: "This file is not a readable image." }, 400),
      );
    await expect(uploadProfilePhoto("token", image)).resolves.toEqual({
      ok: false,
      error: "This file is not a readable image.",
    });
  });

  it("explains when the server cannot be reached", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new TypeError("fetch failed"));
    const result = await uploadProfilePhoto("token", image);
    expect(!result.ok && result.error).toMatch(/could not be reached/);
  });

  it("returns the API's reason when saving fails", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json({ success: true, data: stored }))
      .mockResolvedValueOnce(
        json({ message: "Images must be uploaded through ACMS." }, 400),
      );
    await expect(uploadProfilePhoto("token", image)).resolves.toEqual({
      ok: false,
      error: "Images must be uploaded through ACMS.",
    });
  });

  it("flags an expired session", async () => {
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
  it("clears the saved reference; the API deletes the file", async () => {
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json({ data: {} }));
    await expect(removeProfilePhoto("token")).resolves.toEqual({
      ok: true,
      url: null,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      profilePhotoUrl: null,
    });
  });
});

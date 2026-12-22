import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RoomStudio } from "@/components/room-capture";
import { CAPTURE_COLUMNS } from "@/lib/capture-plan";

vi.mock("@/components/room-capture/capture-utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/room-capture/capture-utils")>()),
  captureFullStill: vi.fn(async () => ({ image: new Blob(["still"], { type: "image/jpeg" }), thumbnailUrl: "blob:still" })),
}));

const getUserMedia = vi.fn();
let currentTrack: { zoom: number; deviceId: string };

function openCamera(constraints: MediaStreamConstraints) {
  const { deviceId } = constraints.video as { deviceId?: { exact: string } };
  // Like a real phone, every new track starts on the default lens at 1x.
  const state = { zoom: 1, deviceId: deviceId?.exact ?? "main" };
  currentTrack = state;
  const track = {
    stop: vi.fn(),
    getCapabilities: () => ({ zoom: { min: 0.6, max: 4, step: 0.1 } }),
    getSettings: () => ({ ...state }),
    applyConstraints: async ({ advanced }: { advanced?: { zoom?: number }[] }) => {
      state.zoom = advanced?.[0]?.zoom ?? state.zoom;
    },
  };
  return Promise.resolve({ getTracks: () => [track], getVideoTracks: () => [track] });
}

describe("RoomStudio retakes", () => {
  beforeEach(() => {
    getUserMedia.mockImplementation(openCamera);
    vi.stubGlobal("isSecureContext", true);
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia,
        enumerateDevices: async () => [
          { deviceId: "main", kind: "videoinput", label: "Back Main Camera" },
          { deviceId: "ultra", kind: "videoinput", label: "Ultra Wide Camera" },
        ],
      },
    });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(1440);
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, "mediaDevices");
  });

  it("reopens the same lens and zoom when a photo is retaken after the scan", async () => {
    const user = userEvent.setup();
    render(<RoomStudio />);
    await user.click(screen.getByRole("button", { name: /^Quick/ }));
    await user.click(screen.getByRole("button", { name: /Start room scan/i }));

    await user.selectOptions(await screen.findByLabelText("Camera lens"), "ultra");
    await waitFor(() => expect(currentTrack.deviceId).toBe("ultra"));
    await user.click(await screen.findByRole("button", { name: "Zoom out" }));
    await user.click(screen.getByRole("button", { name: "Zoom out" }));
    await waitFor(() => expect(currentTrack.zoom).toBe(0.8));

    await user.click(screen.getByRole("button", { name: /^Manual/ }));
    await user.click(screen.getByRole("button", { name: "Begin eye-level capture" }));
    for (let photo = 1; photo <= CAPTURE_COLUMNS; photo += 1) {
      await user.click(await screen.findByRole("button", { name: `Capture target ${photo}` }));
    }
    await screen.findByRole("button", { name: /Build my 360/ });
    const camerasOpened = getUserMedia.mock.calls.length;

    await user.click(screen.getByRole("button", { name: "Retake Eye level direction 4" }));
    await screen.findByRole("button", { name: "Retake direction 4" });

    expect(getUserMedia).toHaveBeenCalledTimes(camerasOpened + 1);
    expect(currentTrack).toEqual({ deviceId: "ultra", zoom: 0.8 });
    expect(screen.getByLabelText("Camera lens")).toHaveValue("ultra");
    expect(screen.getByText("0.8×")).toBeInTheDocument();
  });
});

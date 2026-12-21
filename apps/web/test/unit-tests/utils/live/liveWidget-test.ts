/*
Copyright 2026 Buzzlabs

SPDX-License-Identifier: AGPL-3.0-only OR GPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type MatrixClient } from "matrix-js-sdk/src/matrix";
import { mocked } from "jest-mock";

import Modal from "../../../../src/Modal";
import QuestionDialog from "../../../../src/components/views/dialogs/QuestionDialog";
import ErrorDialog from "../../../../src/components/views/dialogs/ErrorDialog";
import { stopYoutubeBroadcast } from "../../../../src/utils/admin/roomFeatures";
import { confirmAndStopLive, type LiveInfo } from "../../../../src/utils/live/liveWidget";

jest.mock("../../../../src/utils/admin/roomFeatures");

const ROOM_ID = "!room:example.org";

const fixedLive: LiveInfo = { title: "Live", url: "https://example.org/live.m3u8", provider: "fixed" };
const youtubeLive: LiveInfo = {
    title: "Live",
    url: "https://www.youtube.com/watch?v=abc",
    provider: "youtube",
    videoId: "abc",
};

type DialogHandle = ReturnType<typeof Modal.createDialog>;

function dialogAnswer(...answer: unknown[]): DialogHandle {
    return { finished: Promise.resolve(answer) } as unknown as DialogHandle;
}

describe("confirmAndStopLive", () => {
    let sendStateEvent: jest.Mock;
    let client: MatrixClient;
    let createDialog: jest.SpyInstance;

    beforeEach(() => {
        sendStateEvent = jest.fn().mockResolvedValue({});
        client = { sendStateEvent } as unknown as MatrixClient;
        mocked(stopYoutubeBroadcast).mockResolvedValue(undefined as never);
        createDialog = jest.spyOn(Modal, "createDialog").mockReturnValue(dialogAnswer(false));
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("does nothing when the confirmation is cancelled", async () => {
        createDialog.mockReturnValueOnce(dialogAnswer(false));

        await expect(confirmAndStopLive(client, ROOM_ID, youtubeLive)).resolves.toBe(false);

        expect(stopYoutubeBroadcast).not.toHaveBeenCalled();
        expect(sendStateEvent).not.toHaveBeenCalled();
    });

    it("removes the widget of a fixed channel live without calling YouTube", async () => {
        createDialog.mockReturnValueOnce(dialogAnswer(true));

        await expect(confirmAndStopLive(client, ROOM_ID, fixedLive)).resolves.toBe(true);

        expect(stopYoutubeBroadcast).not.toHaveBeenCalled();
        expect(sendStateEvent).toHaveBeenCalledWith(ROOM_ID, "im.vector.modular.widgets", {}, "live_widget");
    });

    it("ends the YouTube broadcast before removing the widget", async () => {
        createDialog.mockReturnValueOnce(dialogAnswer(true));

        await expect(confirmAndStopLive(client, ROOM_ID, youtubeLive)).resolves.toBe(true);

        expect(stopYoutubeBroadcast).toHaveBeenCalledWith(ROOM_ID);
        expect(mocked(stopYoutubeBroadcast).mock.invocationCallOrder[0]).toBeLessThan(
            sendStateEvent.mock.invocationCallOrder[0],
        );
    });

    it("keeps the widget and shows the reason when YouTube refuses", async () => {
        mocked(stopYoutubeBroadcast).mockRejectedValue(new Error("Only admins can stop a broadcast"));
        createDialog.mockReturnValueOnce(dialogAnswer(true)).mockReturnValueOnce(dialogAnswer(false));

        await expect(confirmAndStopLive(client, ROOM_ID, youtubeLive)).resolves.toBe(false);

        expect(sendStateEvent).not.toHaveBeenCalled();
        expect(createDialog).toHaveBeenNthCalledWith(
            2,
            QuestionDialog,
            expect.objectContaining({
                button: "Remover só do Element",
                description: expect.stringContaining("Only admins can stop a broadcast"),
            }),
        );
    });

    it("removes only the widget when the user chooses to after a YouTube failure", async () => {
        mocked(stopYoutubeBroadcast).mockRejectedValue(new Error("boom"));
        createDialog.mockReturnValueOnce(dialogAnswer(true)).mockReturnValueOnce(dialogAnswer(true));

        await expect(confirmAndStopLive(client, ROOM_ID, youtubeLive)).resolves.toBe(true);

        expect(sendStateEvent).toHaveBeenCalledTimes(1);
        expect(sendStateEvent).toHaveBeenCalledWith(ROOM_ID, "im.vector.modular.widgets", {}, "live_widget");
    });

    it("shows an error when removing a fixed channel live fails", async () => {
        sendStateEvent.mockRejectedValue(new Error("no permission"));
        createDialog.mockReturnValueOnce(dialogAnswer(true));

        await expect(confirmAndStopLive(client, ROOM_ID, fixedLive)).resolves.toBe(false);

        expect(createDialog).toHaveBeenNthCalledWith(
            2,
            ErrorDialog,
            expect.objectContaining({ description: expect.stringContaining("no permission") }),
        );
    });
});

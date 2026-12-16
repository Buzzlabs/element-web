/*
Copyright 2026 Buzzlabs

SPDX-License-Identifier: AGPL-3.0-only OR GPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { render, screen } from "jest-matrix-react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { mocked } from "jest-mock";

import StreamConfigDialog from "../../../../../src/components/views/dialogs/StreamConfigDialog";
import { getStream, setStream } from "../../../../../src/utils/admin/roomFeatures";

jest.mock("../../../../../src/utils/admin/roomFeatures");

const ROOM_ID = "!room:example.org";

describe("StreamConfigDialog", () => {
    const onFinished = jest.fn();

    beforeEach(() => {
        jest.resetAllMocks();
        mocked(setStream).mockResolvedValue(undefined as never);
    });

    function mockStream(provider: "fixed" | "youtube", playbackUrl = ""): void {
        mocked(getStream).mockResolvedValue({
            provider,
            playback_url: playbackUrl,
        } as Awaited<ReturnType<typeof getStream>>);
    }

    async function renderDialog(): Promise<void> {
        render(<StreamConfigDialog roomId={ROOM_ID} onFinished={onFinished} />);
        await screen.findByRole("button", { name: "Salvar" });
    }

    it("opens on the saved YouTube tab", async () => {
        mockStream("youtube");
        await renderDialog();
        expect(screen.getByRole("tab", { name: "YouTube" })).toHaveAttribute("aria-selected", "true");
    });

    it("opens on the fixed channel tab with the saved URL", async () => {
        mockStream("fixed", "https://example.org/live.m3u8");
        await renderDialog();
        expect(screen.getByRole("tab", { name: "Canal próprio" })).toHaveAttribute("aria-selected", "true");
        expect(screen.getByRole("textbox")).toHaveValue("https://example.org/live.m3u8");
    });

    it("refuses to save an empty HLS URL", async () => {
        mockStream("fixed");
        await renderDialog();
        await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
        expect(screen.getByRole("alert")).toHaveTextContent("Informe a URL de reprodução (HLS).");
        expect(setStream).not.toHaveBeenCalled();
        expect(onFinished).not.toHaveBeenCalled();
    });

    it("saves the fixed channel with its trimmed URL", async () => {
        mockStream("fixed");
        await renderDialog();
        await userEvent.type(screen.getByRole("textbox"), "  https://example.org/live.m3u8  ");
        await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
        expect(setStream).toHaveBeenCalledWith(ROOM_ID, "https://example.org/live.m3u8", "fixed");
        expect(onFinished).toHaveBeenCalledWith(true);
    });

    it("saves YouTube without a URL", async () => {
        mockStream("youtube");
        await renderDialog();
        await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
        expect(setStream).toHaveBeenCalledWith(ROOM_ID, "", "youtube");
        expect(onFinished).toHaveBeenCalledWith(true);
    });

    it("shows the error and stays open when saving fails", async () => {
        mockStream("youtube");
        mocked(setStream).mockRejectedValue(new Error("boom"));
        await renderDialog();
        await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("boom");
        expect(onFinished).not.toHaveBeenCalled();
    });
});

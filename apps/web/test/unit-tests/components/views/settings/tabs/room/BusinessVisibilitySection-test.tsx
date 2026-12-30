/*
Copyright 2026 Buzzlabs

SPDX-License-Identifier: AGPL-3.0-only OR GPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import React from "react";
import { fireEvent, render, screen } from "jest-matrix-react";
import { Room } from "matrix-js-sdk/src/matrix";
import { mocked } from "jest-mock";
import { Form } from "@vector-im/compound-web";

import { BusinessVisibilitySection } from "../../../../../../../src/components/views/settings/tabs/room/BusinessVisibilitySection";
import ErrorDialog from "../../../../../../../src/components/views/dialogs/ErrorDialog";
import Modal from "../../../../../../../src/Modal";
import { changePrice, changeVisibility, getRoomVisibility } from "../../../../../../../src/utils/admin/roomBusiness";
import { stubClient } from "../../../../../../test-utils";

jest.mock("../../../../../../../src/hooks/useIsAdmin", () => ({ useIsAdmin: () => true }));
jest.mock("../../../../../../../src/utils/admin/roomBusiness");

describe("<BusinessVisibilitySection />", () => {
    const invalidFormat = "Invalid price. Use a value like 10.50.";
    const greaterThanZero = "Choose a value greater than zero.";
    const roomId = "!room:server.org";

    let createDialog: jest.SpyInstance;

    beforeEach(() => {
        jest.clearAllMocks();
        createDialog = jest
            .spyOn(Modal, "createDialog")
            .mockReturnValue({ finished: new Promise(() => {}), close: jest.fn() } as unknown as ReturnType<
                typeof Modal.createDialog
            >);
    });

    afterEach(() => {
        createDialog.mockRestore();
    });

    const renderSection = async (info: { visible: boolean; price: number }): Promise<HTMLElement> => {
        mocked(getRoomVisibility).mockResolvedValue({ room_id: roomId, access_type: "private", ...info });
        const room = new Room(roomId, stubClient(), "@alice:server.org");
        render(
            <Form.Root>
                <BusinessVisibilitySection room={room} />
            </Form.Root>,
        );
        return screen.findByRole("textbox");
    };

    it("tells the admin how to type a price when the text cannot be read on save", async () => {
        const field = await renderSection({ visible: true, price: 1000 });

        fireEvent.change(field, { target: { value: "abc" } });
        fireEvent.click(screen.getByRole("button", { name: "Save price" }));

        expect(createDialog).toHaveBeenCalledWith(ErrorDialog, expect.objectContaining({ description: invalidFormat }));
        expect(changePrice).not.toHaveBeenCalled();
    });

    it("asks for a value greater than zero when the price is zero on save", async () => {
        const field = await renderSection({ visible: true, price: 1000 });

        fireEvent.change(field, { target: { value: "0" } });
        fireEvent.click(screen.getByRole("button", { name: "Save price" }));

        expect(createDialog).toHaveBeenCalledWith(
            ErrorDialog,
            expect.objectContaining({ description: greaterThanZero }),
        );
        expect(changePrice).not.toHaveBeenCalled();
    });

    it("saves the price typed with a decimal comma in cents", async () => {
        const field = await renderSection({ visible: true, price: 1000 });

        fireEvent.change(field, { target: { value: "19,99" } });
        fireEvent.click(screen.getByRole("button", { name: "Save price" }));

        expect(changePrice).toHaveBeenCalledWith(roomId, 1999);
        expect(createDialog).not.toHaveBeenCalled();
    });

    it("tells the admin how to type a price when the text cannot be read on the visibility toggle", async () => {
        const field = await renderSection({ visible: false, price: 0 });

        fireEvent.change(field, { target: { value: "abc" } });
        fireEvent.click(screen.getByRole("switch"));

        expect(createDialog).toHaveBeenCalledWith(ErrorDialog, expect.objectContaining({ description: invalidFormat }));
        expect(changeVisibility).not.toHaveBeenCalled();
    });
});

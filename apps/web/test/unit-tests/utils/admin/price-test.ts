/*
Copyright 2026 Buzzlabs

SPDX-License-Identifier: AGPL-3.0-only OR GPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { reaisToCents } from "../../../../src/utils/admin/price";

describe("reaisToCents", () => {
    it.each([
        ["0", 0],
        ["10", 1000],
        ["10,50", 1050],
        ["10.50", 1050],
        ["19.99", 1999],
        ["0,29", 29],
        [" 5 ", 500],
        [".5", 50],
    ])("converts %p to %p cents", (input, expected) => {
        expect(reaisToCents(input)).toBe(expected);
    });

    it.each(["", "abc", "-1", "1e3", "0x10", "1,2,3", "10 20", "1.000", "1.000,50", "1,005", "0,001", "R$ 10", "10,"])(
        "rejects %p",
        (input) => {
            expect(reaisToCents(input)).toBeNull();
        },
    );
});

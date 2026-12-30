/*
Copyright 2026 Buzzlabs

SPDX-License-Identifier: AGPL-3.0-only OR GPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

/**
 * Converts a price typed in reais (e.g. "10,50" or "10.5") into integer cents.
 *
 * Returns null when the text is not a valid non-negative amount with at most
 * two decimals. Anything that cannot be represented exactly is rejected rather
 * than guessed: "1.000" could mean one real or one thousand, and "0,001" is a
 * sub-cent amount. The rounding happens after the multiplication, so values such
 * as "19.99" do not end up as 1998.9999999999998.
 */
export function reaisToCents(input: string): number | null {
    const normalized = input.trim().replace(",", ".");
    if (!/^(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(normalized)) return null;

    return Math.round(Number(normalized) * 100);
}

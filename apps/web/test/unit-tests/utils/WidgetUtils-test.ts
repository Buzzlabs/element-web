/*
Copyright 2024 New Vector Ltd.
Copyright 2022 Oliver Sand
Copyright 2022 Nordeck IT + Consulting GmbH.

SPDX-License-Identifier: AGPL-3.0-only OR GPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type MatrixClient } from "matrix-js-sdk/src/matrix";
import { CallType } from "matrix-js-sdk/src/webrtc/call";

import WidgetUtils from "../../../src/utils/WidgetUtils";
import SdkConfig from "../../../src/SdkConfig";
import DMRoomMap from "../../../src/utils/DMRoomMap";
import { mockPlatformPeg } from "../../test-utils";

describe("getLocalJitsiWrapperUrl", () => {
    beforeEach(() => {
        Object.defineProperty(window, "location", {
            value: {
                origin: "https://app.element.io",
                pathname: "",
            },
        });
    });

    it("should generate jitsi URL (for defaults)", () => {
        mockPlatformPeg();

        expect(WidgetUtils.getLocalJitsiWrapperUrl()).toEqual(
            "https://app.element.io/jitsi.html" +
                "#conferenceDomain=$domain" +
                "&conferenceId=$conferenceId" +
                "&isAudioOnly=$isAudioOnly" +
                "&startWithAudioMuted=$startWithAudioMuted" +
                "&startWithVideoMuted=$startWithVideoMuted" +
                "&isVideoChannel=$isVideoChannel" +
                "&displayName=$matrix_display_name" +
                "&avatarUrl=$matrix_avatar_url" +
                "&userId=$matrix_user_id" +
                "&roomId=$matrix_room_id" +
                "&theme=$theme" +
                "&roomName=$roomName" +
                "&supportsScreensharing=true" +
                "&language=$org.matrix.msc2873.client_language",
        );
    });
});

describe("deterministicJitsiConferenceId", () => {
    it("builds <localpart>-<room-slug>", () => {
        expect(WidgetUtils.deterministicJitsiConferenceId("@matheus:matrix.buzzlabs.com.br", "Weekly Produto")).toEqual(
            "matheus-weekly-produto",
        );
    });

    it("strips accents and symbols from the room name", () => {
        expect(WidgetUtils.deterministicJitsiConferenceId("@ana:x.br", "Operação & Vendas!")).toEqual(
            "ana-operacao-vendas",
        );
    });

    it("returns null when there is no usable room name", () => {
        expect(WidgetUtils.deterministicJitsiConferenceId("@ana:x.br", undefined)).toBeNull();
        expect(WidgetUtils.deterministicJitsiConferenceId("@ana:x.br", "!!!")).toBeNull();
    });

    it("builds only the room slug when perRoom", () => {
        expect(WidgetUtils.deterministicJitsiConferenceId("@ana:x.br", "Clube Protótipo/Produto", true)).toEqual(
            "clube-prototipo-produto",
        );
    });

    it("returns null for perRoom when the slug is empty", () => {
        expect(WidgetUtils.deterministicJitsiConferenceId("@ana:x.br", "!!!", true)).toBeNull();
    });

    it("caps perRoom at 60 characters without a trailing dash", () => {
        expect(WidgetUtils.deterministicJitsiConferenceId("@ana:x.br", "a".repeat(59) + " b c", true)).toEqual(
            "a".repeat(59),
        );
    });
});

describe("roomOwnName", () => {
    const roomId = "!room:x.br";
    const clientWithName = (name: unknown): MatrixClient =>
        ({
            getRoom: () => ({
                currentState: {
                    getStateEvents: (type: string, key: string) =>
                        type === "m.room.name" && key === "" && name !== undefined
                            ? { getContent: () => ({ name }) }
                            : null,
                },
            }),
        }) as unknown as MatrixClient;
    const setDm = (userId: string | undefined): void => {
        jest.spyOn(DMRoomMap, "shared").mockReturnValue({
            getUserIdForRoomId: () => userId,
        } as unknown as DMRoomMap);
    };

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("returns the explicit name of a room that is not a DM", () => {
        setDm(undefined);
        expect(WidgetUtils.roomOwnName(clientWithName("Geral"), roomId)).toEqual("Geral");
    });

    it("returns null for a DM, even one with an explicit name", () => {
        setDm("@bia:x.br");
        expect(WidgetUtils.roomOwnName(clientWithName("Geral"), roomId)).toBeNull();
    });

    it("returns null without an m.room.name event or with a blank name", () => {
        setDm(undefined);
        expect(WidgetUtils.roomOwnName(clientWithName(undefined), roomId)).toBeNull();
        expect(WidgetUtils.roomOwnName(clientWithName(""), roomId)).toBeNull();
        expect(WidgetUtils.roomOwnName(clientWithName("   "), roomId)).toBeNull();
        expect(WidgetUtils.roomOwnName(clientWithName(42), roomId)).toBeNull();
    });

    it("returns null when the client does not know the room", () => {
        setDm(undefined);
        expect(WidgetUtils.roomOwnName({ getRoom: () => null } as unknown as MatrixClient, roomId)).toBeNull();
    });
});

describe("jitsiWidgetAuth", () => {
    afterEach(() => {
        SdkConfig.reset();
    });

    it("prefers the config override over well-known discovery", async () => {
        SdkConfig.put({ jitsi_widget: { auth: "buzzlabs-jwt" } });
        await expect(WidgetUtils.jitsiWidgetAuth()).resolves.toEqual("buzzlabs-jwt");
    });

    it("falls back to Jitsi well-known auth without config", async () => {
        await expect(WidgetUtils.jitsiWidgetAuth()).resolves.toBeUndefined();
    });
});

describe("maybeInviteScribeBot", () => {
    afterEach(() => {
        SdkConfig.reset();
    });

    const mkClient = (): { invite: jest.Mock } & Pick<MatrixClient, "getUserId"> => ({
        invite: jest.fn().mockResolvedValue({}),
        getUserId: () => "@me:matrix.buzzlabs.com.br",
    });

    it("invites the configured bot", async () => {
        SdkConfig.put({ jitsi_widget: { scribe_bot_mxid: "@scribe:matrix.buzzlabs.com.br" } });
        const client = mkClient();
        await WidgetUtils.maybeInviteScribeBot(client as unknown as MatrixClient, "!room:x");
        expect(client.invite).toHaveBeenCalledWith("!room:x", "@scribe:matrix.buzzlabs.com.br");
    });

    it("does nothing without config", async () => {
        const client = mkClient();
        await WidgetUtils.maybeInviteScribeBot(client as unknown as MatrixClient, "!room:x");
        expect(client.invite).not.toHaveBeenCalled();
    });

    it("swallows invite failures (already invited / no permission)", async () => {
        SdkConfig.put({ jitsi_widget: { scribe_bot_mxid: "@scribe:matrix.buzzlabs.com.br" } });
        const client = mkClient();
        client.invite.mockRejectedValue(new Error("403"));
        await expect(
            WidgetUtils.maybeInviteScribeBot(client as unknown as MatrixClient, "!room:x"),
        ).resolves.toBeUndefined();
    });
});

describe("addJitsiWidget conference name", () => {
    const roomId = "!room:x.br";
    const mkClient = (ownName: string | undefined, displayName: string): MatrixClient =>
        ({
            getSafeUserId: () => "@ana:x.br",
            getUserId: () => "@ana:x.br",
            getRoom: () => ({
                name: displayName,
                currentState: {
                    getStateEvents: () => (ownName === undefined ? null : { getContent: () => ({ name: ownName }) }),
                },
            }),
        }) as unknown as MatrixClient;
    const confIdFor = async (client: MatrixClient, dmUserId?: string): Promise<string> => {
        jest.spyOn(DMRoomMap, "shared").mockReturnValue({
            getUserIdForRoomId: () => dmUserId,
        } as unknown as DMRoomMap);
        const setRoomWidget = jest.spyOn(WidgetUtils, "setRoomWidget").mockResolvedValue(undefined);
        await WidgetUtils.addJitsiWidget(client, roomId, CallType.Video, "Jitsi", false);
        return (setRoomWidget.mock.lastCall![6] as { conferenceId: string }).conferenceId;
    };

    beforeEach(() => {
        mockPlatformPeg();
        jest.spyOn(WidgetUtils, "jitsiWidgetAuth").mockResolvedValue("buzzlabs-jwt");
    });

    afterEach(() => {
        SdkConfig.reset();
        jest.restoreAllMocks();
    });

    it("uses only the room slug for a room with a name of its own", async () => {
        SdkConfig.put({ jitsi_widget: { deterministic_conference_names: true } });
        await expect(confIdFor(mkClient("Clube Protótipo/Produto", "Clube Protótipo/Produto"))).resolves.toEqual(
            "clube-prototipo-produto",
        );
    });

    it("keeps the caller prefix in a DM", async () => {
        SdkConfig.put({ jitsi_widget: { deterministic_conference_names: true } });
        await expect(confIdFor(mkClient(undefined, "Wagner Martins"), "@wagner:x.br")).resolves.toEqual(
            "ana-wagner-martins",
        );
        // Even a DM that was given an explicit name: the DM check is what keeps the prefix.
        await expect(confIdFor(mkClient("Planejamento", "Planejamento"), "@wagner:x.br")).resolves.toEqual(
            "ana-planejamento",
        );
    });

    it("keeps the caller prefix in a room without a name of its own", async () => {
        SdkConfig.put({ jitsi_widget: { deterministic_conference_names: true } });
        await expect(confIdFor(mkClient(undefined, "Bia, Caio e Duda"))).resolves.toEqual("ana-bia-caio-e-duda");
    });

    it("keeps the random name without the config option", async () => {
        // The random suffix is empty under the test crypto mock.
        await expect(confIdFor(mkClient("Geral", "Geral"))).resolves.toMatch(/^Jitsi/);
    });
});

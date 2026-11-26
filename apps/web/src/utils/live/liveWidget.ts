import { useEffect, useState } from "react";
import { type Room, type MatrixClient, RoomStateEvent, MatrixEvent } from "matrix-js-sdk/src/matrix";

const LIVE_WIDGET_TYPE = "im.vector.modular.widgets";
const LIVE_WIDGET_STATE_KEY = "live_widget";

export type LiveProvider = "fixed" | "youtube";

export interface LiveInfo {
    title: string;
    url: string;
    provider: LiveProvider;
    videoId?: string;
}

export async function startLive(
    client: MatrixClient,
    roomId: string,
    title: string,
    playbackUrl: string,
    options: { provider?: LiveProvider; videoId?: string } = {},
): Promise<void> {
    const userId = client.getUserId();
    if (!userId) {
        throw new Error("startLive: no logged-in user");
    }

    await client.sendStateEvent(
        roomId,
        LIVE_WIDGET_TYPE,
        {
            type: "live_stream",
            title,
            url: playbackUrl,
            provider: options.provider ?? "fixed",
            videoId: options.videoId,
            creatorUserId: userId,
        } as any,
        LIVE_WIDGET_STATE_KEY,
    );
}

export async function stopLive(client: MatrixClient, roomId: string): Promise<void> {
    await client.sendStateEvent(roomId, LIVE_WIDGET_TYPE, {}, LIVE_WIDGET_STATE_KEY);
}

export function getLiveWidget(
    client: MatrixClient,
    roomId: string,
): LiveInfo | null {
    const room = client.getRoom(roomId);
    if (!room) return null;

    const ev = room.currentState.getStateEvents(LIVE_WIDGET_TYPE, LIVE_WIDGET_STATE_KEY);
    if (!ev) return null;

    const content = ev.getContent();
    if (!content?.url) return null; // widget "vazio" = live encerrada

    return {
        title: content.title ?? "Live",
        url: content.url,
        provider: content.provider === "youtube" ? "youtube" : "fixed",
        videoId: content.videoId,
    };
}

export function useRoomIsLive(client: MatrixClient, room: Room): boolean {
    const [isLive, setIsLive] = useState<boolean>(() => !!getLiveWidget(client, room.roomId));

    useEffect(() => {
        const refresh = (): void => setIsLive(!!getLiveWidget(client, room.roomId));
        refresh();

        const onState = (event: MatrixEvent): void => {
            if (event.getRoomId() === room.roomId) refresh();
        };

        client.on(RoomStateEvent.Events, onState);
        return () => {
            client.off(RoomStateEvent.Events, onState);
        };
    }, [client, room.roomId]);

    return isLive;
}
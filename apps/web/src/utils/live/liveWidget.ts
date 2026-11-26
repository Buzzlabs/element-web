import { useEffect, useState } from "react";
import { type Room, type MatrixClient, RoomStateEvent, MatrixEvent } from "matrix-js-sdk/src/matrix";
import { logger } from "matrix-js-sdk/src/logger";

import Modal from "../../Modal";
import QuestionDialog from "../../components/views/dialogs/QuestionDialog";
import ErrorDialog from "../../components/views/dialogs/ErrorDialog";
import { stopYoutubeBroadcast } from "../admin/roomFeatures";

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

function describeError(e: unknown): string {
    return e instanceof Error ? e.message : String(e);
}

/**
 * Asks for confirmation and ends the live. For YouTube lives the broadcast is
 * ended on YouTube first; if that fails, the user can still remove only the
 * widget from Element. Returns true when the widget was removed.
 */
export async function confirmAndStopLive(client: MatrixClient, roomId: string, live: LiveInfo): Promise<boolean> {
    const isYoutube = live.provider === "youtube";

    const { finished } = Modal.createDialog(QuestionDialog, {
        title: "Encerrar transmissão?",
        description: isYoutube
            ? "Isso vai encerrar a transmissão no YouTube para todos os espectadores, inclusive fora do Element. " +
              "Essa ação não pode ser desfeita."
            : "Tem certeza que deseja encerrar a transmissão ao vivo?",
        button: "Encerrar",
    });
    const [confirmed] = await finished;
    if (!confirmed) return false;

    try {
        if (isYoutube) await stopYoutubeBroadcast(roomId);
        await stopLive(client, roomId);
        return true;
    } catch (e) {
        logger.error("Falha ao encerrar transmissão:", e);
        const reason = describeError(e);

        if (!isYoutube) {
            Modal.createDialog(ErrorDialog, {
                title: "Erro",
                description: `Não foi possível encerrar a transmissão (${reason}). Tente novamente.`,
            });
            return false;
        }

        const { finished: removeFinished } = Modal.createDialog(QuestionDialog, {
            title: "Erro ao encerrar no YouTube",
            description:
                `Não foi possível encerrar a transmissão (${reason}). Tente novamente, ou encerre ` +
                "manualmente pelo YouTube Studio. Você também pode remover só do Element: a " +
                "transmissão pode continuar no ar no YouTube.",
            button: "Remover só do Element",
            cancelButton: "Fechar",
        });
        const [removeOnly] = await removeFinished;
        if (!removeOnly) return false;

        try {
            await stopLive(client, roomId);
            return true;
        } catch (e2) {
            logger.error("Falha ao remover a transmissão do Element:", e2);
            Modal.createDialog(ErrorDialog, {
                title: "Erro",
                description: `Não foi possível remover a transmissão do Element (${describeError(e2)}).`,
            });
            return false;
        }
    }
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
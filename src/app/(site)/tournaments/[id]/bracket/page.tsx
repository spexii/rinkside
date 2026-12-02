import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { guarded, requestContext } from "@/app/serviceContext";
import type { BracketSeries } from "@/domain/playoffs/bracket";
import { GameType } from "@/domain/playoffs/gameType";
import { roundKey } from "@/i18n/rounds";
import { titled } from "@/i18n/server";
import { getBracketView, type BracketPlayer } from "@/services/bracket";
import { cn } from "./cn";

export const generateMetadata = titled("bracket");

/** "Jori K." for a narrow card. */
function shortName(name: string): string {
  const parts = name.trim().split(" ");
  return parts.length > 1 ? `${parts[0]} ${[...parts[parts.length - 1]][0]}.` : name;
}

function Slot({ slot, winner, index, players, winnerLabel }: { slot: BracketSeries["slots"][number]; winner: 0 | 1 | null; index: number; players: Record<number, BracketPlayer>; winnerLabel: string }) {
  const state = winner === null ? "" : winner === index ? "font-bold" : "opacity-50";
  if (slot.player === null) {
    return <div className="flex items-center px-2 py-1 italic opacity-60">{slot.label ?? winnerLabel}</div>;
  }
  const player = players[slot.player];
  return (
    <div className={cn("flex items-center justify-between gap-2 px-2 py-1", state)} title={player ? `${player.name}${player.team ? ` (${player.team})` : ""}` : undefined}>
      <span className="flex flex-col leading-tight">
        <span>
          {player?.initials || shortName(player?.name ?? "?")}
          {player?.place ? <span className="ml-1 text-xs font-normal opacity-60">({player.place}.)</span> : null}
        </span>
        <span className="text-xs font-normal opacity-60">{shortName(player?.name ?? "?")}</span>
      </span>
      <span className="font-mono">{slot.wins}</span>
    </div>
  );
}

function Series({ series, players, winnerLabel }: { series: BracketSeries; players: Record<number, BracketPlayer>; winnerLabel: string }) {
  return (
    <div className={cn("w-40 divide-y divide-current/10 rounded border border-current/20 text-sm", series.placeholder && "border-dashed")}>
      <Slot slot={series.slots[0]} winner={series.winner} index={0} players={players} winnerLabel={winnerLabel} />
      <Slot slot={series.slots[1]} winner={series.winner} index={1} players={players} winnerLabel={winnerLabel} />
    </div>
  );
}

export default async function BracketPage({ params }: PageProps<"/tournaments/[id]/bracket">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const data = await guarded(async () => getBracketView(await requestContext(), id));
  if (!data) notFound();
  const [t, rounds] = await Promise.all([getTranslations("bracket"), getTranslations("rounds")]);
  const { bracket, players } = data;
  const roundName = (type: number) => {
    const key = roundKey(type);
    return key ? rounds(key) : "";
  };
  const hasBracket = bracket.final !== null || bracket.bronze !== null || bracket.sides.some((side) => side.rounds.length > 0);

  return (
    <main className="flex flex-col gap-4">
      <header>
        <h1 className="text-3xl font-bold">{t("title")}</h1>
        <p className="text-sm opacity-70"><Link href={`/tournaments/${id}`} className="underline underline-offset-4">{data.tournament.name}</Link></p>
      </header>
      {!hasBracket ? (
        <p className="opacity-70">{t("none")}</p>
      ) : (
        <>
          {bracket.empty && <p className="text-sm opacity-70">{t("fillsIn")}</p>}
          <div className="overflow-x-auto pb-4">
            <div className="flex min-w-max items-stretch gap-6">
              {bracket.sides.map((side, sideIndex) => (
                <div key={sideIndex} className={cn("flex gap-6", sideIndex === 1 && "order-3 flex-row-reverse")}>
                  {side.rounds.map((round) => (
                    <div key={round.type} className="flex flex-col">
                      <h2 className="mb-2 text-center text-sm font-semibold">{roundName(round.type)}</h2>
                      <div className="flex flex-1 flex-col justify-around gap-3">
                        {round.series.map((series, i) => <Series key={i} series={series} players={players} winnerLabel={t("winner")} />)}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
              <div className={cn("flex flex-col", bracket.sides.length === 2 && "order-2")}>
                {bracket.final && (
                  <>
                    <h2 className="mb-2 text-center text-sm font-semibold">{roundName(GameType.Final)}</h2>
                    <div className="flex flex-1 flex-col justify-center"><Series series={bracket.final} players={players} winnerLabel={t("winner")} /></div>
                  </>
                )}
                {bracket.bronze && (
                  <>
                    <h2 className="mb-2 mt-6 text-center text-sm font-semibold">{roundName(GameType.BronzeGame)}</h2>
                    <Series series={bracket.bronze} players={players} winnerLabel={t("winner")} />
                  </>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  );
}

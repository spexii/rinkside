import { bracketOf, firstRoundLabels, getFormat, playoffTotal } from "@/domain/formats";
import { buildBracket, type PlayoffBracket } from "@/domain/playoffs/bracket";
import { GameType } from "@/domain/playoffs/gameType";
import { require, type ServiceContext } from "./context";
import { getTournament } from "./tournaments";

export interface BracketPlayer {
  name: string;
  /** The initials of the team, empty without one. */
  initials: string;
  team: string;
  division: number;
  /** The place in the table of the division, when it has one. */
  place: number | null;
}

export interface BracketView {
  tournament: { id: number; name: string };
  bracket: PlayoffBracket;
  players: Record<number, BracketPlayer>;
}

/** The playoff bracket of a tournament, for drawing. Null if there is no such tournament. */
export async function getBracketView(context: ServiceContext, id: number): Promise<BracketView | null> {
  require(context, "tournament:view");
  const view = await getTournament(context, id);
  if (!view) return null;
  const { tournament: t } = view;

  const format = getFormat(t.format);
  const qualifying = t.qualifyingAmount;
  const hasShape = format.pairing !== null && qualifying !== null;
  const games = view.playoffRounds.flatMap((round) => round.series.flatMap((s) => s.games)).map((g) => ({
    id: g.id,
    gameType: g.gameType,
    home: g.home.playerId,
    away: g.away.playerId,
    homeScore: g.homeScore,
    awayScore: g.awayScore,
    closed: g.closed,
  }));

  const players: Record<number, BracketPlayer> = {};
  const places = new Map(view.divisions.flatMap((d) => d.rows.map((r) => [r.id, r.place] as const)));
  for (const e of view.entries) {
    players[e.playerId] = {
      name: e.name,
      initials: e.team?.initials ?? "",
      team: e.team ? `${e.team.city} ${e.team.name}`.trim() : "",
      division: e.division,
      place: places.get(e.playerId) ?? null,
    };
  }

  const bracket = buildBracket(
    {
      pairing: hasShape ? format.pairing : null,
      bracket: hasShape ? bracketOf(t.format, t.bracket) : null,
      total: hasShape ? playoffTotal(t.format, t.divisions, qualifying) : null,
      divisions: t.divisions,
      bestOf: {
        [GameType.WildCard]: t.wildCardBestOf,
        [GameType.Eighthfinal]: t.eighthfinalsBestOf,
        [GameType.Quarterfinal]: t.quarterfinalsBestOf,
        [GameType.Semifinal]: t.semifinalsBestOf,
        [GameType.BronzeGame]: t.bronzeGameBestOf,
        [GameType.Final]: t.finalBestOf,
      },
      labels: hasShape ? firstRoundLabels(t.format, t.divisions * qualifying) : [],
    },
    games,
    (playerId) => {
      const division = players[playerId]?.division;
      return division !== undefined && division >= 1 ? division : null;
    },
  );

  return { tournament: { id: t.id, name: t.name }, bracket, players };
}

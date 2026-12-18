import { eq } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { errorText } from "@/i18n/errors";
import { guarded, requestContext } from "@/app/serviceContext";
import { tournaments } from "@/db/schema";
import { titled } from "@/i18n/server";
import { can } from "@/policy/policy";
import { require } from "@/services/context";
import { InvalidInput } from "@/services/errors";
import type { UnplayedHow } from "@/domain/standings";
import type { ClosingRow } from "@/services/playoffs";
import { previewClosing, type ClosingProposal } from "@/services/playoffs";
import { ClosingForm } from "./ClosingForm";

export const generateMetadata = titled("closing");

export default async function ClosePage({ params }: PageProps<"/tournaments/[id]/close">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const data = await guarded(async () => {
    const context = await requestContext();
    require(context, "tournament:close");
    const [t] = await context.db.select().from(tournaments).where(eq(tournaments.id, id));
    if (!t) return null;
    let proposal: ClosingProposal | null = null;
    let problem: string | null = null;
    if (!t.closed) {
      try {
        proposal = await previewClosing(context, id);
      } catch (error) {
        if (!(error instanceof InvalidInput)) throw error;
        problem = errorText(error, await getTranslations("errors"));
      }
    }
    return { t, proposal, problem, canReopen: can(context.actor, "tournament:reopen", context.settings) };
  });
  if (!data) notFound();
  const { t, proposal, problem, canReopen } = data;
  const tr = await getTranslations("closing");
  const errors = await getTranslations("errors");
  const unplayedText = (how: UnplayedHow) => {
    switch (how.type) {
      case "mutual-games":
        return how.games === 1
          ? errors("basisUnplayedMutualOne", { ...how.score })
          : errors("basisUnplayedMutualMany", { games: how.games, ...how.score });
      case "mutual-criterion": return errors(how.criterion === "goalDiff" ? "basisUnplayedGoalDiff" : "basisUnplayedGoalsFor");
      case "season":
        return errors(
          { points: "basisUnplayedPoints", goalDiff: "basisUnplayedSeasonGoalDiff", goalsFor: "basisUnplayedSeasonGoalsFor", seed: "basisUnplayedSeed" }[how.criterion] as "basisUnplayedPoints",
        );
      case "chosen": return errors("basisUnplayedChosen");
      case "undecided": return errors("basisUnplayedUndecided");
    }
  };
  const basisText = ({ basis }: ClosingRow) => {
    switch (basis?.type) {
      case "bronze-unplayed": return basis.reason ? `${unplayedText(basis.how)} (${errors("basisUnplayedReason", { reason: basis.reason })})` : unplayedText(basis.how);
      case "final-winner": return errors("basisFinalWinner");
      case "final-loser": return errors("basisFinalLoser");
      case "bronze-winner": return errors("basisBronzeWinner");
      case "bronze-loser": return errors("basisBronzeLoser");
      case "middle-group": return errors("basisMiddleGroup", { group: basis.group, place: basis.place });
      case "division-place": return errors("basisDivisionPlace", { place: basis.place });
      case "disqualified": return errors("basisDisqualified");
      default: return errors("basisCompensation");
    }
  };

  return (
    <main className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold">{tr("title", { name: t.name })}</h1>
        <Link href={`/tournaments/${t.id}`} className="text-sm underline-offset-4 hover:underline">{tr("back")}</Link>
      </header>
      <ClosingForm
        tournamentId={t.id}
        closed={t.closed}
        canReopen={canReopen}
        canClose={proposal !== null}
        bronze={
          proposal?.bronzeChoice
            ? {
                candidates: proposal.bronzeChoice.candidates,
                suggested: proposal.bronzeChoice.suggested,
                text: proposal.bronzeChoice.how ? unplayedText(proposal.bronzeChoice.how) : null,
              }
            : null
        }
      />
      {t.closed && <p className="opacity-70">{tr("isClosed")}</p>}
      {problem && <p className="opacity-70">{tr("notReady", { problem: problem ?? "" })}</p>}
      {proposal && (
        <section>
          <h2 className="mb-2 text-xl font-semibold">{tr("proposalHeading")}</h2>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-current/20 opacity-70">
              <tr><th className="py-1 pr-2">#</th><th className="pr-2">{tr("player")}</th><th className="pr-2">{tr("decidedBy")}</th><th className="text-right">{tr("points")}</th></tr>
            </thead>
            <tbody>
              {proposal.rows.map((r) => (
                <tr key={r.playerId} className="border-b border-current/10">
                  <td className="py-1 pr-2">{r.rank}</td><td className="pr-2">{r.name}</td><td className="pr-2 opacity-70">{basisText(r)}</td><td className="text-right">{r.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </main>
  );
}

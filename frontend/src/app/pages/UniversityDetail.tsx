import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useRouter } from "../router";
import { DetailShell, DataList, H2, Para } from "../components/DetailShell";
import { UniversityRecommendations } from "../components/UniversityRecommendations";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import {
  universitiesGet,
  programsList,
  researchList,
  UniversityDto,
  ProgramDto,
  ResearchProjectDto,
} from "../api/endpoints";

const FALLBACK_CAMPUS_IMAGE =
  "https://images.unsplash.com/photo-1568667256549-094345857637?auto=format&fit=crop&w=2000&q=80";

const INSTITUTION_STOPWORDS = new Set([
  "university",
  "of",
  "the",
  "institute",
  "college",
  "school",
  "national",
  "state",
  "technology",
  "science",
  "and",
  "in",
  "at",
  "for",
]);

const DIVISIONS = [
  "Humanities",
  "Sciences",
  "Engineering",
  "Social Sciences",
  "Life Sciences",
  "Medicine",
] as const;

type DetailTab = "overview" | "recommended" | "programs" | "research" | "admissions";

function matchesInstitution(
  projectInstitution: string | null | undefined,
  universityName: string
): boolean {
  if (!projectInstitution) return false;
  const proj = projectInstitution.toLowerCase().trim();
  const univ = universityName.toLowerCase().trim();
  if (!proj || !univ) return false;
  if (proj.includes(univ) || univ.includes(proj)) return true;

  const distinctiveTokens = univ
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !INSTITUTION_STOPWORDS.has(tok));

  if (distinctiveTokens.length === 0) return proj === univ;
  return distinctiveTokens.some((tok) => proj.includes(tok));
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function DetailSkeleton() {
  return (
    <main className="mx-auto max-w-[1280px] px-5 pt-28 pb-24 sm:px-8">
      <div className="space-y-6 motion-safe:animate-pulse" role="status" aria-label="Loading university profile">
        <div className="h-4 w-32 rounded-full bg-[var(--paper-deep)]" />
        <div className="h-12 w-2/3 max-w-xl rounded-2xl bg-[var(--paper-deep)]" />
        <div className="h-5 w-1/2 max-w-lg rounded-lg bg-[var(--paper-deep)]" />
        <div className="aspect-[21/9] w-full rounded-[24px] bg-[var(--paper-deep)]" />
      </div>
    </main>
  );
}

function CampusHero({ imageUrl, name }: { imageUrl?: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  const src = !imageUrl || failed ? FALLBACK_CAMPUS_IMAGE : imageUrl;

  return (
    <BezelCard innerClassName="overflow-hidden p-0">
      <div className="aspect-[21/9] w-full overflow-hidden rounded-[18px] bg-[var(--paper-deep)]">
        <img
          src={src}
          alt={`${name} campus`}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    </BezelCard>
  );
}

export default function UniversityDetail() {
  const { params } = useRouter();
  const id = Number(params.id);

  const [u, setU] = useState<UniversityDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);

  const [tab, setTab] = useState<DetailTab>("overview");
  const [inProgs, setInProgs] = useState<ProgramDto[]>([]);
  const [inResearch, setInResearch] = useState<ResearchProjectDto[]>([]);

  const loadDetail = useCallback(async () => {
    if (!id || Number.isNaN(id)) {
      setError({ status: 404, message: "Invalid university ID." });
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await universitiesGet(id);
      setU(data);
      const [progsData, resData] = await Promise.all([
        programsList({ page: 0, size: 50, universityId: id }),
        researchList({ page: 0, size: 50 }),
      ]);
      setInProgs(progsData.content);
      setInResearch(resData.content.filter((r) => matchesInstitution(r.institution, data.name)));
    } catch (e) {
      if (e instanceof ApiError) {
        setError({ status: e.status, message: e.message });
      } else {
        setError({ message: "Could not load this university right now." });
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  if (loading) return <DetailSkeleton />;

  if (error) {
    return (
      <main className="mx-auto max-w-[1280px] px-5 pt-28 pb-24 sm:px-8">
        <a
          href="#/universities"
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--oxford)]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
          <span>Back to universities</span>
        </a>
        <div className="mt-10 max-w-xl">
          {error.status === 404 ? (
            <CleanEmptyState
              title="University not found"
              description="This institution may have been moved or removed from the directory."
              action={
                <PillLink href="#/universities" variant="accent">
                  Browse universities
                </PillLink>
              }
            />
          ) : (
            <CleanEmptyState
              title="Could not load university"
              description={error.message}
              action={
                <PillButton onClick={loadDetail} variant="ghost">
                  Try again
                </PillButton>
              }
            />
          )}
        </div>
      </main>
    );
  }

  if (!u) return null;

  const tabs: { key: DetailTab; label: string }[] = [
    { key: "overview", label: "Overview" },
    { key: "recommended", label: "Recommended for you" },
    { key: "programs", label: `Programs (${inProgs.length})` },
    { key: "research", label: `Research (${inResearch.length})` },
    { key: "admissions", label: "Admissions" },
  ];

  const locationLabel = [u.city, u.country].filter(Boolean).join(", ");
  const ledeText = [
    `${u.name}${u.foundedYear ? `, founded in ${u.foundedYear}` : ""}${locationLabel ? ` in ${locationLabel}` : ""}`,
    u.studentCount != null
      ? `serves approximately ${u.studentCount.toLocaleString()} students and admits postgraduate scholars annually.`
      : "welcomes prospective researchers and postgraduate applicants across its faculties.",
  ].join(", ");

  const recordRows = [
    ...(u.foundedYear
      ? [{ k: "Founded", v: <span className="tabular font-semibold">{u.foundedYear}</span> }]
      : []),
    ...(u.ranking != null
      ? [{ k: "Ranking", v: <span className="tabular font-semibold">#{u.ranking}</span> }]
      : []),
    ...(u.studentCount != null
      ? [{ k: "Students", v: <span className="tabular">{u.studentCount.toLocaleString()}</span> }]
      : []),
    ...(u.city ? [{ k: "City", v: u.city }] : []),
    ...(u.country ? [{ k: "Country", v: u.country }] : []),
    ...(u.tags && u.tags.length > 0 ? [{ k: "Focus", v: u.tags.join(", ") }] : []),
  ];

  const fallbackDescription = `${u.name} carries the academic traditions of ${
    !u.foundedYear
      ? "an established"
      : u.foundedYear < 1700
        ? "an early-modern"
        : u.foundedYear < 1900
          ? "a long-established"
          : "a modern"
  } research university. Faculty committees review postgraduate applications during the autumn admissions round and match admitted scholars with supervisors.`;

  return (
    <DetailShell
      back={{ href: "#/universities", label: "Universities" }}
      kicker="University profile"
      title={u.name}
      meta={u.foundedYear ? `Founded ${u.foundedYear}` : undefined}
      lede={ledeText}
      hero={<CampusHero imageUrl={u.imageUrl} name={u.name} />}
      body={
        <>
          {/* Rounded Segmented Tab Bar */}
          <div className="overflow-x-auto no-scrollbar">
            <nav
              aria-label="University profile sections"
              role="tablist"
              className="inline-flex min-w-max items-center gap-1 rounded-full border border-[var(--rule)] bg-[var(--paper-deep)] p-1"
            >
              {tabs.map((t) => {
                const active = tab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(t.key)}
                    className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-all duration-300 ${
                      active
                        ? "bg-[var(--paper-raised)] text-[var(--ink)] shadow-sm"
                        : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {tab === "overview" && (
            <div className="space-y-10">
              <div className="space-y-4">
                <H2>About {u.name}</H2>
                <Para>{u.description || fallbackDescription}</Para>
                {u.tags && u.tags.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {u.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-medium text-[var(--ink-soft)]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <H2>Academic divisions</H2>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {DIVISIONS.map((division) => (
                    <li
                      key={division}
                      className="rounded-[18px] border border-[var(--rule)] bg-[var(--paper-raised)] px-5 py-4 text-sm font-semibold text-[var(--ink)] shadow-[var(--bezel-shadow)]"
                    >
                      {division}
                    </li>
                  ))}
                </ul>
              </div>

              <UniversityRecommendations universityId={u.id} universityName={u.name} />
            </div>
          )}

          {tab === "recommended" && (
            <UniversityRecommendations universityId={u.id} universityName={u.name} />
          )}

          {tab === "programs" && (
            <div className="space-y-5">
              <H2>Programs at {u.name}</H2>
              {inProgs.length === 0 ? (
                <CleanEmptyState
                  title="No programs listed yet"
                  description={`No individual programs are listed under ${u.name} right now.`}
                  action={
                    <PillLink href="#/programs" variant="ghost">
                      Browse all programs
                    </PillLink>
                  }
                />
              ) : (
                <ul className="space-y-4">
                  {inProgs.map((p) => {
                    const details = [p.type, p.duration, p.tuition].filter(Boolean).join(" · ");
                    return (
                      <li key={p.id}>
                        <BezelCard interactive innerClassName="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <a
                              href={`#/programs/${p.id}`}
                              className="text-lg font-semibold text-[var(--ink)] transition-colors hover:text-[var(--oxford)]"
                            >
                              {p.name}
                            </a>
                            {details && (
                              <div className="mt-1 text-xs font-medium text-[var(--ink-soft)]">
                                {details}
                              </div>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-4">
                            {p.applicationDeadline && (
                              <span className="tabular rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-medium text-[var(--ink-soft)]">
                                Due {fmtDate(p.applicationDeadline)}
                              </span>
                            )}
                            <a
                              href={`#/programs/${p.id}`}
                              className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--oxford)]"
                            >
                              <span>View</span>
                              <ArrowRight
                                className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                                strokeWidth={1.65}
                                aria-hidden="true"
                              />
                            </a>
                          </div>
                        </BezelCard>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {tab === "research" && (
            <div className="space-y-5">
              <H2>Open research</H2>
              {inResearch.length === 0 ? (
                <CleanEmptyState
                  title="No open research listed yet"
                  description="No active research projects are linked to this institution right now."
                  action={
                    <PillLink href="#/research" variant="ghost">
                      Browse all research
                    </PillLink>
                  }
                />
              ) : (
                <ul className="space-y-4">
                  {inResearch.map((r) => (
                    <li key={r.id}>
                      <BezelCard interactive innerClassName="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <a
                            href={`#/research/${r.id}`}
                            className="text-lg font-semibold text-[var(--ink)] transition-colors hover:text-[var(--oxford)]"
                          >
                            {r.title}
                          </a>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[var(--ink-soft)]">
                            {r.lab && <span>{r.lab}</span>}
                            {r.lab && (r.pi || r.createdBy?.fullName) && <span aria-hidden="true">·</span>}
                            {r.createdBy?.id ? (
                              <a
                                href={`#/faculty/${r.createdBy.id}`}
                                className="text-[var(--oxford)] underline-offset-2 hover:underline"
                              >
                                {r.pi ?? r.createdBy.fullName}
                              </a>
                            ) : (
                              <span>{r.pi ?? "Research team"}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-4">
                          {r.openings != null && (
                            <span className="tabular rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-medium text-[var(--ink-soft)]">
                              {r.openings} {r.openings === 1 ? "opening" : "openings"}
                            </span>
                          )}
                          <a
                            href={`#/research/${r.id}`}
                            className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--oxford)]"
                          >
                            <span>View</span>
                            <ArrowRight
                              className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                              strokeWidth={1.65}
                              aria-hidden="true"
                            />
                          </a>
                        </div>
                      </BezelCard>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {tab === "admissions" && (
            <div className="space-y-5">
              <H2>Admissions office</H2>
              <BezelCard innerClassName="p-6 sm:p-7">
                <div className="flex items-start gap-4">
                  <div
                    aria-hidden="true"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--oxford)_12%,transparent)] text-lg font-bold text-[var(--oxford)]"
                  >
                    {u.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-lg font-semibold text-[var(--ink)]">Admissions Office</h3>
                    <p className="mt-1 text-sm text-[var(--ink-soft)]">
                      Graduate Outreach, {u.name}
                    </p>
                    <p className="mt-1 text-xs text-[var(--ink-faint)]">
                      Open office hours: Wednesday, 14:00 to 16:00
                    </p>
                  </div>
                </div>
                <div className="mt-6 flex flex-wrap gap-3">
                  <PillLink href="#/messages" variant="accent">
                    Send a message
                  </PillLink>
                  <PillLink href="#/webinars" variant="ghost">
                    Browse open offices
                  </PillLink>
                </div>
              </BezelCard>
            </div>
          )}
        </>
      }
      rail={
        <>
          {recordRows.length > 0 && (
            <BezelCard innerClassName="p-6">
              <h2 className="pb-3 text-sm font-semibold text-[var(--ink)]">Institution details</h2>
              <DataList rows={recordRows} />
            </BezelCard>
          )}

          <BezelCard innerClassName="p-6">
            <h2 className="pb-4 text-sm font-semibold text-[var(--ink)]">Quick actions</h2>
            <div className="flex flex-col gap-2.5">
              <PillLink
                href={`#/explore?q=${encodeURIComponent(u.name)}`}
                variant="accent"
                className="w-full justify-between"
              >
                Explore labs &amp; faculty
              </PillLink>
              <PillLink
                href={`#/programs?universityId=${u.id}`}
                variant="primary"
                className="w-full justify-between"
              >
                Browse programs
              </PillLink>
              <PillLink href="#/faculty" variant="ghost" className="w-full justify-center">
                Faculty directory
              </PillLink>
              <PillLink href="#/messages" variant="ghost" className="w-full justify-center">
                Write to admissions
              </PillLink>
              {u.website && (
                <PillLink
                  href={normalizeUrl(u.website)}
                  variant="ghost"
                  external
                  className="w-full justify-center"
                >
                  Visit website
                </PillLink>
              )}
            </div>
          </BezelCard>
        </>
      }
    />
  );
}

import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Copy,
  ExternalLink,
  Flag,
  GraduationCap,
  Mail,
  Settings as SettingsIcon,
  UserPlus,
} from "lucide-react";
import { useRouter } from "../router";
import { useSession, type Role } from "../providers/SessionProvider";
import { useToast } from "../components/Toast";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import {
  usersMe,
  usersGetPublic,
  learnerProfileGet,
  facultyProfileGet,
  type UserDto,
  type PublicUserDto,
  type LearnerProfileDto,
  type FacultyProfileDto,
} from "../api/endpoints";
import { BezelCard, CleanEmptyState, PillButton, PillLink } from "../components/DesignPrimitives";

const COVERS: Record<Role, string> = {
  Learner: "https://images.unsplash.com/photo-1521587760476-6c12a4b040da?auto=format&fit=crop&w=1800&q=80",
  Faculty: "https://images.unsplash.com/photo-1607237138185-eedd9c632b0b?auto=format&fit=crop&w=1800&q=80",
  Rep: "https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=1800&q=80",
  Funder: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1800&q=80",
  Admin: "https://images.unsplash.com/photo-1498243691581-b145c3f54a5a?auto=format&fit=crop&w=1800&q=80",
};

function safeDate(iso?: string | null): string {
  return iso ? fmtDate(iso) : "Not listed";
}

function Skeleton({ lines = 4 }: { lines?: number }) {
  return (
    <div className="space-y-4 py-4">
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className="h-4 rounded-full motion-safe:animate-pulse"
          style={{ background: "var(--rule-strong)", width: `${85 - i * 12}%`, opacity: 0.6 }}
        />
      ))}
    </div>
  );
}

function roleFromRoles(roles: string[]): Role {
  if (roles.includes("ADMIN")) return "Admin";
  if (roles.includes("UNIVERSITY_REP")) return "Rep";
  if (roles.includes("FACULTY")) return "Faculty";
  if (roles.includes("FUNDER")) return "Funder";
  return "Learner";
}

function roleTitle(role: Role): string {
  switch (role) {
    case "Learner":
      return "Learner";
    case "Faculty":
      return "Faculty & Researcher";
    case "Rep":
      return "University Representative";
    case "Funder":
      return "Research Funder";
    default:
      return "Administrator";
  }
}

function refLabel(role: Role, id: number | string): string {
  const pad = String(id).padStart(4, "0");
  switch (role) {
    case "Learner":
      return `LRN-${pad}`;
    case "Faculty":
      return `FAC-${pad}`;
    case "Rep":
      return `REP-${pad}`;
    case "Funder":
      return `FND-${pad}`;
    default:
      return `ADM-${pad}`;
  }
}

export default function Profile() {
  const { params } = useRouter();
  const id = params.id;
  const isMe = !id || id === "me";

  if (isMe) {
    return <MyProfile />;
  }
  const numId = parseInt(id, 10);
  if (isNaN(numId)) {
    return <NotFound />;
  }
  return <PublicProfile userId={numId} />;
}

function MyProfile() {
  const { session } = useSession();
  const toast = useToast();
  const [meLoading, setMeLoading] = useState(true);
  const [meError, setMeError] = useState("");
  const [me, setMe] = useState<UserDto | null>(null);
  const [learner, setLearner] = useState<LearnerProfileDto | null>(null);
  const [faculty, setFaculty] = useState<FacultyProfileDto | null>(null);

  const load = useCallback(async () => {
    setMeLoading(true);
    setMeError("");
    try {
      const user = await usersMe();
      setMe(user);
      if (user.roles.includes("FACULTY") || user.roles.includes("ADMIN")) {
        try {
          setFaculty(await facultyProfileGet());
        } catch {
          // optional profile
        }
      }
      if (
        user.roles.includes("LEARNER") ||
        (!user.roles.includes("FACULTY") &&
          !user.roles.includes("ADMIN") &&
          !user.roles.includes("UNIVERSITY_REP") &&
          !user.roles.includes("FUNDER"))
      ) {
        try {
          setLearner(await learnerProfileGet());
        } catch {
          // optional profile
        }
      }
    } catch (e) {
      setMeError(e instanceof ApiError ? e.message : "Failed to load profile.");
    } finally {
      setMeLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (meLoading) {
    return (
      <main className="mx-auto max-w-[1280px] px-5 pb-20 pt-28 sm:px-8">
        <BezelCard>
          <Skeleton lines={5} />
        </BezelCard>
      </main>
    );
  }

  if (meError) {
    return (
      <main className="mx-auto max-w-[1280px] px-5 pb-20 pt-28 sm:px-8">
        <CleanEmptyState
          title="Could not load your profile"
          description={meError}
          action={
            <PillButton variant="ghost" onClick={load}>
              Retry
            </PillButton>
          }
        />
      </main>
    );
  }

  const role = session.role;
  const name = me?.fullName || session.name || "Member";
  const email = me?.email || session.email || "Not listed";
  const joinedDisplay = safeDate(me?.createdAt);
  const joinedYear = joinedDisplay.split(".")[0] || "2026";
  const ref = refLabel(role, me?.id ?? 0);
  const bio = faculty?.bio || learner?.bio || "";
  const cover = COVERS[role];
  const initial = name.charAt(0).toUpperCase() || "M";

  return (
    <main className="mx-auto max-w-[1280px] px-5 pb-24 pt-24 sm:px-8 md:pt-28">
      {/* Hero Banner */}
      <BezelCard innerClassName="relative overflow-hidden p-0">
        <div className="relative bg-[#090D16] px-6 py-10 text-[#F8FAFC] sm:px-10 sm:py-12">
          <img
            src={cover}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover opacity-30"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(125deg, rgba(9, 13, 22, 0.88) 0%, rgba(9, 13, 22, 0.72) 55%, rgba(9, 13, 22, 0.92) 100%)",
            }}
          />

          <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center rounded-full border border-[#F8FAFC]/15 bg-[#F8FAFC]/10 px-3 py-1 text-xs font-medium text-[#93C5FD]">
                  {roleTitle(role)}
                </span>
                <span className="rounded-full border border-[#F8FAFC]/10 bg-[#F8FAFC]/5 px-3 py-1 text-xs text-[#CBD5E1]">
                  {ref}
                </span>
              </div>
              <div className="mt-4 flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#F8FAFC]/20 bg-[#F8FAFC]/10 text-2xl font-bold text-[#F8FAFC]">
                  {initial}
                </div>
                <h1 className="!text-[clamp(1.85rem,4vw,3.25rem)] !font-bold !leading-[1.06] !text-[#F8FAFC]">
                  {name}
                </h1>
              </div>
              {bio && (
                <p className="mt-4 max-w-[58ch] !text-sm !leading-relaxed !text-[#CBD5E1] sm:!text-base">
                  {bio}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <PillLink href="#/settings" variant="accent">
                Edit profile
              </PillLink>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(
                    `${window.location.origin}${window.location.pathname}#/profile/${me?.id ?? "me"}`
                  );
                  toast("Profile link copied", "ok");
                }}
                className="inline-flex items-center gap-2 rounded-full border border-[#F8FAFC]/20 bg-[#F8FAFC]/10 px-4 py-2.5 text-xs font-semibold text-[#F8FAFC] transition-colors hover:bg-[#F8FAFC]/20"
              >
                <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                Copy link
              </button>
            </div>
          </div>
        </div>
      </BezelCard>

      {/* Body */}
      <section className="mt-8 grid grid-cols-12 gap-6 lg:gap-8">
        <article className="col-span-12 space-y-6 lg:col-span-8">
          {role === "Learner" && <LearnerBody learner={learner} isMe />}
          {role === "Faculty" && <FacultyBody faculty={faculty} isMe userId={me?.id} />}
          {role === "Funder" && (
            <BezelCard>
              <h2 className="!text-xl !font-semibold text-[var(--ink)]">
                Backed research &amp; disclosure reviews
              </h2>
              <p className="mt-2 !text-sm text-[var(--ink-soft)]">
                Browse disclosure-scored research campaigns, unlock NDA technical dossiers, and manage your funded milestones.
              </p>
              <div className="mt-5">
                <PillLink href="#/funding" variant="accent">
                  Open Research Funding
                </PillLink>
              </div>
            </BezelCard>
          )}
          {role === "Rep" && <RepBodyLive isMe />}
          {role === "Admin" && <AdminBodyLive isMe />}
        </article>

        <aside className="sticky-rail col-span-12 space-y-5 lg:col-span-4">
          <SideCard title="Profile details">
            <DetailRows
              rows={[
                ["Name", name],
                ["Role", roleTitle(role)],
                ["Joined", joinedDisplay],
                ["Reference", ref],
                ...(learner?.nationality ? [["Nationality", learner.nationality] as [string, string]] : []),
              ]}
            />
          </SideCard>

          <SideCard title="Contact">
            <div className="mt-3 flex items-center justify-between gap-3 text-sm">
              <span className="text-[var(--ink-soft)]">Email</span>
              <span className="truncate font-medium text-[var(--ink)]">{email}</span>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--rule)]">
              <a
                href="#/settings"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--oxford)] hover:underline"
              >
                <SettingsIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                Manage account settings
              </a>
            </div>
          </SideCard>

          <SideCard title="Citation">
            <p className="mt-2 !text-sm !leading-relaxed text-[var(--ink-soft)]">
              {name} ({joinedYear}). <span className="italic">InsightNest profile</span>, ref. {ref}.
            </p>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(
                  `${name} (${joinedYear}). InsightNest profile, ref. ${ref}.`
                );
                toast("Citation copied", "ok");
              }}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--oxford)] hover:underline"
            >
              <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Copy citation
            </button>
          </SideCard>
        </aside>
      </section>
    </main>
  );
}

function PublicProfile({ userId }: { userId: number }) {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [data, setData] = useState<PublicUserDto | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setNotFound(false);
    try {
      const pub = await usersGetPublic(userId);
      setData(pub);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setNotFound(true);
      } else {
        setError(e instanceof ApiError ? e.message : "Failed to load profile.");
      }
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <main className="mx-auto max-w-[1280px] px-5 pb-20 pt-28 sm:px-8">
        <BezelCard>
          <Skeleton lines={5} />
        </BezelCard>
      </main>
    );
  }

  if (notFound) return <NotFound />;

  if (error) {
    return (
      <main className="mx-auto max-w-[1280px] px-5 pb-20 pt-28 sm:px-8">
        <CleanEmptyState
          title="Could not load profile"
          description={error}
          action={
            <PillButton variant="ghost" onClick={load}>
              Retry
            </PillButton>
          }
        />
      </main>
    );
  }

  const pub = data!;
  const role = roleFromRoles(pub.roles);
  const joinedDisplay = safeDate(pub.joinedAt);
  const joinedYear = joinedDisplay.split(".")[0] || "2026";
  const ref = refLabel(role, pub.id);
  const lp = pub.learnerProfile;
  const fp = pub.facultyProfile;
  const bio = fp?.bio || lp?.bio || "";
  const cover = COVERS[role];
  const initial = pub.fullName.charAt(0).toUpperCase() || "M";

  return (
    <main className="mx-auto max-w-[1280px] px-5 pb-24 pt-24 sm:px-8 md:pt-28">
      <BezelCard innerClassName="relative overflow-hidden p-0">
        <div className="relative bg-[#090D16] px-6 py-10 text-[#F8FAFC] sm:px-10 sm:py-12">
          <img
            src={cover}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover opacity-30"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(125deg, rgba(9, 13, 22, 0.88) 0%, rgba(9, 13, 22, 0.72) 55%, rgba(9, 13, 22, 0.92) 100%)",
            }}
          />

          <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center rounded-full border border-[#F8FAFC]/15 bg-[#F8FAFC]/10 px-3 py-1 text-xs font-medium text-[#93C5FD]">
                  {roleTitle(role)}
                </span>
                <span className="rounded-full border border-[#F8FAFC]/10 bg-[#F8FAFC]/5 px-3 py-1 text-xs text-[#CBD5E1]">
                  {ref}
                </span>
              </div>
              <div className="mt-4 flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#F8FAFC]/20 bg-[#F8FAFC]/10 text-2xl font-bold text-[#F8FAFC]">
                  {initial}
                </div>
                <h1 className="!text-[clamp(1.85rem,4vw,3.25rem)] !font-bold !leading-[1.06] !text-[#F8FAFC]">
                  {pub.fullName}
                </h1>
              </div>
              {bio && (
                <p className="mt-4 max-w-[58ch] !text-sm !leading-relaxed !text-[#CBD5E1] sm:!text-base">
                  {bio}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <PillLink href={`#/messages/new?recipientId=${userId}`} variant="accent">
                Send message
              </PillLink>
              {role === "Faculty" && (
                <a
                  href={`#/faculty/${userId}`}
                  className="inline-flex items-center gap-2 rounded-full border border-[#F8FAFC]/25 bg-[#F8FAFC]/10 px-4 py-2.5 text-xs font-semibold text-[#F8FAFC] transition-colors hover:bg-[#F8FAFC]/20"
                >
                  <GraduationCap className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  Faculty Hub
                </a>
              )}
              <button
                type="button"
                onClick={() => toast("Saved to your local contacts", "info")}
                className="inline-flex items-center gap-2 rounded-full border border-[#F8FAFC]/20 bg-[#F8FAFC]/5 px-4 py-2.5 text-xs font-semibold text-[#E2E8F0] transition-colors hover:bg-[#F8FAFC]/15"
              >
                <UserPlus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                Save contact
              </button>
            </div>
          </div>
        </div>
      </BezelCard>

      <section className="mt-8 grid grid-cols-12 gap-6 lg:gap-8">
        <article className="col-span-12 space-y-6 lg:col-span-8">
          {role === "Learner" && lp && <LearnerBody learner={lp} isMe={false} />}
          {role === "Faculty" && fp && <FacultyBody faculty={fp} isMe={false} userId={userId} />}
          {((role === "Learner" && !lp) || (role === "Faculty" && !fp)) && (
            <CleanEmptyState
              title="No public details yet"
              description="This member has not added extended profile notes yet."
            />
          )}
        </article>

        <aside className="sticky-rail col-span-12 space-y-5 lg:col-span-4">
          <SideCard title="Profile details">
            <DetailRows
              rows={[
                ["Name", pub.fullName],
                ["Role", roleTitle(role)],
                ["Joined", joinedDisplay],
                ["Reference", ref],
                ...(lp?.nationality ? [["Nationality", lp.nationality] as [string, string]] : []),
              ]}
            />
          </SideCard>

          <SideCard title="Direct outreach">
            <div className="mt-3 flex items-center justify-between text-sm">
              <span className="text-[var(--ink-soft)]">Messages</span>
              <a
                href={`#/messages/new?recipientId=${userId}`}
                className="inline-flex items-center gap-1.5 font-semibold text-[var(--oxford)] hover:underline"
              >
                <Mail className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                Compose
              </a>
            </div>
          </SideCard>

          <SideCard title="Citation">
            <p className="mt-2 !text-sm !leading-relaxed text-[var(--ink-soft)]">
              {pub.fullName} ({joinedYear}). <span className="italic">InsightNest profile</span>, ref. {ref}.
            </p>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(
                  `${pub.fullName} (${joinedYear}). InsightNest profile, ref. ${ref}.`
                );
                toast("Citation copied", "ok");
              }}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--oxford)] hover:underline"
            >
              <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Copy citation
            </button>
          </SideCard>

          <SideCard title="Safety">
            <button
              type="button"
              onClick={() => toast("Profile flagged for review", "info")}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold transition-colors hover:underline"
              style={{ color: "var(--oxblood)" }}
            >
              <Flag className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Report this profile
            </button>
          </SideCard>
        </aside>
      </section>
    </main>
  );
}

function NotFound() {
  return (
    <main className="mx-auto max-w-[1280px] px-5 pb-24 pt-28 sm:px-8">
      <CleanEmptyState
        title="Profile not found"
        description="The member profile you requested does not exist, has been removed, or belongs to a suspended account."
        action={
          <PillLink href="#/universities" variant="primary">
            Explore universities
          </PillLink>
        }
      />
    </main>
  );
}

function LearnerBody({ learner, isMe }: { learner: LearnerProfileDto | null; isMe: boolean }) {
  const hasContent = Boolean(
    learner?.bio || learner?.educationHistory || learner?.hobbies || learner?.cgpa
  );

  return (
    <>
      {!hasContent && !isMe && (
        <CleanEmptyState
          title="No profile details added"
          description="Academic history and research interests will appear here once updated."
        />
      )}

      {learner?.bio && (
        <BezelCard>
          <SectionHeading title="Statement" />
          <p className="mt-3 !text-sm !leading-relaxed text-[var(--ink-soft)] sm:!text-base">
            {learner.bio}
          </p>
        </BezelCard>
      )}

      {learner?.educationHistory && (
        <BezelCard>
          <SectionHeading title="Education" />
          <p className="mt-3 whitespace-pre-wrap !text-sm !leading-relaxed text-[var(--ink-soft)] sm:!text-base">
            {learner.educationHistory}
          </p>
        </BezelCard>
      )}

      {(learner?.hobbies || learner?.cgpa) && (
        <BezelCard>
          <SectionHeading title="Academic highlights" />
          {learner?.cgpa && (
            <div className="mt-4">
              <div className="text-xs font-semibold text-[var(--ink-faint)]">Academic standing</div>
              <div className="mt-2 flex flex-wrap gap-2">
                <TagChip>{learner.cgpa}</TagChip>
              </div>
            </div>
          )}
          {learner?.hobbies && (
            <div className="mt-4">
              <div className="text-xs font-semibold text-[var(--ink-faint)]">Interests</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {learner.hobbies
                  .split(",")
                  .map((t) => t.trim())
                  .filter(Boolean)
                  .map((t) => (
                    <TagChip key={t}>{t}</TagChip>
                  ))}
              </div>
            </div>
          )}
        </BezelCard>
      )}

      {isMe && (
        <BezelCard>
          <SectionHeading
            title="Private workspace"
            action={
              <a
                href="#/dashboard"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--oxford)] hover:underline"
              >
                Open dashboard <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </a>
            }
          />
          <p className="mt-2 !text-sm text-[var(--ink-soft)]">
            Only visible when viewing your own profile. Track applications, saved items, and weekly deadlines from your dashboard.
          </p>
        </BezelCard>
      )}
    </>
  );
}

function FacultyBody({
  faculty,
  isMe,
  userId,
}: {
  faculty: FacultyProfileDto | null;
  isMe: boolean;
  userId?: number;
}) {
  return (
    <>
      {faculty?.bio && (
        <BezelCard>
          <SectionHeading title="About the lab" />
          <p className="mt-3 !text-sm !leading-relaxed text-[var(--ink-soft)] sm:!text-base">
            {faculty.bio}
          </p>
        </BezelCard>
      )}

      {faculty?.researchInterests && (
        <BezelCard>
          <SectionHeading
            title="Research interests"
            action={
              isMe ? (
                <a
                  href="#/researcher"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--oxford)] hover:underline"
                >
                  Manage lab <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </a>
              ) : undefined
            }
          />
          <div className="mt-4 flex flex-wrap gap-2">
            {faculty.researchInterests
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean)
              .map((t) => (
                <TagChip key={t}>{t}</TagChip>
              ))}
          </div>
        </BezelCard>
      )}

      {(faculty?.expertise || faculty?.department || faculty?.website) && (
        <BezelCard>
          <SectionHeading title="Academic credentials" />
          <div className="mt-4 space-y-4">
            {faculty.expertise && (
              <div>
                <div className="text-xs font-semibold text-[var(--ink-faint)]">Expertise</div>
                <p className="mt-1 !text-sm text-[var(--ink)]">{faculty.expertise}</p>
              </div>
            )}
            {faculty.department && (
              <div>
                <div className="text-xs font-semibold text-[var(--ink-faint)]">Department</div>
                <p className="mt-1 !text-sm text-[var(--ink)]">{faculty.department}</p>
              </div>
            )}
            {faculty.website && (
              <div>
                <div className="text-xs font-semibold text-[var(--ink-faint)]">Website</div>
                <a
                  href={faculty.website}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--oxford)] hover:underline"
                >
                  <span>{faculty.website}</span>
                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                </a>
              </div>
            )}
          </div>
        </BezelCard>
      )}

      {userId && (
        <BezelCard>
          <SectionHeading title="Required readings & interview prep" />
          <p className="mt-2 !text-sm text-[var(--ink-soft)]">
            Review uploaded papers and complete prerequisite readings before messaging or interviewing with this faculty member.
          </p>
          <div className="mt-4">
            <PillLink href={`#/faculty/${userId}`} variant="ghost">
              Open Faculty Hub
            </PillLink>
          </div>
        </BezelCard>
      )}
    </>
  );
}

function RepBodyLive({ isMe }: { isMe: boolean }) {
  return (
    <BezelCard>
      <SectionHeading title="Institutional desk" />
      <p className="mt-3 !text-sm !leading-relaxed text-[var(--ink-soft)]">
        University representative managing degree programmes, scholarships, webinars, and candidate applications.
      </p>
      {isMe && (
        <div className="mt-5">
          <PillLink href="#/rep" variant="accent">
            Open Representative Portal
          </PillLink>
        </div>
      )}
    </BezelCard>
  );
}

function AdminBodyLive({ isMe }: { isMe: boolean }) {
  return (
    <BezelCard>
      <SectionHeading title="Platform administration" />
      <p className="mt-3 !text-sm !leading-relaxed text-[var(--ink-soft)]">
        Site administrator overseeing the academic catalogue, applications, user accounts, and platform FAQs.
      </p>
      {isMe && (
        <div className="mt-5 flex flex-wrap gap-3">
          <PillLink href="#/admin" variant="accent">
            Open Admin Portal
          </PillLink>
          <PillLink href="#/admin/users" variant="ghost">
            Manage users
          </PillLink>
        </div>
      )}
    </BezelCard>
  );
}

function SectionHeading({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-3">
      <h2 className="!text-lg !font-semibold text-[var(--ink)]">{title}</h2>
      {action}
    </header>
  );
}

function SideCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <BezelCard innerClassName="p-5 sm:p-6">
      <h3 className="border-b border-[var(--rule)] pb-2.5 !text-xs !font-semibold text-[var(--ink-faint)]">
        {title}
      </h3>
      {children}
    </BezelCard>
  );
}

function DetailRows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="mt-2 divide-y divide-[var(--rule)]">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <dt className="text-[var(--ink-soft)]">{k}</dt>
          <dd className="text-right font-medium text-[var(--ink)]">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function TagChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-medium text-[var(--ink)]">
      {children}
    </span>
  );
}

import { type FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import type { Member } from "../api";
import { api, browserTimezone } from "../api";
import { ChatIcon } from "../components/Icons";
import { Card, ErrorBox, Page, Spinner, inputCls, primaryBtn, secondaryBtn } from "../components/Layout";
import { useFamily } from "../useFamily";

function timezones(): string[] {
  try {
    return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf("timeZone");
  } catch {
    return [browserTimezone()];
  }
}

function inviteText(name: string, link: string) {
  return `Hi ${name}! This is your private link for our family habit tracker. Tap it and press "I did it" each day — nothing to install, no password. ${link}`;
}

/** Owner: add people, and copy / text / reset their private links. */
export default function FamilyPage() {
  const { family, error, reload } = useFamily();
  const [justAdded, setJustAdded] = useState<number | null>(null);

  if (error) return <Page title="People" back="/"><ErrorBox message={error} onRetry={reload} /></Page>;
  if (!family) return <Spinner />;

  const owner = family.members.find((m) => m.role === "owner");
  const people = family.members.filter((m) => m.role !== "owner");

  return (
    <Page title="People & links" back="/">
      <div className="space-y-4">
        {people.map((m) => (
          <MemberCard key={m.id} m={m} highlight={m.id === justAdded} onChanged={reload} />
        ))}
      </div>

      {justAdded && family.habits.every((h) => h.assigned_user_id !== justAdded) && (
        <Link to={`/habits/new?for=${justAdded}`} className={`${primaryBtn} mt-4 block text-center`}>
          Next: create a habit for {people.find((p) => p.id === justAdded)?.name}
        </Link>
      )}

      <AddMember
        familyId={family.id}
        defaultTz={owner?.timezone ?? browserTimezone()}
        onAdded={async (id) => {
          await reload();
          setJustAdded(id);
        }}
      />
    </Page>
  );
}

function MemberCard({ m, highlight, onChanged }: { m: Member; highlight: boolean; onChanged: () => void }) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editingTz, setEditingTz] = useState(false);
  const link = m.link ?? "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      window.prompt("Copy this link:", link);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function reset() {
    if (!window.confirm(`Make a new link for ${m.name}? The old link stops working right away, so you'll need to text them the new one.`)) return;
    setBusy(true);
    try {
      await api.resetLink(m.id);
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function changeTz(tz: string) {
    await api.updateMember(m.id, { timezone: tz });
    setEditingTz(false);
    onChanged();
  }

  // iOS and Android both accept "sms:?&body=" (number left blank → pick a contact).
  const smsHref = `sms:${m.phone ?? ""}?&body=${encodeURIComponent(inviteText(m.name, link))}`;

  return (
    <Card className={highlight ? "ring-2 ring-ink" : ""}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-2xl font-bold">{m.name}</h2>
        <span className="text-base text-muted">{m.role === "viewer" ? "Can view" : "Member"}</span>
      </div>
      {highlight && <p className="mt-1 text-lg text-ember">Added! Now text {m.name} the link below.</p>}

      <p className="mt-3 break-all rounded-xl bg-paper p-3 font-mono text-base">{link}</p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <a href={smsHref} className={`${secondaryBtn} text-center`}>
          <ChatIcon />
          Text it
        </a>
        <button onClick={copy} className={secondaryBtn}>
          {copied ? "Copied ✓" : "Copy link"}
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-base text-muted">
        {editingTz ? (
          <select className={inputCls} defaultValue={m.timezone} onChange={(e) => changeTz(e.target.value)} autoFocus>
            {timezones().map((tz) => (
              <option key={tz}>{tz}</option>
            ))}
          </select>
        ) : (
          <button onClick={() => setEditingTz(true)} className="underline">
            {m.timezone}
          </button>
        )}
        <button onClick={reset} disabled={busy} className="text-red-700 underline">
          Reset link
        </button>
      </div>
    </Card>
  );
}

function AddMember({ familyId, defaultTz, onAdded }: { familyId: number; defaultTz: string; onAdded: (id: number) => void }) {
  const [name, setName] = useState("");
  const [role, setRole] = useState<"member" | "viewer">("member");
  const [tz, setTz] = useState(defaultTz);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.addMember(familyId, { name, role, timezone: tz });
      setName("");
      onAdded(r.member.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mt-8">
      <form onSubmit={submit} className="space-y-4">
        <h2 className="text-xl font-bold">Add a person</h2>
        <p className="text-base text-muted">Just a name. They'll get a private link — no account, no password.</p>
        <input className={inputCls} placeholder="Name, e.g. Mom" value={name} onChange={(e) => setName(e.target.value)} required />
        <div className="grid grid-cols-2 gap-2">
          {(["member", "viewer"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRole(r)}
              aria-pressed={role === r}
              className={`rounded-2xl p-3 text-left ring-2 ${role === r ? "bg-chip ring-ink" : "bg-white ring-line"}`}
            >
              <span className="block text-lg font-semibold">{r === "member" ? "Member" : "Viewer"}</span>
              <span className="text-sm text-muted">{r === "member" ? "Does habits & checks in" : "Just watches & cheers"}</span>
            </button>
          ))}
        </div>
        <label className="block">
          <span className="text-lg">Their time zone</span>
          <select className={inputCls} value={tz} onChange={(e) => setTz(e.target.value)}>
            {timezones().map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        {error && <ErrorBox message={error} />}
        <button className={primaryBtn} disabled={busy}>
          {busy ? "Adding…" : "Add and get link"}
        </button>
      </form>
    </Card>
  );
}

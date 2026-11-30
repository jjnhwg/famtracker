import { type FormEvent, useCallback, useEffect, useState } from "react";
import type { Family, Me, Member } from "../api";
import { api, browserTimezone } from "../api";
import { ChatIcon } from "../components/Icons";
import { Card, ErrorBox, Page, Spinner, inputCls, primaryBtn, secondaryBtn } from "../components/Layout";

function timezones(): string[] {
  try {
    return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf("timeZone");
  } catch {
    return [browserTimezone()];
  }
}

function inviteText(name: string, link: string) {
  return `Hi ${name}! This is your private link for our family habit tracker. Tap it and log your habit each day — nothing to install, no password. ${link}`;
}

/** Organizer: add people, and copy / text / reset their private links. */
export default function People({ me }: { me: Me; base: string }) {
  const [family, setFamily] = useState<Family | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setFamily(await api.family(me.familyId));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load.");
    }
  }, [me.familyId]);

  useEffect(() => {
    load();
  }, [load]);

  if (me.role !== "owner") return <Page title="People" back="/"><ErrorBox message="Only the family organizer can manage people." /></Page>;
  if (error) return <Page title="People" back="/"><ErrorBox message={error} onRetry={load} /></Page>;
  if (!family) return <Spinner />;

  const owner = family.members.find((m) => m.role === "owner");
  const people = family.members.filter((m) => m.role !== "owner");

  return (
    <Page title="People & links" back="/">
      <div className="space-y-4">
        {people.length === 0 && <p className="text-[15px] text-muted">No one else yet. Add someone below and text them their link.</p>}
        {people.map((m) => (
          <MemberCard key={m.userId} m={m} highlight={m.userId === justAdded} onChanged={load} />
        ))}
      </div>

      <AddMember
        familyId={family.familyId}
        defaultTz={owner?.timezone ?? browserTimezone()}
        onAdded={async (id) => {
          await load();
          setJustAdded(id);
        }}
      />
    </Page>
  );
}

function MemberCard({ m, highlight, onChanged }: { m: Member; highlight: boolean; onChanged: () => void }) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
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
      await api.resetLink(m.userId);
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  // iOS and Android both accept "sms:?&body=" (number left blank → pick a contact).
  const smsHref = `sms:?&body=${encodeURIComponent(inviteText(m.name, link))}`;

  return (
    <Card className={highlight ? "ring-2 ring-ink" : ""}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-2xl font-bold">{m.name}</h2>
        <span className="text-sm text-muted">{m.timezone}</span>
      </div>
      {highlight && <p className="mt-1 text-base text-ember">Added! Now text {m.name} the link below.</p>}

      <p className="mt-3 break-all rounded-xl bg-paper p-3 font-mono text-sm">{link}</p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <a href={smsHref} className={`${secondaryBtn} text-center`}>
          <ChatIcon />
          Text it
        </a>
        <button onClick={copy} className={secondaryBtn}>
          {copied ? "Copied ✓" : "Copy link"}
        </button>
      </div>

      <div className="mt-3 flex justify-end">
        <button onClick={reset} disabled={busy} className="py-2 text-sm text-red-700 underline">
          Reset link
        </button>
      </div>
    </Card>
  );
}

function AddMember({ familyId, defaultTz, onAdded }: { familyId: string; defaultTz: string; onAdded: (id: string) => void }) {
  const [name, setName] = useState("");
  const [tz, setTz] = useState(defaultTz);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.addMember(familyId, { name: name.trim(), timezone: tz });
      setName("");
      onAdded(r.userId);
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
        <p className="text-base text-muted">Just a name. They get a private link with no account and no password.</p>
        <input className={inputCls} placeholder="Name, e.g. Mom" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
        <label className="block space-y-2">
          <span className="text-sm font-semibold">Their time zone</span>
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

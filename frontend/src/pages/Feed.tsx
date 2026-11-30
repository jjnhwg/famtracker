import { dayLabel, toIso } from "../api";
import { ErrorBox, Page, Spinner } from "../components/Layout";
import { useFamily } from "../useFamily";

export default function Feed() {
  const { family, error, reload, base } = useFamily();
  const back = base || "/";
  if (error) return <Page title="Family feed" back={back}><ErrorBox message={error} onRetry={reload} /></Page>;
  if (!family) return <Spinner />;
  const today = toIso(new Date());

  return (
    <Page title="Family feed" back={back}>
      {family.feed.length === 0 ? (
        <p className="text-xl text-muted">Nothing yet. Check-ins show up here.</p>
      ) : (
        <ul className="space-y-3">
          {family.feed.map((f) => (
            <li key={f.checkin_id} className="rounded-2xl bg-white p-4 text-lg border border-line">
              <p>{f.text}</p>
              {f.note && <p className="mt-1 text-muted">“{f.note}”</p>}
              <p className="mt-1 text-base text-muted">{dayLabel(f.date, today)}</p>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

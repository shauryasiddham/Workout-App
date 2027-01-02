import { useState } from 'react';
import { parseFile, saveBackup, summarise, type FamilyPerson } from '../store/backup';
import { backUpEveryone, here, importPeople, nameOf, shared, usePeople } from '../store/people';
import { ME } from '../store/persist';
import { useStore } from '../store/store';
import type { AppData } from '../domain/types';
import { Avatar } from './People';
import { FilePick } from './RestorePoints';
import { Sheet } from './Sheet';

/** Back up whoever is here: one person, or everyone in one file. */
export async function backUpNow(justMe = false) {
  const st = useStore.getState();
  const everyone = !justMe && shared(usePeople.getState());
  const how = everyone ? await backUpEveryone() : await saveBackup(st.data);
  if (how === 'cancelled') return;
  if (how === 'incomplete') return st.showToast('Someone’s data couldn’t be read, so no file was made. Try again.');
  if (!everyone) st.markExported();
  st.showToast(how === 'shared' ? 'Backup saved' : 'Backup file downloaded');
}

/** Choose a backup file and say yes to what's in it. */
export function ImportBackup() {
  const replaceAll = useStore((s) => s.replaceAll);
  const showToast = useStore((s) => s.showToast);
  const data = useStore((s) => s.data);
  const s = usePeople();
  const [one, setOne] = useState<{ data: AppData; summary: string } | null>(null);
  const [all, setAll] = useState<FamilyPerson[] | null>(null);
  const [off, setOff] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const who = nameOf(s.list.find((p) => p.id === s.current));
  const chosen = all?.filter((p) => !off.includes(p.id)) ?? [];
  const title = (p: FamilyPerson) => p.name || nameOf(s.list.find((x) => x.id === p.id));

  return (
    <>
      <FilePick
        label="Import backup"
        onText={(t) => {
          const r = parseFile(t);
          if (!r.ok) showToast(r.reason);
          else if ('people' in r) {
            setOff([]);
            setAll(r.people);
          } else setOne({ data: r.data, summary: r.summary });
        }}
      />
      {one && (
        <Sheet title={shared(s) ? `Import this for ${who}?` : 'Import this backup?'} onClose={() => setOne(null)}>
          <p style={{ margin: 0 }}>
            The file has <strong>{one.summary}</strong>.
          </p>
          <p className="dim" style={{ margin: 0 }}>
            It replaces {shared(s) ? `what ${who} has now` : 'what’s here now'} ({summarise(data)}). {shared(s) ? 'That' : 'What you have now'} is kept as a restore point first.
          </p>
          <button
            className="btn primary"
            onClick={() => {
              replaceAll(one.data, 'Data imported');
              setOne(null);
            }}
          >
            Import
          </button>
          <button className="btn outline" onClick={() => setOne(null)}>
            Keep what I have
          </button>
        </Sheet>
      )}
      {all && (
        <Sheet title="Who do you want to import?" onClose={() => setAll(null)}>
          <div className="option-list" role="group" aria-label="People in this file">
            {all.map((p) => {
              const known = here(s.list).find((x) => x.id === p.id);
              const empty = p.id === s.current && !data.sessions.length && !data.routines.length;
              return (
                <button key={p.id} className="person-pick" aria-pressed={!off.includes(p.id)} onClick={() => setOff((o) => (o.includes(p.id) ? o.filter((x) => x !== p.id) : [...o, p.id]))}>
                  <Avatar p={{ name: title(p), color: p.color || '#C6F432' }} />
                  <span>
                    <strong>{title(p)}</strong>
                    <br />
                    <span className="muted-small">
                      {summarise(p.data)}. {!known ? 'Added as a new person.' : empty ? 'Goes into your profile.' : p.id === ME && !known.name ? 'Replaces what you have now.' : `Replaces what ${nameOf(known)} has now.`}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <p className="dim" style={{ margin: 0 }}>
            Anything that’s replaced is kept as a restore point first.
          </p>
          <button
            className="btn primary"
            disabled={!chosen.length || busy}
            onClick={async () => {
              setBusy(true);
              const bad = await importPeople(chosen);
              setBusy(false);
              setAll(null);
              showToast(bad.length ? `Couldn’t import ${bad.join(', ')}. Everyone else is done.` : chosen.length === 1 ? `${title(chosen[0])} imported` : `${chosen.length} people imported`);
            }}
          >
            {busy ? 'Importing…' : `Import ${chosen.length === all.length && all.length > 1 ? 'everyone' : chosen.length === 1 ? title(chosen[0]) : `${chosen.length} people`}`}
          </button>
          <button className="btn outline" onClick={() => setAll(null)}>
            Keep what I have
          </button>
        </Sheet>
      )}
    </>
  );
}

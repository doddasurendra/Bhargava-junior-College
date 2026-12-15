import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireStudent } from '@/lib/app/portal';
import { getLang } from '@/lib/i18n-server';
import { ttAll } from '@/lib/teaching/i18n';
import { istLabel, youtubeId } from '@/lib/teaching/logic';
import { markSeen, studentMaterial } from '@/lib/teaching/service';

export const metadata = { title: 'Study material' };
export const dynamic = 'force-dynamic';

const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** One item: files to open or download (private, short-lived links), videos, description. Opening it counts as seen. */
export default async function StudyItemPage({ params }: { params: { id: string } }) {
  const { p } = await requireStudent();
  const r = await studentMaterial(p.studentId, params.id);
  if (!r) notFound();
  await markSeen(p.studentId, r.id);
  const t = ttAll(getLang());
  const f = (key: string, dl = false) => `/api/teaching/file?kind=material&id=${r.id}&key=${encodeURIComponent(key)}${dl ? '&dl=1' : ''}`;
  return (
    <div className="space-y-4">
      <Link href="/app/study" className="text-sm underline">← {t.notes}</Link>
      <div>
        <h1 className="font-display text-2xl text-heading" data-testid="material-title">{r.data.title}</h1>
        <p className="text-xs text-muted">{r.data.subject}{r.data.chapter ? ` · ${r.data.chapter}` : ''}{r.data.topic ? ` · ${r.data.topic}` : ''} · {istLabel(r.data.publishAt ?? r.data.releasedAt ?? r.data.updatedAt)}</p>
      </div>
      {r.data.description && <p className="card whitespace-pre-line p-3 text-sm">{r.data.description}</p>}
      {r.data.files.map((x) => (
        <section key={x.key} className="card p-3 text-sm">
          {x.mime.startsWith('image/') && <img src={f(x.key)} alt={x.name} className="mb-2 w-full rounded-lg" />}
          {x.mime === 'video/mp4' && <video src={f(x.key)} controls preload="metadata" className="mb-2 w-full rounded-lg" />}
          <p className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 truncate font-medium">{x.name} <span className="text-xs text-muted">· {size(x.size)}</span></span>
            <span className="flex gap-3 text-xs font-semibold"><a href={f(x.key)} target="_blank" rel="noopener noreferrer" className="underline">{t.open}</a><a href={f(x.key, true)} className="underline">{t.download}</a></span></p>
        </section>
      ))}
      {r.data.links.map((l) => {
        const yt = youtubeId(l);
        return yt ? (
          <div key={l} className="aspect-video overflow-hidden rounded-xl"><iframe src={`https://www.youtube-nocookie.com/embed/${yt}`} title={r.data.title} allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen className="h-full w-full" /></div>
        ) : <a key={l} href={l} target="_blank" rel="noopener noreferrer" className="card block p-3 text-sm underline">{t.open}: {l}</a>;
      })}
    </div>
  );
}

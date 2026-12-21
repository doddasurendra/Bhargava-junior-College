import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHero, Section } from '@/components/ui';
import { getContent } from '@/lib/cms';
import { formatDate } from '@/lib/dates';

export const metadata: Metadata = {
  title: 'News, Events & Media',
  description: 'Latest announcements, academic updates, exam schedules and media coverage from Bhargava Junior College.',
  alternates: { canonical: '/news' },
};

export default async function NewsPage() {
  const { blog } = await getContent();
  return (
    <>
      <PageHero
        eyebrow="News & Media"
        title="Events, Updates & Announcements"
        intro="Official news, academic guidance articles and important exam notifications from Bhargava Junior College."
      />
      <Section eyebrow="Latest Updates" title="From our newsroom & blog">
        {blog.posts.length === 0 ? (
          <p className="card p-6 text-sm text-muted">No news articles published yet. Please check back soon.</p>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {blog.posts.map((post) => (
              <article key={post.slug} className="card flex flex-col p-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-maroon dark:text-gold">
                  {post.tag} · {formatDate(post.date)}
                </p>
                <h2 className="mt-3 font-display text-xl text-heading">{post.title}</h2>
                <p className="mt-2 flex-1 text-sm leading-6 text-muted">{post.summary}</p>
                <Link href={`/blog/${post.slug}`} className="mt-4 text-sm font-semibold text-maroon hover:underline dark:text-gold">
                  Read article →
                </Link>
              </article>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}

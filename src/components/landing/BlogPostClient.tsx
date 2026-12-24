'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BlogPost, blogPosts } from '@/lib/blog-data';
import { formatDate } from '@/lib/dateUtils';
import { AUTHOR } from '@/lib/site';
import { useCinematic } from '@/components/landing/CinematicProvider';

const categoryColors: Record<string, string> = {
  'Game Design': '#38bdf8',
  'Developer Growth': '#a3ea2a',
  'Game Psychology': '#c084fc',
  'Developer Life': '#facc15',
  'Behind the Scenes': '#fb7185',
  'Technical': '#2dd4bf',
  'Guides': '#4ade80',
};

export default function BlogPostClient({ post }: { post: BlogPost }) {
  const [mounted, setMounted] = useState(false);
  const { triggerCinematic } = useCinematic();

  useEffect(() => {
    setMounted(true);
  }, []);

  const color = categoryColors[post.category] || '#a3ea2a';
  const formattedDate = formatDate(post.date, 'long');

  // Related posts (same category, excluding current)
  const related = blogPosts
    .filter((p) => p.category === post.category && p.slug !== post.slug)
    .slice(0, 3);

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#161e2d',
        backgroundImage:
          'linear-gradient(rgba(163, 234, 42, 0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(163, 234, 42, 0.045) 1px, transparent 1px)',
        backgroundSize: '24px 24px',
        fontFamily: "'Inter', sans-serif",
      }}
    >
      <style>{`
        .blog-content h2 {
          font-family: 'Press Start 2P', monospace;
          font-size: 14px;
          color: #f8fafc;
          line-height: 1.8;
          margin: 40px 0 16px;
          padding-bottom: 8px;
          border-bottom: 2px solid #2b3954;
        }
        .blog-content h3 {
          font-family: 'Press Start 2P', monospace;
          font-size: 10px;
          color: #a3ea2a;
          line-height: 1.8;
          margin: 28px 0 12px;
        }
        .blog-content p {
          font-family: 'Inter', sans-serif;
          font-size: 16px;
          color: #cbd5e1;
          line-height: 1.85;
          margin: 0 0 20px;
        }
        .blog-content ul {
          margin: 0 0 20px;
          padding-left: 24px;
        }
        .blog-content li {
          font-family: 'Inter', sans-serif;
          font-size: 16px;
          color: #cbd5e1;
          line-height: 1.85;
          margin-bottom: 8px;
        }
        .blog-content li strong {
          color: #f8fafc;
          font-weight: 700;
        }
        .blog-content code {
          font-family: 'Courier New', monospace;
          font-size: 13px;
          background: #212c42;
          border: 1px solid #334155;
          padding: 2px 6px;
          color: #a3ea2a;
        }
        .blog-content pre code {
          background: transparent;
          border: none;
          padding: 0;
          color: inherit;
        }
        .blog-content strong {
          color: #f8fafc;
          font-weight: 700;
        }
      `}</style>

      {/* Breadcrumb nav */}
      <div
        style={{
          background: '#212c42',
          borderBottom: '3px solid #334155',
          padding: '80px 24px 20px',
        }}
      >
        <div style={{ maxWidth: '800px', margin: '0 auto' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '24px',
              flexWrap: 'wrap',
            }}
          >
            <Link
              href="/"
              style={{
                fontFamily: "'Press Start 2P', monospace",
                fontSize: '8px',
                color: '#94a3b8',
                textDecoration: 'none',
              }}
            >
              HOME
            </Link>
            <span
              style={{
                fontFamily: "'Press Start 2P', monospace",
                fontSize: '8px',
                color: '#64748b',
              }}
            >
              /
            </span>
            <Link
              href="/blog"
              style={{
                fontFamily: "'Press Start 2P', monospace",
                fontSize: '8px',
                color: '#94a3b8',
                textDecoration: 'none',
              }}
            >
              BLOG
            </Link>
            <span
              style={{
                fontFamily: "'Press Start 2P', monospace",
                fontSize: '8px',
                color: '#64748b',
              }}
            >
              /
            </span>
            <span
              style={{
                fontFamily: "'Press Start 2P', monospace",
                fontSize: '8px',
                color: '#a3ea2a',
              }}
            >
              {post.category.toUpperCase()}
            </span>
          </div>

          {/* Category badge */}
          <div style={{ marginBottom: '20px' }}>
            <span
              style={{
                fontFamily: "'Press Start 2P', monospace",
                fontSize: '8px',
                color,
                border: `2px solid ${color}`,
                padding: '4px 10px',
                display: 'inline-block',
              }}
            >
              {post.category.toUpperCase()}
            </span>
          </div>

          {/* Title */}
          <h1
            style={{
              fontFamily: "'Press Start 2P', monospace",
              fontSize: 'clamp(14px, 2.5vw, 22px)',
              color: '#f8fafc',
              lineHeight: '1.8',
              margin: '0 0 24px 0',
            }}
          >
            {post.title}
          </h1>

          {/* Meta row */}
          <div
            style={{
              display: 'flex',
              gap: '24px',
              flexWrap: 'wrap',
              alignItems: 'center',
              paddingTop: '16px',
              borderTop: '2px solid #2b3954',
            }}
          >
            <span
              style={{
                fontFamily: "'Inter', sans-serif",
                fontSize: '13px',
                color: '#94a3b8',
              }}
            >
              {formattedDate}
            </span>
            <span
              style={{
                fontFamily: "'Press Start 2P', monospace",
                fontSize: '8px',
                color: '#a3ea2a',
              }}
            >
              {post.readTime} MIN READ
            </span>
            <span
              style={{
                fontFamily: "'Inter', sans-serif",
                fontSize: '13px',
                color: '#94a3b8',
              }}
            >
              By {post.author}
            </span>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div style={{ maxWidth: '800px', margin: '0 auto', padding: '48px 24px' }}>
        {/* Article body */}
        <article
          style={{
            background: '#1b263b',
            border: '3px solid #334155',
            boxShadow: '4px 4px 0 #080d17',
            padding: 'clamp(24px, 5vw, 56px)',
            marginBottom: '48px',
          }}
        >
          {/* Excerpt */}
          <p
            style={{
              fontFamily: "'Inter', sans-serif",
              fontSize: '18px',
              color: '#e2e8f0',
              lineHeight: '1.8',
              fontStyle: 'italic',
              borderLeft: `4px solid ${color}`,
              paddingLeft: '20px',
              margin: '0 0 32px 0',
            }}
          >
            {post.excerpt}
          </p>

          {/* Content */}
          <div
            className="blog-content"
            dangerouslySetInnerHTML={{ __html: post.content }}
          />

          {/* Tags */}
          <div
            style={{
              marginTop: '40px',
              paddingTop: '24px',
              borderTop: '2px solid #2b3954',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <span
              style={{
                fontFamily: "'Press Start 2P', monospace",
                fontSize: '8px',
                color: '#94a3b8',
                marginRight: '8px',
                alignSelf: 'center',
              }}
            >
              TAGS:
            </span>
            {post.tags.map((tag) => (
              <span
                key={tag}
                style={{
                  fontFamily: "'Inter', sans-serif",
                  fontSize: '12px',
                  color: '#cbd5e1',
                  background: '#212c42',
                  border: '1px solid #334155',
                  padding: '4px 10px',
                }}
              >
                #{tag}
              </span>
            ))}
          </div>
        </article>

        {/* Author bio — real named author for E-E-A-T */}
        <div
          style={{
            background: '#1b263b',
            border: '3px solid #334155',
            boxShadow: '4px 4px 0 #080d17',
            padding: '28px',
            marginBottom: '48px',
            display: 'flex',
            gap: '20px',
            alignItems: 'flex-start',
          }}
        >
          <div style={{ fontSize: 40, lineHeight: 1, flexShrink: 0 }}>👨‍💻</div>
          <div>
            <div style={{ fontFamily: "'Press Start 2P', monospace", fontSize: 9, color: '#f8fafc', marginBottom: 6 }}>
              {AUTHOR.name}
            </div>
            <div style={{ fontFamily: "'Press Start 2P', monospace", fontSize: 7, color: '#a3ea2a', marginBottom: 12 }}>
              {AUTHOR.role.toUpperCase()}
            </div>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: 14, color: '#cbd5e1', lineHeight: 1.7, margin: 0 }}>
              {AUTHOR.bio}{' '}
              <Link href="/about" style={{ color: '#a3ea2a' }}>More about the team →</Link>
            </p>
          </div>
        </div>

        {/* CTA */}
        <div
          style={{
            background: '#111827',
            border: '3px solid #a3ea2a',
            boxShadow: '4px 4px 0 #4d7c0f',
            padding: '36px',
            textAlign: 'center',
            marginBottom: '48px',
          }}
        >
          <p
            style={{
              fontFamily: "'Press Start 2P', monospace",
              fontSize: '11px',
              color: '#f8fafc',
              lineHeight: '1.8',
              margin: '0 0 8px 0',
            }}
          >
            READY TO EXPERIENCE THIS YOURSELF?
          </p>
          <p
            style={{
              fontFamily: "'Inter', sans-serif",
              fontSize: '14px',
              color: '#cbd5e1',
              margin: '0 0 24px 0',
            }}
          >
            Join a match and see how social deduction changes coding forever.
          </p>
          <button
            onClick={() => triggerCinematic('/lobby')}
            style={{
              display: 'block',
              background: '#a3ea2a',
              color: '#0b111e',
              border: '2px solid #6ea313',
              padding: '12px 24px',
              fontFamily: "'Press Start 2P', monospace",
              fontSize: 8,
              textDecoration: 'none',
              textAlign: 'center',
              boxShadow: '3px 3px 0 #4d7c0f',
              transition: 'transform 0.1s, box-shadow 0.1s',
              cursor: 'pointer',
              width: '100%',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.transform = 'translate(-2px, -2px)';
              (e.currentTarget as HTMLElement).style.boxShadow = '5px 5px 0 #4d7c0f';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.transform = 'translate(0, 0)';
              (e.currentTarget as HTMLElement).style.boxShadow = '3px 3px 0 #4d7c0f';
            }}
          >
            ▶ PLAY NOW
          </button>
        </div>

        {/* Related posts */}
        {related.length > 0 && (
          <div>
            <div style={{ marginBottom: '24px' }}>
              <span
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: '9px',
                  color: '#a3ea2a',
                  border: '2px solid #a3ea2a',
                  padding: '4px 10px',
                  display: 'inline-block',
                }}
              >
                MORE FROM {post.category.toUpperCase()}
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {related.map((r) => (
                <Link
                  key={r.slug}
                  href={`/blog/${r.slug}`}
                  style={{ textDecoration: 'none' }}
                >
                  <div
                    style={{
                      background: '#1b263b',
                      border: '3px solid #334155',
                      boxShadow: '3px 3px 0 #080d17',
                      padding: '20px 24px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '16px',
                      transition: 'transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease',
                      cursor: 'pointer',
                    }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLElement).style.transform = 'translate(-2px,-2px)';
                      (e.currentTarget as HTMLElement).style.borderColor = '#a3ea2a';
                      (e.currentTarget as HTMLElement).style.boxShadow = '5px 5px 0 #080d17';
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLElement).style.transform = 'translate(0,0)';
                      (e.currentTarget as HTMLElement).style.borderColor = '#334155';
                      (e.currentTarget as HTMLElement).style.boxShadow = '3px 3px 0 #080d17';
                    }}
                  >
                    <div>
                      <p
                        style={{
                          fontFamily: "'Press Start 2P', monospace",
                          fontSize: '9px',
                          color: '#f8fafc',
                          lineHeight: '1.7',
                          margin: '0 0 6px 0',
                        }}
                      >
                        {r.title}
                      </p>
                      <span
                        style={{
                          fontFamily: "'Inter', sans-serif",
                          fontSize: '12px',
                          color: '#94a3b8',
                        }}
                      >
                        {r.readTime} min read
                      </span>
                    </div>
                    <span
                      style={{
                        fontFamily: "'Press Start 2P', monospace",
                        fontSize: '10px',
                        color: '#a3ea2a',
                        flexShrink: 0,
                      }}
                    >
                      →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Back to blog */}
        <div style={{ textAlign: 'center', marginTop: '48px' }}>
          <Link
            href="/blog"
            style={{
              fontFamily: "'Press Start 2P', monospace",
              fontSize: '8px',
              color: '#f8fafc',
              border: '2px solid #475569',
              background: '#212c42',
              padding: '10px 20px',
              textDecoration: 'none',
              display: 'inline-block',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = '#a3ea2a';
              (e.currentTarget as HTMLElement).style.color = '#0b111e';
              (e.currentTarget as HTMLElement).style.borderColor = '#a3ea2a';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = '#212c42';
              (e.currentTarget as HTMLElement).style.color = '#f8fafc';
              (e.currentTarget as HTMLElement).style.borderColor = '#475569';
            }}
          >
            ← BACK TO ALL ARTICLES
          </Link>
        </div>
      </div>
    </div>
  );
}

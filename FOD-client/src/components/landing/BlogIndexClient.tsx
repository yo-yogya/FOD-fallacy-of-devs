'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { blogPosts, blogCategories, BlogPost } from '@/lib/blog-data';
import { formatDate } from '@/lib/dateUtils';

const categoryColors: Record<string, string> = {
  'Game Design': '#38bdf8',
  'Developer Growth': '#a3ea2a',
  'Game Psychology': '#c084fc',
  'Developer Life': '#facc15',
  'Behind the Scenes': '#fb7185',
  'Technical': '#2dd4bf',
  'Guides': '#4ade80',
};

function BlogCard({ post }: { post: BlogPost }) {
  const color = categoryColors[post.category] || '#a3ea2a';
  const formattedDate = formatDate(post.date, 'long');

  return (
    <Link href={`/blog/${post.slug}`} style={{ textDecoration: 'none' }}>
      <article
        style={{
          background: '#1b263b',
          border: '3px solid #334155',
          boxShadow: '4px 4px 0 #080d17',
          padding: '28px',
          cursor: 'pointer',
          transition: 'transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLElement).style.transform = 'translate(-2px, -2px)';
          (e.currentTarget as HTMLElement).style.borderColor = '#a3ea2a';
          (e.currentTarget as HTMLElement).style.boxShadow = '6px 6px 0 #080d17';
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.transform = 'translate(0,0)';
          (e.currentTarget as HTMLElement).style.borderColor = '#334155';
          (e.currentTarget as HTMLElement).style.boxShadow = '4px 4px 0 #080d17';
        }}
      >
        {/* Category badge */}
        <div style={{ marginBottom: '16px' }}>
          <span
            style={{
              fontFamily: "'Press Start 2P', monospace",
              fontSize: '7px',
              color,
              border: `2px solid ${color}`,
              padding: '4px 8px',
              display: 'inline-block',
              letterSpacing: '0.05em',
            }}
          >
            {post.category.toUpperCase()}
          </span>
        </div>

        {/* Title */}
        <h2
          style={{
            fontFamily: "'Press Start 2P', monospace",
            fontSize: '12px',
            color: '#f8fafc',
            lineHeight: '1.8',
            margin: '0 0 14px 0',
            flex: 1,
          }}
        >
          {post.title}
        </h2>

        {/* Excerpt */}
        <p
          style={{
            fontFamily: "'Inter', sans-serif",
            fontSize: '14px',
            color: '#cbd5e1',
            lineHeight: '1.7',
            margin: '0 0 20px 0',
          }}
        >
          {post.excerpt}
        </p>

        {/* Tags */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '20px' }}>
          {post.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              style={{
                fontFamily: "'Inter', sans-serif",
                fontSize: '11px',
                color: '#cbd5e1',
                background: '#212c42',
                border: '1px solid #334155',
                padding: '2px 8px',
              }}
            >
              #{tag}
            </span>
          ))}
        </div>

        {/* Meta footer */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '2px solid #2b3954',
            paddingTop: '14px',
            marginTop: 'auto',
          }}
        >
          <span
            style={{
              fontFamily: "'Inter', sans-serif",
              fontSize: '12px',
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
            {post.readTime} MIN READ →
          </span>
        </div>
      </article>
    </Link>
  );
}

export default function BlogIndexClient() {
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredPosts = useMemo(() => {
    let posts = blogPosts;
    if (activeCategory !== 'All') {
      posts = posts.filter((p) => p.category === activeCategory);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      posts = posts.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.excerpt.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return posts;
  }, [activeCategory, searchQuery]);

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
      {/* Header */}
      <div
        style={{
          background: '#212c42',
          borderBottom: '3px solid #334155',
          padding: '80px 24px 40px',
          textAlign: 'center',
        }}
      >
        <div style={{ maxWidth: '800px', margin: '0 auto' }}>
          <div style={{ marginBottom: '16px' }}>
            <span
              style={{
                fontFamily: "'Press Start 2P', monospace",
                fontSize: '8px',
                color: '#a3ea2a',
                border: '2px solid #a3ea2a',
                padding: '4px 12px',
                display: 'inline-block',
                letterSpacing: '0.08em',
              }}
            >
              FOD BLOG
            </span>
          </div>
          <h1
            style={{
              fontFamily: "'Press Start 2P', monospace",
              fontSize: 'clamp(18px, 3vw, 28px)',
              color: '#f8fafc',
              lineHeight: '1.6',
              margin: '0 0 20px 0',
            }}
          >
            INTEL DISPATCH
          </h1>
          <p
            style={{
              fontFamily: "'Inter', sans-serif",
              fontSize: '16px',
              color: '#cbd5e1',
              lineHeight: '1.7',
              maxWidth: '600px',
              margin: '0 auto',
            }}
          >
            Game design, developer psychology, and technical deep-dives
            from the developer behind FOD (Fallacy Of Devs).
          </p>
        </div>
      </div>

      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '48px 24px' }}>
        {/* Search */}
        <div style={{ marginBottom: '32px' }}>
          <input
            type="text"
            placeholder="Search articles..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              maxWidth: '480px',
              padding: '12px 16px',
              fontFamily: "'Inter', sans-serif",
              fontSize: '14px',
              color: '#f8fafc',
              background: '#0d1321',
              border: '3px solid #334155',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
        </div>

        {/* Category filter */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
            marginBottom: '40px',
          }}
        >
          {blogCategories.map((cat) => {
            const isActive = cat === activeCategory;
            return (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: '7px',
                  padding: '8px 14px',
                  cursor: 'pointer',
                  border: `2px solid ${isActive ? '#a3ea2a' : '#334155'}`,
                  background: isActive ? '#a3ea2a' : '#1b263b',
                  color: isActive ? '#0b111e' : '#cbd5e1',
                  transition: 'all 0.15s ease',
                  letterSpacing: '0.05em',
                }}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    (e.currentTarget as HTMLElement).style.background = '#212c42';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    (e.currentTarget as HTMLElement).style.background = '#1b263b';
                  }
                }}
              >
                {cat.toUpperCase()}
              </button>
            );
          })}
        </div>

        {/* Results count */}
        <div style={{ marginBottom: '28px' }}>
          <span
            style={{
              fontFamily: "'Press Start 2P', monospace",
              fontSize: '8px',
              color: '#94a3b8',
            }}
          >
            {filteredPosts.length} ARTICLE{filteredPosts.length !== 1 ? 'S' : ''}
          </span>
        </div>

        {/* Post grid */}
        {filteredPosts.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '80px 24px',
              background: '#1b263b',
              border: '3px solid #334155',
            }}
          >
            <p
              style={{
                fontFamily: "'Press Start 2P', monospace",
                fontSize: '12px',
                color: '#cbd5e1',
              }}
            >
              NO ARTICLES FOUND
            </p>
            <p
              style={{
                fontFamily: "'Inter', sans-serif",
                fontSize: '14px',
                color: '#94a3b8',
                marginTop: '12px',
              }}
            >
              Try a different search term or category.
            </p>
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
              gap: '28px',
            }}
          >
            {filteredPosts.map((post) => (
              <BlogCard key={post.slug} post={post} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

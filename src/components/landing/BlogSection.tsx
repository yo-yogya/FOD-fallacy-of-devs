'use client';
import React from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';

import { blogPosts } from '@/lib/blog-data';
import { formatDate } from '@/lib/dateUtils';

// Map the blogPosts to the format needed for the landing page
const POSTS = blogPosts.slice(0, 10).map(post => ({
  slug: post.slug,
  title: post.title,
  excerpt: post.excerpt,
  date: formatDate(post.date, 'short'),
  readTime: `${post.readTime} MIN READ`,
  tag: post.category.toUpperCase(),
  color: getCategoryColor(post.category),
}));

function getCategoryColor(category: string) {
  const colors: Record<string, string> = {
    'Game Design': '#38bdf8',
    'Developer Growth': '#a3ea2a',
    'Game Psychology': '#fb7185',
    'Developer Life': '#facc15',
    'Behind the Scenes': '#c084fc',
    'Technical': '#2dd4bf',
    'Guides': '#4ade80',
  };
  return colors[category] || '#a3ea2a';
}

export default function BlogSection() {
  return (
    <section
      id="blog"
      style={{
        padding: '100px 0',
        borderTop: '2px solid #2b3954',
      }}
    >
      <motion.div
        className="section-container"
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-100px" }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
      >
        <div style={{ textAlign: 'center', marginBottom: 60 }}>
          <div className="section-label">// INTEL DISPATCHES</div>
          <h2
            style={{
              fontFamily: "'Press Start 2P', monospace",
              fontSize: 'clamp(14px, 2vw, 24px)',
              color: '#f8fafc',
              lineHeight: 1.6,
            }}
          >
            BLOG &amp; ARTICLES
          </h2>
          <p
            style={{
              fontFamily: "'Space Mono', monospace",
              fontSize: 13,
              color: '#cbd5e1',
              marginTop: 12,
            }}
          >
            Field reports, research briefings, and developer dispatches from the FOD team.
          </p>
        </div>

        {/* Featured post */}
        <Link
          href={`/blog/${POSTS[0].slug}`}
          style={{
            textDecoration: 'none',
            display: 'block',
            marginBottom: 20,
          }}
        >
          <div
            className="blog-card"
            style={{
              display: 'grid',
              gridTemplateColumns: '200px 1fr',
              gap: 0,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                background: POSTS[0].color,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                alignItems: 'center',
                padding: 32,
                gap: 12,
              }}
            >
              <div
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: 7,
                  color: 'rgba(11,17,30,0.75)',
                  letterSpacing: '0.2em',
                }}
              >
                FEATURED
              </div>
              <div
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: 28,
                  color: '#0b111e',
                }}
              >
                ★
              </div>
              <div
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: 7,
                  color: '#0b111e',
                  border: '1px solid rgba(11,17,30,0.35)',
                  padding: '4px 10px',
                  textAlign: 'center',
                }}
              >
                {POSTS[0].tag}
              </div>
            </div>
            <div style={{ padding: 32 }}>
              <div
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: 7,
                  color: '#94a3b8',
                  marginBottom: 16,
                }}
              >
                {POSTS[0].date} · {POSTS[0].readTime}
              </div>
              <h3
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: 13,
                  color: '#f8fafc',
                  lineHeight: 1.7,
                  marginBottom: 16,
                }}
              >
                {POSTS[0].title}
              </h3>
              <p
                style={{
                  fontFamily: "'Space Mono', monospace",
                  fontSize: 13,
                  color: '#cbd5e1',
                  lineHeight: 1.8,
                  marginBottom: 24,
                }}
              >
                {POSTS[0].excerpt}
              </p>
              <span
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: 8,
                  color: POSTS[0].color,
                  border: `2px solid ${POSTS[0].color}`,
                  padding: '8px 16px',
                  display: 'inline-block',
                  boxShadow: `2px 2px 0 ${POSTS[0].color}`,
                }}
              >
                READ ARTICLE →
              </span>
            </div>
          </div>
        </Link>

        {/* Other posts grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: 16,
            marginBottom: 40,
          }}
        >
          {POSTS.slice(1).map((post) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              style={{ textDecoration: 'none' }}
            >
              <div className="blog-card" style={{ height: '100%' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 16,
                  }}
                >
                  <span
                    style={{
                      fontFamily: "'Press Start 2P', monospace",
                      fontSize: 7,
                      color: post.color,
                      border: `2px solid ${post.color}`,
                      padding: '3px 8px',
                      background: `${post.color}0d`,
                    }}
                  >
                    {post.tag}
                  </span>
                  <span
                    style={{
                      fontFamily: "'Press Start 2P', monospace",
                      fontSize: 7,
                      color: '#94a3b8',
                    }}
                  >
                    {post.readTime}
                  </span>
                </div>

                <h3
                  style={{
                    fontFamily: "'Press Start 2P', monospace",
                    fontSize: 9,
                    color: '#f8fafc',
                    lineHeight: 1.8,
                    marginBottom: 12,
                  }}
                >
                  {post.title}
                </h3>

                <p
                  style={{
                    fontFamily: "'Space Mono', monospace",
                    fontSize: 11,
                    color: '#cbd5e1',
                    lineHeight: 1.8,
                    marginBottom: 16,
                  }}
                >
                  {post.excerpt}
                </p>

                <div
                  style={{
                    fontFamily: "'Press Start 2P', monospace",
                    fontSize: 7,
                    color: '#94a3b8',
                  }}
                >
                  {post.date}
                </div>
              </div>
            </Link>
          ))}
        </div>

        {/* View all button */}
        <div style={{ textAlign: 'center' }}>
          <Link href="/blog" className="pixel-btn pixel-btn-blue" style={{ fontSize: 9 }}>
            VIEW ALL ARTICLES →
          </Link>
        </div>
      </motion.div>
    </section>
  );
}

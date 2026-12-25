'use client';
import React, { useState } from 'react';
import Navbar from './Navbar';
import Footer from './Footer';

interface FormData {
  name: string;
  email: string;
  type: string;
  message: string;
}

interface FormErrors {
  name?: string;
  email?: string;
  type?: string;
  message?: string;
}

const CONTACT_TYPES = [
  'General Question',
  'Bug Report',
  'Partnership Inquiry',
  'Business Inquiry',
  'Press / Media',
  'Other',
];

export default function ContactForm() {
  const [form, setForm] = useState<FormData>({ name: '', email: '', type: '', message: '' });
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  function validate(): boolean {
    const e: FormErrors = {};
    if (!form.name || form.name.trim().length < 2) e.name = 'NAME MUST BE AT LEAST 2 CHARACTERS';
    if (!form.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'PLEASE ENTER A VALID EMAIL';
    if (!form.type) e.type = 'PLEASE SELECT A SUBJECT TYPE';
    if (!form.message || form.message.trim().length < 20) e.message = 'MESSAGE MUST BE AT LEAST 20 CHARACTERS';
    if (form.message && form.message.length > 2000) e.message = 'MESSAGE MUST BE UNDER 2000 CHARACTERS';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setSending(true);
    setApiError(null);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        setSubmitted(true);
      } else {
        const data = await res.json().catch(() => null);
        setApiError(data?.error || 'Something went wrong. Please try again.');
      }
    } catch {
      setApiError('Network error. Please try again, or email us directly.');
    } finally {
      setSending(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '12px 14px',
    fontFamily: "'Space Mono', monospace",
    fontSize: 13,
    color: '#f8fafc',
    background: '#0d1321',
    border: '2px solid #334155',
    outline: 'none',
    boxSizing: 'border-box',
    display: 'block',
  };

  const labelStyle: React.CSSProperties = {
    fontFamily: "'Press Start 2P', monospace",
    fontSize: 7,
    color: '#f8fafc',
    display: 'block',
    marginBottom: 8,
    letterSpacing: '0.1em',
  };

  const errorStyle: React.CSSProperties = {
    fontFamily: "'Press Start 2P', monospace",
    fontSize: 6,
    color: '#fda4af',
    marginTop: 6,
    display: 'block',
    padding: '3px 6px',
    background: 'rgba(235, 0, 55, 0.14)',
    border: '1px solid rgba(235, 0, 55, 0.4)',
  };

  return (
    <div style={{ background: '#161e2d', minHeight: '100vh' }}>
      <Navbar />
      <main style={{ maxWidth: 1000, margin: '0 auto', padding: '100px 24px 80px' }}>
        {/* Header */}
        <div style={{ marginBottom: 56 }}>
          <div
            style={{
              fontFamily: "'Press Start 2P', monospace",
              fontSize: 8,
              color: '#a3ea2a',
              border: '2px solid #a3ea2a',
              padding: '4px 10px',
              display: 'inline-block',
              marginBottom: 16,
              letterSpacing: '0.15em',
              background: 'rgba(163, 234, 42, 0.08)',
            }}
          >
            GET IN TOUCH
          </div>
          <h1
            style={{
              fontFamily: "'Press Start 2P', monospace",
              fontSize: 'clamp(16px, 2.2vw, 28px)',
              color: '#f8fafc',
              lineHeight: 1.6,
              marginBottom: 12,
            }}
          >
            CONTACT US
          </h1>
          <p
            style={{
              fontFamily: "'Space Mono', monospace",
              fontSize: 15,
              color: '#cbd5e1',
              lineHeight: 1.7,
            }}
          >
            Questions? Bugs? Partnership ideas? We read every message and reply within 48 hours.
          </p>
        </div>

        {submitted ? (
          /* ─── Success State ─── */
          <div
            className="game-panel"
            style={{
              padding: 60,
              textAlign: 'center',
              maxWidth: 600,
              margin: '0 auto',
              borderColor: '#a3ea2a',
              boxShadow: '4px 4px 0 #4d7c0f',
            }}
          >
            <div style={{ fontSize: 48, marginBottom: 24 }}>✉️</div>
            <div
              style={{
                fontFamily: "'Press Start 2P', monospace",
                fontSize: 14,
                color: '#a3ea2a',
                lineHeight: 1.6,
                marginBottom: 16,
              }}
            >
              MESSAGE RECEIVED.
            </div>
            <p
              style={{
                fontFamily: "'Space Mono', monospace",
                fontSize: 14,
                color: '#cbd5e1',
                lineHeight: 1.8,
                marginBottom: 32,
              }}
            >
              We&apos;ll get back to you at <strong>{form.email}</strong> within 48 hours.
              Thanks for reaching out!
            </p>
            <button
              onClick={() => { setSubmitted(false); setForm({ name: '', email: '', type: '', message: '' }); }}
              className="pixel-btn pixel-btn-light"
              style={{ fontSize: 8 }}
            >
              ↺ SEND ANOTHER MESSAGE
            </button>
          </div>
        ) : (
          /* ─── Form + Info ─── */
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 360px',
              gap: 32,
              alignItems: 'start',
            }}
          >
            {/* Form */}
            <div className="game-panel" style={{ padding: 40 }}>
              <form onSubmit={handleSubmit} noValidate>
                <div style={{ marginBottom: 24 }}>
                  <label style={labelStyle}>YOUR NAME *</label>
                  <input
                    type="text"
                    style={{ ...inputStyle, borderColor: errors.name ? '#eb0037' : '#334155' }}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Enter your name"
                    maxLength={100}
                  />
                  {errors.name && <span style={errorStyle}>{errors.name}</span>}
                </div>

                <div style={{ marginBottom: 24 }}>
                  <label style={labelStyle}>EMAIL ADDRESS *</label>
                  <input
                    type="email"
                    style={{ ...inputStyle, borderColor: errors.email ? '#eb0037' : '#334155' }}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="your@email.com"
                    maxLength={200}
                  />
                  {errors.email && <span style={errorStyle}>{errors.email}</span>}
                </div>

                <div style={{ marginBottom: 24 }}>
                  <label style={labelStyle}>SUBJECT TYPE *</label>
                  <select
                    style={{ ...inputStyle, borderColor: errors.type ? '#eb0037' : '#334155', appearance: 'none', cursor: 'pointer' }}
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                  >
                    <option value="">Select a subject...</option>
                    {CONTACT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  {errors.type && <span style={errorStyle}>{errors.type}</span>}
                </div>

                <div style={{ marginBottom: 32 }}>
                  <label style={labelStyle}>
                    MESSAGE * ({form.message.length}/2000)
                  </label>
                  <textarea
                    rows={6}
                    style={{ ...inputStyle, resize: 'vertical', borderColor: errors.message ? '#eb0037' : '#334155' }}
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    placeholder="Write your message here (minimum 20 characters)..."
                    maxLength={2000}
                  />
                  {errors.message && <span style={errorStyle}>{errors.message}</span>}
                </div>

                {apiError && (
                  <div style={{ ...errorStyle, fontSize: 7, marginTop: 0, marginBottom: 12 }}>{apiError}</div>
                )}
                <button
                  type="submit"
                  disabled={sending}
                  className="pixel-btn pixel-btn-blue"
                  style={{ fontSize: 9, width: '100%', opacity: sending ? 0.6 : 1, cursor: sending ? 'not-allowed' : 'pointer' }}
                >
                  {sending ? 'SENDING…' : 'SEND MESSAGE →'}
                </button>
              </form>
            </div>

            {/* Info card */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div className="game-panel" style={{ padding: 28 }}>
                <div
                  style={{
                    fontFamily: "'Press Start 2P', monospace",
                    fontSize: 8,
                    color: '#a3ea2a',
                    marginBottom: 20,
                    letterSpacing: '0.1em',
                  }}
                >
                  📧 CONTACT INFO
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <div style={{ fontFamily: "'Press Start 2P', monospace", fontSize: 7, color: '#94a3b8', marginBottom: 6 }}>
                      EMAIL
                    </div>
                    <a
                      href="mailto:guptadiwanshu2007@gmail.com"
                      style={{ color: '#a3ea2a', textDecoration: 'none' }}
                    >
                      guptadiwanshu2007@gmail.com
                    </a>
                  </div>
                  <div>
                    <div style={{ fontFamily: "'Press Start 2P', monospace", fontSize: 7, color: '#94a3b8', marginBottom: 6 }}>
                      RESPONSE TIME
                    </div>
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 13, color: '#cbd5e1' }}>
                      Within 48 hours
                    </div>
                  </div>
                  <div>
                    <div style={{ fontFamily: "'Press Start 2P', monospace", fontSize: 7, color: '#94a3b8', marginBottom: 6 }}>
                      FOR BUGS
                    </div>
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 13, color: '#cbd5e1' }}>
                      Use &quot;Bug Report&quot; subject above for fastest response
                    </div>
                  </div>
                </div>
              </div>

              <div className="game-panel" style={{ padding: 28, borderColor: '#a3ea2a', boxShadow: '3px 3px 0 #4d7c0f' }}>
                <div style={{ fontFamily: "'Press Start 2P', monospace", fontSize: 8, color: '#a3ea2a', marginBottom: 12 }}>
                  ✓ WE REPLY TO EVERY MESSAGE
                </div>
                <p style={{ fontFamily: "'Space Mono', monospace", fontSize: 12, color: '#cbd5e1', lineHeight: 1.7, marginBottom: 0 }}>
                  No auto-replies. Real humans read and respond to all inquiries, including bug reports, partnership ideas, and general questions.
                </p>
              </div>
            </div>
          </div>
        )}
      </main>

      <style>{`
        @media (max-width: 768px) {
          form + div { grid-template-columns: 1fr !important; }
        }
      `}</style>
      <Footer />
    </div>
  );
}

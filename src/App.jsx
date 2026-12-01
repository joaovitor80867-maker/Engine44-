   import React, { useEffect, useState } from 'react';
import { supabase, getOrCreateProfile, generateAppCode } from './lib/service';

export default function App() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState({ credits: 10, plan: 'starter' });
  const [projects, setProjects] = useState([]);
  const [active, setActive] = useState(null);
  const [prompt, setPrompt] = useState('');
  const [platform, setPlatform] = useState('website');
  const [tab, setTab] = useState('chat');
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [authMsg, setAuthMsg] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user) return;
    getOrCreateProfile(session.user).then(setProfile);
    supabase.from('projects').select('*').order('created_at', { ascending: false }).then(({ data }) => setProjects(data || []));
  }, [session]);

  async function handleAuth(e) {
    e.preventDefault();
    setBusy(true); setAuthMsg('');
    const { error } = isSignUp
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });
    if (error) setAuthMsg(error.message);
    setBusy(false);
  }

  async function createProject() {
    if (prompt.trim().length < 2 || busy) return;
    setBusy(true);
    const name = prompt.trim().split(/\s+/).slice(0, 4).join(' ');
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'app';
    const { data: proj } = await supabase.from('projects').insert({
      user_id: session.user.id, name, description: prompt.trim(), slug, target_platform: platform, preview_html: ''
    }).select().single();
    if (proj) {
      setProjects([proj, ...projects]);
      setActive(proj);
      const firstPrompt = prompt.trim();
      setPrompt('');
      await runAI(proj, firstPrompt, []);
    }
    setBusy(false);
  }

  async function runAI(proj, text, prevMsgs) {
    setBusy(true);
    const userMsg = { id: Date.now(), role: 'user', content: text };
    const nextMsgs = [...prevMsgs, userMsg];
    setMessages(nextMsgs);
    try {
      const html = await generateAppCode(text, proj.target_platform, proj.preview_html);
      await supabase.from('projects').update({ preview_html: html }).eq('id', proj.id);
      const updated = { ...proj, preview_html: html };
      setActive(updated);
      setProjects((list) => list.map((p) => (p.id === proj.id ? updated : p)));
      setMessages([...nextMsgs, { id: Date.now() + 1, role: 'assistant', content: 'Código gerado e preview atualizado!' }]);
      setTab('preview');
    } catch (err) {
      setMessages([...nextMsgs, { id: Date.now() + 1, role: 'assistant', content: 'Erro: ' + err.message }]);
    }
    setBusy(false);
  }

  if (loading) return <div style={{ padding: 40, textAlign: 'center', fontFamily: 'sans-serif' }}>Carregando Engine 44...</div>;

  if (!session) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(#FEF08A, #FFF)', fontFamily: 'sans-serif', padding: 16 }}>
        <form onSubmit={handleAuth} style={{ background: '#FFF', padding: 24, borderRadius: 24, width: '100%', maxWidth: 360, boxShadow: '0 10px 30px rgba(0,0,0,0.08)' }}>
          <div style={{ display: 'inline-block', background: '#FACC15', border: '2px solid #18181B', borderRadius: 10, padding: '2px 8px', fontWeight: 900, fontSize: 12, marginBottom: 12 }}>Engine 44</div>
          <h2 style={{ margin: '0 0 16px', fontSize: 20 }}>{isSignUp ? 'Criar conta' : 'Entrar no Engine 44'}</h2>
          <input type="email" required placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: '100%', padding: 10, marginBottom: 10, borderRadius: 10, border: '1px solid #DDD', boxSizing: 'border-box' }} />
          <input type="password" required placeholder="Senha" value={password} onChange={(e) => setPassword(e.target.value)} style={{ width: '100%', padding: 10, marginBottom: 12, borderRadius: 10, border: '1px solid #DDD', boxSizing: 'border-box' }} />
          {authMsg && <p style={{ color: 'red', fontSize: 12 }}>{authMsg}</p>}
          <button type="submit" disabled={busy} style={{ width: '100%', padding: 12, borderRadius: 12, background: '#18181B', color: '#FFF', fontWeight: 700, border: 0 }}>{busy ? 'Aguarde...' : isSignUp ? 'Cadastrar' : 'Entrar'}</button>
          <button type="button" onClick={() => setIsSignUp(!isSignUp)} style={{ width: '100%', marginTop: 12, background: 'none', border: 0, textDecoration: 'underline', fontSize: 12 }}>{isSignUp ? 'Já tenho conta' : 'Criar conta grátis'}</button>
        </form>
      </div>
    );
  }

  if (active) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', fontFamily: 'sans-serif', background: '#FAF9F6' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', background: '#FFF', borderBottom: '1px solid #EEE' }}>
          <button onClick={() => { setActive(null); setMessages([]); }} style={{ border: 0, background: 'none', fontWeight: 700, fontSize: 15 }}>← {active.name}</button>
          <span style={{ background: '#FEF9C3', padding: '4px 10px', borderRadius: 99, fontSize: 12, fontWeight: 700 }}>⚡ {profile.credits}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, padding: 12 }}>
          {['chat', 'code', 'preview'].map((t) => (
            <button key={t} onClick={() => setTab(t)} style={{ padding: 8, borderRadius: 99, border: 0, fontWeight: 700, fontSize: 12, background: tab === t ? '#18181B' : '#E4E4E7', color: tab === t ? '#FFF' : '#333' }}>
              {t === 'chat' ? 'Chat' : t === 'code' ? 'Código' : 'Preview'}
            </button>
          ))}
        </div>
        {tab === 'chat' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 16 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {messages.map((m) => (
                <div key={m.id} style={{ padding: 12, borderRadius: 14, fontSize: 13, background: m.role === 'user' ? '#FEF08A' : '#FFF', border: '1px solid #E4E4E7' }}>{m.content}</div>
              ))}
              {busy && <div style={{ fontSize: 13, color: '#666' }}>✨ Gerando código com IA...</div>}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Peça uma alteração..." style={{ flex: 1, padding: 12, borderRadius: 12, border: '1px solid #DDD' }} />
              <button onClick={() => { const t = chatInput; setChatInput(''); runAI(active, t, messages); }} disabled={busy || chatInput.trim().length < 2} style={{ padding: '0 16px', borderRadius: 12, background: '#18181B', color: '#FFF', border: 0, fontWeight: 700 }}>Enviar</button>
            </div>
          </div>
        )}
        {tab === 'code' && <pre style={{ flex: 1, margin: 16, padding: 14, borderRadius: 14, background: '#18181B', color: '#F4F4F5', fontSize: 11, overflow: 'auto' }}>{active.preview_html || 'Nenhum código ainda.'}</pre>}
        {tab === 'preview' && <iframe title="Preview" srcDoc={active.preview_html} style={{ flex: 1, margin: 16, border: '1px solid #DDD', borderRadius: 14, background: '#FFF', minHeight: 480 }} />}
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(#FEF08A, #FFF 45%)', fontFamily: 'sans-serif', padding: '16px 16px 60px' }}>
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ background: '#FACC15', border: '2px solid #18181B', borderRadius: 10, padding: '2px 8px', fontWeight: 900, fontSize: 12 }}>Engine 44</span>
            <strong>Engine44</strong>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ background: '#FFF', padding: '5px 12px', borderRadius: 99, fontSize: 12, fontWeight: 700 }}>⚡ {profile.credits}</span>
            <button onClick={() => supabase.auth.signOut()} style={{ background: '#18181B', color: '#FFF', border: 0, borderRadius: 99, padding: '6px 12px', fontSize: 12 }}>Sair</button>
          </div>
        </div>

        <h1 style={{ textAlign: 'center', fontSize: 28, fontWeight: 900, marginBottom: 8 }}>O que vamos construir hoje no Engine 44?</h1>
        <p style={{ textAlign: 'center', color: '#52525B', fontSize: 14, marginBottom: 20 }}>Descreva o software em português. A IA escreve os arquivos e monta o preview.</p>

        <div style={{ background: '#FFF', borderRadius: 24, padding: 16, boxShadow: '0 10px 30px rgba(0,0,0,0.07)' }}>
          <textarea rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="✨ Descreva o software que você quer..." style={{ width: '100%', border: 0, outline: 'none', fontSize: 14, resize: 'none', boxSizing: 'border-box' }} />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
            {[['website', '🌐 Website'], ['saas', '⊞ Web App SaaS'], ['mobile', '📱 App Mobile']].map(([id, label]) => (
    

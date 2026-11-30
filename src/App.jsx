
import React, { useEffect, useState } from 'react';
import { supabase, getOrCreateProfile, generateAppCode } from './lib/service';

export default function App() {
  const [session, setSession] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [profile, setProfile] = useState({ credits: 10, plan: 'starter' });
  const [projects, setProjects] = useState([]);
  const [activeProject, setActiveProject] = useState(null);
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoadingAuth(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user) return;
    getOrCreateProfile(session.user).then(setProfile);
    loadProjects();
  }, [session]);

  async function loadProjects() {
    const { data } = await supabase
      .from('projects')
      .select('*')
      .order('created_at', { ascending: false });
    setProjects(data || []);
  }

  if (loadingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FFFDF5] text-zinc-700 text-sm">
        Carregando o Engine 44...
      </div>
    );
  }

  if (!session) {
    return <AuthScreen />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FDE047]/45 via-[#FEF9C3]/40 to-white text-zinc-900 font-sans">
      {activeProject ? (
        <StudioView
          project={activeProject}
          profile={profile}
          setProfile={setProfile}
          onBack={() => {
            setActiveProject(null);
            loadProjects();
          }}
          onOpenUpgrade={() => setUpgradeOpen(true)}
          onUpdateProject={(updated) => setActiveProject(updated)}
        />
      ) : (
        <DashboardView
          user={session.user}
          profile={profile}
          projects={projects}
          onOpenProject={(proj) => setActiveProject(proj)}
          onProjectCreated={(proj) => {
            setProjects((prev) => [proj, ...prev]);
            setActiveProject(proj);
          }}
          onDeleteProject={async (id) => {
            await supabase.from('projects').delete().eq('id', id);
            setProjects((prev) => prev.filter((p) => p.id !== id));
          }}
          onOpenUpgrade={() => setUpgradeOpen(true)}
        />
      )}

      {upgradeOpen && (
        <UpgradeModal
          profile={profile}
          onClose={() => setUpgradeOpen(false)}
          onSelectPlan={async (plan, creditsToAdd) => {
            const newCredits = plan === 'studio' ? 999999 : (profile.credits || 0) + creditsToAdd;
            await supabase
              .from('profiles')
              .update({ plan, credits: newCredits })
              .eq('id', session.user.id);
            setProfile({ ...profile, plan, credits: newCredits });
            setUpgradeOpen(false);
          }}
        />
      )}
    </div>
  );
}

function AuthScreen() {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    const { error: authErr } = isRegister
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });

    if (authErr) setError(authErr.message);
    setLoading(false);
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-[#FDE047]/50 to-white px-4">
      <div className="w-full max-w-sm bg-white rounded-3xl shadow-xl border border-zinc-200/80 p-6">
        <div className="flex items-center gap-2 mb-6">
          <div className="bg-[#FACC15] border-2 border-zinc-900 rounded-xl px-2 py-0.5 font-black text-xs leading-tight text-center">
            Engine<br />44
          </div>
          <span className="font-bold text-lg">Engine44</span>
        </div>

        <h1 className="text-xl font-bold mb-1">
          {isRegister ? 'Criar sua conta' : 'Entrar no estúdio'}
        </h1>
        <p className="text-xs text-zinc-500 mb-5">
          Ganhe 10 créditos gratuitos para criar softwares com IA.
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="email"
            required
            placeholder="Seu e-mail"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm outline-none focus:border-zinc-900"
          />
          <input
            type="password"
            required
            placeholder="Sua senha (mín. 6 caracteres)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm outline-none focus:border-zinc-900"
          />
          {error && <p className="text-xs text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800 disabled:opacity-50"
          >
            {loading ? 'Aguarde...' : isRegister ? 'Criar conta grátis' : 'Entrar'}
          </button>
        </form>

        <button
          type="button"
          onClick={() => setIsRegister(!isRegister)}
          className="w-full mt-4 text-xs text-zinc-600 underline"
        >
          {isRegister ? 'Já tem conta? Entrar' : 'Não tem conta? Cadastre-se grátis'}
        </button>
      </div>
    </div>
  );
}

function DashboardView({ user, profile, projects, onOpenProject, onProjectCreated, onDeleteProject, onOpenUpgrade }) {
  const [prompt, setPrompt] = useState('');
  const [platform, setPlatform] = useState('website');
  const [creating, setCreating] = useState(false);

  const initials = (user.email || 'US').slice(0, 2).toUpperCase();

  async function handleCreate() {
    if (prompt.trim().length < 2 || creating) return;
    if ((profile.credits ?? 0) <= 0 && profile.plan !== 'studio') {
      onOpenUpgrade();
      return;
    }

    setCreating(true);
    const name = prompt.trim().split(/\s+/).slice(0, 4).join(' ');
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'projeto';

    const { data: project, error } = await supabase
      .from('projects')
      .insert({
        user_id: user.id,
        name,
        description: prompt.trim().slice(0, 400),
        slug,
        target_platform: platform,
        preview_html: '',
      })
      .select()
      .single();

    if (!error && project) {
      await supabase.from('prompt_messages').insert({
        project_id: project.id,
        user_id: user.id,
        role: 'user',
        content: prompt.trim(),
      });
      onProjectCreated({ ...project, initialPrompt: prompt.trim() });
    }
    setCreating(false);
  }

  return (
    <div className="max-w-3xl mx-auto px-4 pb-16">
      <header className="flex items-center justify-between py-4">
        <div className="flex items-center gap-2">
          <div className="bg-[#FACC15] border-2 border-zinc-900 rounded-xl px-2 py-0.5 font-black text-[11px] leading-tight text-center">
            Engine<br />44
          </div>
          <span className="font-bold text-base">Engine44</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onOpenUpgrade}
            className="flex items-center gap-1 bg-white/90 border border-amber-200 px-3 py-1.5 rounded-full text-xs font-bold shadow-sm"
          >
            <span>⚡</span>
            <span>{profile.plan === 'studio' ? '∞' : profile.credits}</span>
          </button>
          <button
            onClick={onOpenUpgrade}
            className="bg-zinc-900 text-white px-3.5 py-1.5 rounded-full text-xs font-semibold"
          >
            Upgrade
          </button>
          <button
            onClick={() => supabase.auth.signOut()}
            title="Sair"
            className="w-8 h-8 rounded-full bg-[#FDE047] border border-amber-300 text-xs font-bold flex items-center justify-center"
          >
            {initials}
          </button>
        </div>
      </header>

      <section className="text-center mt-6 mb-8">
        <span className="inline-flex items-center gap-1.5 bg-white/90 border border-zinc-200/80 px-3 py-1 rounded-full text-xs font-medium text-zinc-700 shadow-sm mb-4">
          <span className="w-2 h-2 rounded-full bg-amber-500" />
          Estúdio de criação por IA
        </span>

        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-zinc-900 mb-3">
          O que vamos construir hoje no Engine 44?
        </h1>
        <p className="text-sm text-zinc-600 max-w-md mx-auto">
          Descreva o software em português. A IA escreve os arquivos, monta o preview e você ajusta conversando.
        </p>

        <div className="mt-6 bg-white rounded-3xl shadow-xl border border-zinc-200/80 p-4 text-left">
          <textarea
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="✨ Descreva o software que você quer: telas, dados, integrações, o estilo visual..."
            className="w-full resize-none border-0 outline-none text-sm text-zinc-800 placeholder:text-zinc-400"
          />

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-zinc-100">
            {[
              { id: 'website', label: '🌐 Website' },
              { id: 'saas', label: '⊞ Web App SaaS' },
            

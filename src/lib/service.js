import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const geminiApiKey = import.meta.env.VITE_GEMINI_API_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export async function getOrCreateProfile(user) {
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (data) return data;

  const { data: created } = await supabase
    .from('profiles')
    .insert({ id: user.id, email: user.email, credits: 10, plan: 'starter' })
    .select()
    .single();

  return created || { id: user.id, email: user.email, credits: 10, plan: 'starter' };
}

export async function generateAppCode(prompt, platform, currentHtml = '') {
  const systemPrompt = `Você é a IA do Engine 44. Crie uma aplicação completa e funcional do tipo "${platform}" usando HTML5, Tailwind CSS (<script src="https://tailwindcss.com"></script>) e JavaScript puro embutido.
Regras obrigatórias:
- Retorne APENAS o código HTML puro começando com <!DOCTYPE html> e terminando com </html>.
- Não use blocos markdown (\`\`\`html) nem explicações antes ou depois.
- Interface moderna, interativa, responsiva e totalmente em português do Brasil.
${currentHtml ? `\nCódigo atual do projeto para você modificar e evoluir conforme o pedido:\n${currentHtml}` : ''}`;

    const endpoint = ['https://googleapis.com', 'v1beta/models/gemini-2.5-flash:generateContent?key='].join('/') + geminiApiKey;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `${systemPrompt}\n\nPedido do usuário: ${prompt}` }] }],
    }),
  });

  const json = await res.json();
  if (!res.ok) throw new Error(json.error?.message || 'Erro ao gerar código na IA');

  const candidate = json.candidates && json.candidates[0];
  const part = candidate && candidate.content && candidate.content.parts && candidate.content.parts[0];
  let html = (part && part.text) || '';
  html = html.replace(/^```html\s*/i, '').replace(/```\s*$/i, '').trim();
  return html;
}

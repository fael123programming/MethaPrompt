const $ = id => document.getElementById(id);
const state = { themes: [], prompts: [], selected: null, editor: null, mode: 'orb' };
const show = (id, visible) => { $(id).hidden = !visible; };
function report(error) { $('notice').textContent = error.message || 'Não foi possível concluir a operação.'; show('notice', true); }
function clearNotice() { show('notice', false); }
function button(label, title, className, callback) {
  const el = document.createElement('button'); el.className = className; el.textContent = label; el.title = title; el.setAttribute('aria-label', title); el.addEventListener('click', callback); return el;
}
async function refreshThemes() {
  state.themes = await window.metha.themes();
  if (!state.themes.some(t => t.id === state.selected)) state.selected = state.themes[0]?.id ?? null;
  const container = $('themes'); container.replaceChildren();
  for (const theme of state.themes) {
    const el = button(theme.name, `Abrir tema ${theme.name}`, `theme-chip${theme.id === state.selected ? ' selected' : ''}`, async () => {
      state.selected = theme.id; $('search').value = ''; clearNotice(); await render();
    });
    const count = document.createElement('span'); count.textContent = theme.count; el.append(count); container.append(el);
  }
  if (!state.themes.length) { const p = document.createElement('p'); p.className = 'empty-themes'; p.textContent = 'Crie seu primeiro tema para começar.'; container.append(p); }
}
async function refreshPrompts() {
  const search = $('search').value.trim();
  const theme = state.themes.find(t => t.id === state.selected);
  $('list-label').textContent = search ? 'PESQUISA' : 'TEMA';
  $('list-title').textContent = search ? 'Resultados' : theme?.name || 'Selecione um tema';
  show('theme-actions', !!theme && !search); show('new-prompt', !!theme && !search);
  state.prompts = search || theme ? await window.metha.prompts({ themeId: state.selected, search }) : [];
  const container = $('prompts'); container.replaceChildren();
  if (!state.prompts.length) {
    const empty = document.createElement('div'); empty.className = 'empty';
    empty.textContent = search ? 'Nenhum prompt encontrado.' : theme ? 'Nenhum prompt por aqui ainda. Adicione o primeiro.' : 'Seus prompts aparecerão aqui.';
    container.append(empty); return;
  }
  for (const prompt of state.prompts) {
    const row = document.createElement('div'); row.className = 'prompt-row';
    const use = document.createElement('button'); use.className = 'prompt-main'; use.title = 'Copiar e inserir prompt';
    const icon = document.createElement('span'); icon.className = 'prompt-icon'; icon.textContent = '↗';
    const details = document.createElement('span'); details.className = 'prompt-details';
    const title = document.createElement('strong'); title.textContent = prompt.title;
    const preview = document.createElement('small'); preview.textContent = search ? `${prompt.theme_name} · ${prompt.content}` : prompt.content;
    details.append(title, preview); use.append(icon, details); use.addEventListener('click', async () => { try { await window.metha.usePrompt(prompt.id); } catch (error) { report(error); } });
    const actions = document.createElement('div'); actions.className = 'row-actions';
    actions.append(button('✎', 'Editar prompt', 'icon small', () => editPrompt(prompt)), button('×', 'Excluir prompt', 'icon small danger', async () => {
      if (!confirm(`Excluir o prompt “${prompt.title}”?`)) return;
      try { await window.metha.deletePrompt(prompt.id); await render(); } catch (error) { report(error); }
    })); row.append(use, actions); container.append(row);
  }
}
async function render() { try { await refreshThemes(); await refreshPrompts(); } catch (error) { report(error); } }
function startEditor(type, item = null) {
  state.editor = { type, item }; clearNotice(); show('browse', false); show('editor', true); show('form-error', false);
  $('editor-title').textContent = type === 'theme' ? (item ? 'Editar tema' : 'Novo tema') : (item ? 'Editar prompt' : 'Novo prompt');
  $('name-label').textContent = type === 'theme' ? 'Nome do tema' : 'Título';
  $('name').maxLength = type === 'theme' ? 100 : 200;
  $('name').value = item ? (type === 'theme' ? item.name : item.title) : '';
  show('prompt-fields', type === 'prompt');
  $('prompt-content').required = type === 'prompt';
  $('prompt-content').value = type === 'prompt' && item ? item.content : '';
  $('theme-select').replaceChildren();
  for (const theme of state.themes) { const option = document.createElement('option'); option.value = theme.id; option.textContent = theme.name; $('theme-select').append(option); }
  if (type === 'prompt') $('theme-select').value = String(item?.theme_id ?? state.selected);
  $('name').focus();
}
function editPrompt(prompt) { startEditor('prompt', prompt); }
function back() { state.editor = null; show('editor', false); show('browse', true); clearNotice(); render(); }
$('new-theme').addEventListener('click', () => startEditor('theme'));
$('edit-theme').addEventListener('click', () => startEditor('theme', state.themes.find(t => t.id === state.selected)));
$('delete-theme').addEventListener('click', async () => {
  const theme = state.themes.find(t => t.id === state.selected);
  if (!theme || !confirm(`Excluir o tema “${theme.name}” e todos os seus ${theme.count} prompt(s)?`)) return;
  try { await window.metha.deleteTheme(theme.id); state.selected = null; await render(); } catch (error) { report(error); }
});
$('new-prompt').addEventListener('click', () => startEditor('prompt'));
$('back').addEventListener('click', back);
$('form').addEventListener('submit', async event => {
  event.preventDefault(); const { type, item } = state.editor;
  try {
    if (type === 'theme') state.selected = await window.metha.saveTheme({ id: item?.id, name: $('name').value });
    else { state.selected = Number($('theme-select').value); await window.metha.savePrompt({ id: item?.id, themeId: state.selected, title: $('name').value, content: $('prompt-content').value }); $('search').value = ''; }
    back();
  } catch (error) { $('form-error').textContent = error.message; show('form-error', true); }
});
let searchTimer; $('search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => refreshPrompts().catch(report), 120); });
$('close').addEventListener('click', () => window.metha.close().catch(report));
$('quit').addEventListener('click', () => window.metha.quit().catch(report));
document.addEventListener('keydown', event => { if (event.key === 'Escape' && state.mode === 'panel') { if (state.editor) back(); else window.metha.close().catch(report); } });
window.metha.onView(view => {
  state.mode = view; show('orb', view === 'orb'); show('panel', view === 'panel');
  if (view === 'panel') { state.editor = null; show('editor', false); show('browse', true); $('search').value = ''; clearNotice(); render(); }
});

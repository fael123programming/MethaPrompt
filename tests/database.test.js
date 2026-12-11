const test = require('node:test');
const assert = require('node:assert/strict');
let openDatabase;
try { ({ openDatabase } = require('../database')); } catch (error) {
  if (error.code !== 'ERR_UNKNOWN_BUILTIN_MODULE') throw error;
}

test('CRUD, pesquisa e exclusão em cascata preservam os prompts', { skip: !openDatabase && 'node:sqlite indisponível nesta versão do Node' }, () => {
  const db = openDatabase(':memory:');
  try {
    const first = db.saveTheme({ name: 'Trabalho' });
    const second = db.saveTheme({ name: 'Pessoal' });
    const id = db.savePrompt({ themeId: first, title: 'Revisão', content: 'Primeira linha\n100% fiel _\\' });
    assert.equal(db.getPrompt(id), 'Primeira linha\n100% fiel _\\');
    assert.equal(db.listPrompts({ themeId: second, search: '100%' }).length, 1);
    assert.equal(db.listPrompts({ themeId: second, search: 'inexistente_' }).length, 0);
    assert.equal(db.listPrompts({ themeId: second, search: '' }).length, 0);
    db.savePrompt({ id, themeId: second, title: 'Mudou', content: 'Conteúdo preservado' });
    assert.equal(db.listPrompts({ themeId: second, search: '' })[0].title, 'Mudou');
    assert.throws(() => db.savePrompt({ themeId: first, title: '   ', content: 'texto' }));
    db.deleteTheme(second);
    assert.throws(() => db.getPrompt(id));
  } finally { db.close(); }
});

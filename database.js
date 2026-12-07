const { DatabaseSync } = require('node:sqlite');

function openDatabase(file) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS themes (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE
    );
    CREATE TABLE IF NOT EXISTS prompts (
      id INTEGER PRIMARY KEY, theme_id INTEGER NOT NULL REFERENCES themes(id) ON DELETE CASCADE,
      title TEXT NOT NULL, content TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS prompts_theme_id ON prompts(theme_id);`);
  const text = (value, max) => {
    if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error('Preencha os campos corretamente.');
    return value.trim();
  };
  const id = value => {
    if (!Number.isSafeInteger(value) || value < 1) throw new Error('Identificador inválido.');
    return value;
  };
  const changed = result => { if (!result.changes) throw new Error('Registro não encontrado.'); };
  return {
    listThemes: () => db.prepare('SELECT t.id, t.name, COUNT(p.id) AS count FROM themes t LEFT JOIN prompts p ON p.theme_id = t.id GROUP BY t.id ORDER BY t.name COLLATE NOCASE').all(),
    saveTheme: ({ id: themeId, name }) => {
      name = text(name, 100);
      if (themeId == null) return Number(db.prepare('INSERT INTO themes (name) VALUES (?)').run(name).lastInsertRowid);
      changed(db.prepare('UPDATE themes SET name = ? WHERE id = ?').run(name, id(themeId)));
      return themeId;
    },
    deleteTheme: themeId => changed(db.prepare('DELETE FROM themes WHERE id = ?').run(id(themeId))),
    listPrompts: ({ themeId, search = '' }) => {
      if (typeof search !== 'string' || search.length > 500) throw new Error('Pesquisa inválida.');
      const query = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
      if (search.trim()) return db.prepare("SELECT p.id, p.theme_id, p.title, p.content, t.name AS theme_name FROM prompts p JOIN themes t ON t.id = p.theme_id WHERE p.title LIKE ? ESCAPE '\\' OR p.content LIKE ? ESCAPE '\\' ORDER BY p.title COLLATE NOCASE").all(query, query);
      return db.prepare('SELECT id, theme_id, title, content FROM prompts WHERE theme_id = ? ORDER BY title COLLATE NOCASE').all(id(themeId));
    },
    savePrompt: ({ id: promptId, themeId, title, content }) => {
      title = text(title, 200);
      if (typeof content !== 'string' || !content.trim() || content.length > 1000000) throw new Error('Preencha o conteúdo do prompt.');
      themeId = id(themeId);
      if (promptId == null) return Number(db.prepare('INSERT INTO prompts (theme_id, title, content) VALUES (?, ?, ?)').run(themeId, title, content).lastInsertRowid);
      changed(db.prepare('UPDATE prompts SET theme_id = ?, title = ?, content = ? WHERE id = ?').run(themeId, title, content, id(promptId)));
      return promptId;
    },
    deletePrompt: promptId => changed(db.prepare('DELETE FROM prompts WHERE id = ?').run(id(promptId))),
    getPrompt: promptId => {
      const prompt = db.prepare('SELECT content FROM prompts WHERE id = ?').get(id(promptId));
      if (!prompt) throw new Error('Prompt não encontrado.');
      return prompt.content;
    },
    close: () => db.close()
  };
}
module.exports = { openDatabase };

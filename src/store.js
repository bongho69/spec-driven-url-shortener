const fs = require('node:fs');
const path = require('node:path');

class LinkStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.links = new Map();
    this.load();
  }

  load() {
    let raw;
    try {
      raw = fs.readFileSync(this.filePath, 'utf8');
    } catch (err) {
      if (err.code === 'ENOENT') return;
      throw err;
    }
    for (const [code, link] of Object.entries(JSON.parse(raw))) {
      this.links.set(code, link);
    }
  }

  save() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(Object.fromEntries(this.links), null, 2));
    fs.renameSync(tmpPath, this.filePath);
  }

  has(code) {
    return this.links.has(code);
  }

  get(code) {
    return this.links.get(code);
  }

  create(code, link) {
    this.links.set(code, link);
    this.save();
    return link;
  }

  incrementClicks(code) {
    const link = this.links.get(code);
    if (!link) return null;
    link.clicks += 1;
    this.save();
    return link;
  }
}

module.exports = { LinkStore };

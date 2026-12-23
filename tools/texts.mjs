// Finds the texts a player can see: reads all string literals of the sources and keeps those that look like language.
import fs from 'fs';
const WORDS =
  'places removes turns closes list turn small medium big siphon on off max owned automatic highest low throw cancel dive run flashlight menu'.split(
    ' '
  );
const NOT =
  /^(XZY|YXZ|YZX|MARKET|aa ab af .*|Figtree|DRAIN SIM|Drain Sim|Player start start|Cannot|Escape|Enter|Tab|Space|Slash|Backquote|Arrow\w+|Key[A-Z]|Shift\w+|Control\w+|Digit.*|Potrzebny.*|Translator|M|Storm |Loading|ABC|Sim|Figtree,.*)$|^Digit|webgl|Component|requires?$|^(R|B)$/;
function literals(s) {
  // small tokenizer: strings, templates (with nesting), comments, regular expressions
  const out = [];
  let i = 0,
    last = '';
  const n = s.length;
  const code = stop => {
    while (i < n) {
      const c = s[i];
      if (c === '/' && s[i + 1] === '/') {
        while (i < n && s[i] !== '\n') i++;
      } else if (c === '/' && s[i + 1] === '*') {
        i = s.indexOf('*/', i) + 2;
      } else if (c === "'" || c === '"') {
        let t = '';
        i++;
        while (i < n && s[i] !== c) {
          if (s[i] === '\\') {
            i++;
            if (s[i] === 'n') t += '\n';
            else t += s[i];
            i++;
          } else t += s[i++];
        }
        i++;
        out.push(t);
        last = 'x';
      } else if (c === '`') {
        i++;
        let t = '',
          pure = true;
        while (i < n && s[i] !== '`') {
          if (s[i] === '\\') {
            t += s[i + 1];
            i += 2;
          } else if (s[i] === '$' && s[i + 1] === '{') {
            pure = false;
            i += 2;
            code('}');
            i++;
          } else t += s[i++];
        }
        i++;
        if (pure) out.push(t);
        last = 'x';
      } else if (c === '/' && /[(,=:[!&|?{};\n]|^$/.test(last)) {
        i++;
        let k = false;
        while (i < n && (s[i] !== '/' || k)) {
          if (s[i] === '\\') i++;
          else if (s[i] === '[') k = true;
          else if (s[i] === ']') k = false;
          i++;
        }
        i++;
        last = 'x';
      } else if (c === stop) return;
      else if (c === '{') {
        i++;
        code('}');
        i++;
        last = '}';
      } else {
        if (!/\s/.test(c)) last = c;
        i++;
      }
    }
  };
  code();
  return out;
}
export function texts() {
  const keys = new Set();
  for (const f of fs.readdirSync('js').filter(f => /\.js$/.test(f) && !/^(locales|thumbs|_|core|flow|sky|gfx|spray|audio|human)/.test(f)))
    for (const s of literals(fs.readFileSync('js/' + f, 'utf8'))) {
      if (
        s !== '(hold)' &&
        (NOT.test(s) ||
          (/[;=\n#@\\]|\w\(|^\W*$|^\s|\)\w|: ?-?\d|px|\.json$|^\d/.test(s) &&
            !/^(In the game press|10 sandbags|2 |Languages marked|Without|40% less|10 s|Time limit \()/.test(s)))
      )
        continue;
      if (
        s === '(hold)' ||
        WORDS.includes(s) ||
        (/^[A-Z][A-Za-z'-]+!?$/.test(s) && !/[a-z][A-Z]/.test(s)) ||
        (/^[A-ZÉ]{3,}( [A-Z]{3,})?$/.test(s) && s.length > 3) ||
        /^\d+ [a-z]{4,}|^Time limit \(/.test(s) ||
        /^[A-Z][a-z]+…$/.test(s) ||
        (/[a-z{}]\W* [\wa-z({]/i.test(s) && /[a-z]{2}/.test(s))
      )
        keys.add(s);
    }
  for (const m of fs.readFileSync('index.html', 'utf8').matchAll(/data-t="([^"]+)"/g)) keys.add(m[1]);
  return keys;
}
if (process.argv[1].endsWith('texts.mjs')) console.log([...texts()].sort().join('\n'));

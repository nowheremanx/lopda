// Strips comments and spare whitespace from a script, for the copy that ships inside an app's index.html.
// tools/bundle-app.mjs runs it over every block it fills (src/ files, lo-game, lo-3d, lo-title); the sources in the
// repo stay as they are, readable and commented. Nothing is renamed or reordered: the output is the same tokens in the
// same order, so it behaves the same, only shorter (docs/decisions.md section 87).
//
// What it keeps, byte for byte:
//   strings ('...' and "..."), template literals (`...${...}...`, the expressions inside too) and regex literals;
//   every line break between tokens that are not obviously joined (a line break can end a statement: ASI);
//   a comment that names a licence or a copyright (MIT, licence, copyright, SPDX, OFL, public domain), whole:
//     notices that have to travel with the code (the kana bitmaps carry the full OFL text, for one).
// What it drops: other comments, indentation, blank lines, trailing spaces, and the spaces between tokens that do
// not need them ("a = b + 1" -> "a=b+1"; "return x", "a - -b" and "1 .toFixed" keep theirs).
//
// A slash is a regex when the code before it cannot end an expression (nothing, an operator, an opening bracket, a
// keyword such as return or typeof); after a name, a number, a string, a closing bracket or ++ / -- it divides.
// That is the usual rule; the one case it reads wrong is a regex that starts a statement right after a block's "}",
// which none of our code writes and which the tests catch (the output must still compile).
// Pure function, no dependencies. Usage from the shell: node tools/strip-js.mjs file.js  (prints the stripped copy)
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/* comments kept whole: a notice that has to stay with the code */
const KEEP = /copyright|licen[cs]e|\bMIT\b|SPDX|public domain|\bOFL\b/i;
/* after these words a slash starts a regex, not a division */
const KEYWORDS = new Set(["return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do", "else", "yield", "await"]);
/* a line break after one of these never ends a statement, so it can go */
const JOINS = "{([,;:=&|";

const isIdent = (c) => /[\w$]/.test(c) || c > "\x7f";

/* would gluing a and b (the last character out and the next one in) make a different token? */
function needSpace(a, b) {
  if (isIdent(a) && isIdent(b)) return true;                       /* return x, var a, 1 in o */
  if ((a === "+" || a === "-") && b === a) return true;            /* a - -b, a + +b, a + ++b */
  if (a === "/" && (b === "/" || b === "*")) return true;          /* a / /re/ must not become a comment */
  if (a === "<" && b === "!") return true;                          /* <!-- is a comment in a script */
  if (a === "-" && b === ">") return true;                          /* so is --> at the start of a line */
  if (/[0-9]/.test(a) && b === ".") return true;                    /* 1 .toFixed() */
  return false;
}

/* strip(src) -> the stripped script. Throws on an unterminated string, template, regex or comment. */
export function strip(src) {
  let i = 0;
  const n = src.length;

  /* scans code from i until the end, or until an unmatched "}" when inTemplate (the end of a ${...}); returns the text */
  function code(inTemplate) {
    let out = "";
    let space = false, line = false;     /* whitespace or a line break seen since the last token */
    let word = "";                       /* the last identifier-like run written, for the keyword test */
    let wordAfterDot = false;
    let depth = 0;
    let lastTok = "";                    /* "word", "punct", "value" (a string, template or regex) */
    const parens = [];                   /* for each open "(": does it follow if / while / for / with? */
    let closedControl = false;           /* the last ")" closed one of those: "if (x) /re/.test(s)" */
    const last = () => out[out.length - 1] || "";
    const emit = (text, kind) => {
      if (out) {
        const a = last(), b = text[0];
        if (line && !JOINS.includes(a)) out += "\n";
        else if ((space || line) && needSpace(a, b)) out += " ";
      }
      space = line = false;
      out += text;
      lastTok = kind;
    };
    const regexAllowed = () => {
      if (!out) return true;
      if (lastTok === "word") return !wordAfterDot && KEYWORDS.has(word);
      if (lastTok === "value") return false;
      const a = last();
      if (a === ")") return closedControl;
      if (a === "]" || a === "}") return false;
      if ((a === "+" || a === "-") && out[out.length - 2] === a) return false;   /* a++ / b */
      return true;
    };
    while (i < n) {
      const c = src[i];
      if (c === "\n" || c === "\r" || c === "\u2028" || c === "\u2029") { line = true; i++; continue; }
      if (c === " " || c === "\t" || c === "\f" || c === "\v" || c === "\u00a0" || c === "\ufeff") { space = true; i++; continue; }
      if (c === "/" && src[i + 1] === "/") {
        let j = src.indexOf("\n", i);
        if (j < 0) j = n;
        const text = src.slice(i, j).replace(/\r$/, "");
        if (KEEP.test(text)) { emit(text, lastTok); line = true; }
        i = j;
        continue;
      }
      if (c === "/" && src[i + 1] === "*") {
        const j = src.indexOf("*/", i + 2);
        if (j < 0) throw new Error("unterminated comment at " + i);
        const text = src.slice(i, j + 2);
        i = j + 2;
        if (KEEP.test(text)) { const k = lastTok; emit(text, k); line = true; continue; }
        if (/[\n\r\u2028\u2029]/.test(text)) line = true; else space = true;
        continue;
      }
      if (c === "'" || c === '"') {
        let j = i + 1;
        while (j < n && src[j] !== c) {
          if (src[j] === "\\") j++;
          else if (src[j] === "\n") throw new Error("unterminated string at " + i);
          j++;
        }
        if (j >= n) throw new Error("unterminated string at " + i);
        emit(src.slice(i, j + 1), "value");
        i = j + 1;
        continue;
      }
      if (c === "`") { emit(template(), "value"); continue; }
      if (c === "/" && regexAllowed()) {
        let j = i + 1, cls = false;
        while (j < n) {
          const d = src[j];
          if (d === "\\") { j += 2; continue; }
          if (d === "\n") throw new Error("unterminated regex at " + i);
          if (cls) { if (d === "]") cls = false; }
          else if (d === "[") cls = true;
          else if (d === "/") break;
          j++;
        }
        if (j >= n) throw new Error("unterminated regex at " + i);
        j++;
        while (j < n && /[a-z]/i.test(src[j])) j++;      /* flags */
        emit(src.slice(i, j), "value");
        i = j;
        continue;
      }
      if (isIdent(c)) {
        let j = i + 1;
        /* a number may carry an exponent sign: 1e-3, 2.5E+8 */
        while (j < n && (isIdent(src[j]) || (src[j] === "." && /[0-9]/.test(c)) || ((src[j] === "-" || src[j] === "+") && /[0-9]/.test(c) && /[eE]/.test(src[j - 1]) && !/^0[xX]/.test(src.slice(i, j))))) j++;
        const text = src.slice(i, j);
        const before = last();
        emit(text, "word");
        word = text;
        wordAfterDot = before === ".";
        i = j;
        continue;
      }
      if (inTemplate) {
        if (c === "{") depth++;
        else if (c === "}") {
          if (depth === 0) { i++; return out; }
          depth--;
        }
      }
      if (c === "(") parens.push(lastTok === "word" && !wordAfterDot && /^(?:if|while|for|with)$/.test(word));
      else if (c === ")") closedControl = parens.pop() === true;
      emit(c, "punct");
      i++;
    }
    if (inTemplate) throw new Error("unterminated template expression");
    return out;
  }

  /* a template literal from the backtick at i, its text verbatim and its ${...} expressions stripped */
  function template() {
    let out = "`";
    i++;
    while (i < n) {
      const c = src[i];
      if (c === "\\") { out += src.slice(i, i + 2); i += 2; continue; }
      if (c === "`") { i++; return out + "`"; }
      if (c === "$" && src[i + 1] === "{") { i += 2; out += "${" + code(true) + "}"; continue; }
      out += c;
      i++;
    }
    throw new Error("unterminated template literal");
  }

  const out = code(false);
  return out ? out + "\n" : "";
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) { console.error("usage: node tools/strip-js.mjs file.js"); process.exit(2); }
  process.stdout.write(strip(readFileSync(process.argv[2], "utf8")));
}

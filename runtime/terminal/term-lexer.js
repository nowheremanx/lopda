/*
 * Lo-PDA Terminal: the lexer (M2).
 *
 * Splits one command line into word and operator tokens. It never expands anything: a word is the
 * text the player typed, with the quoting already removed. Positions are UTF-16 indexes into the
 * line the caller passed, so an error can point at the character that caused it.
 *
 *   lex(line) -> {ok:true, tokens:[Token]} | {ok:false, error:{code:"syntax", message, at, key?}}
 *   Token = {type:"word", value, at} | {type:"op", value:"|"|";"|"&&"|">"|">>", at}
 *
 * `key` names the message for localization (term.syntax.<key>); message stays the English text.
 *
 * Rules:
 *   - unquoted whitespace separates words; a newline is a syntax error (one line at a time);
 *   - `'...'` is literal text with no escapes;
 *   - `"..."` allows a backslash before any other character to take that character literally;
 *   - a bare word allows the same backslash escapes;
 *   - a quote may start or end in the middle of a word, and `''` is an empty word;
 *   - `|` `;` `&&` `>` `>>` are operators only when unquoted; `>>` is read before `>`;
 *   - a lone `&`, or `&` not followed by `&`, is ordinary text;
 *   - an unterminated quote or a trailing backslash is a syntax error at its first character.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

function bad(message, at, key){
  var error={code:"syntax", message:message, at:at};
  if(key) error.key=key;
  return {ok:false, error:error};
}
function isSpace(ch){
  return ch===" " || ch==="\t" || ch==="\v" || ch==="\f";
}
function isNewline(ch){
  return ch==="\n" || ch==="\r";
}
/* an operator begins a token only at a word boundary; inside readWord the same characters end one */
function isOperatorStart(s, i){
  var ch=s.charAt(i);
  if(ch==="|" || ch===";" || ch===">") return true;
  return ch==="&" && s.charAt(i+1)==="&";
}
function readOperator(s, i){
  var ch=s.charAt(i);
  if(ch==="|") return {value:"|", next:i+1};
  if(ch===";") return {value:";", next:i+1};
  if(ch===">") return s.charAt(i+1)===">" ? {value:">>", next:i+2} : {value:">", next:i+1};
  if(ch==="&") return {value:"&&", next:i+2};
  return null;
}

/* one word: quotes may start mid-word, empty quotes still make a word */
function readWord(s, start){
  var buf="", i=start, n=s.length;
  while(i<n){
    var ch=s.charAt(i);
    if(isNewline(ch)) return bad("a newline is not allowed", i, "newline");
    if(isSpace(ch)) break;
    if(isOperatorStart(s, i)) break;
    if(ch==="'"){
      var q=i, j=i+1, closed=false;
      while(j<n){
        if(s.charAt(j)==="'"){ closed=true; break; }
        if(isNewline(s.charAt(j))) return bad("a newline is not allowed", j, "newline");
        j++;
      }
      if(!closed) return bad("unterminated single quote", q, "squote");
      buf+=s.slice(i+1, j);
      i=j+1;
      continue;
    }
    if(ch==='"'){
      var dq=i;
      i++;
      var done=false;
      while(i<n){
        var c=s.charAt(i);
        if(c==='"'){ i++; done=true; break; }
        if(c==="\\"){
          if(i+1>=n) return bad("unterminated escape", i, "escape");
          var e=s.charAt(i+1);
          if(isNewline(e)) return bad("a newline is not allowed", i+1, "newline");
          buf+=e;
          i+=2;
          continue;
        }
        if(isNewline(c)) return bad("a newline is not allowed", i, "newline");
        buf+=c;
        i++;
      }
      if(!done) return bad("unterminated double quote", dq, "dquote");
      continue;
    }
    if(ch==="\\"){
      if(i+1>=n) return bad("unterminated escape", i, "escape");
      var esc=s.charAt(i+1);
      if(isNewline(esc)) return bad("a newline is not allowed", i+1, "newline");
      buf+=esc;
      i+=2;
      continue;
    }
    buf+=ch;
    i++;
  }
  return {ok:true, value:buf, next:i};
}

function lex(line){
  var s=String(line==null ? "" : line);
  var tokens=[], i=0, n=s.length;
  while(i<n){
    var ch=s.charAt(i);
    if(isNewline(ch)) return bad("a newline is not allowed", i, "newline");
    if(isSpace(ch)){ i++; continue; }
    if(isOperatorStart(s, i)){
      var op=readOperator(s, i);
      if(op){
        tokens.push({type:"op", value:op.value, at:i});
        i=op.next;
        continue;
      }
    }
    var at=i;
    var word=readWord(s, i);
    if(!word.ok) return word;
    tokens.push({type:"word", value:word.value, at:at});
    i=word.next;
  }
  return {ok:true, tokens:tokens};
}

window.LopdaTermLexer={lex:lex};
})();

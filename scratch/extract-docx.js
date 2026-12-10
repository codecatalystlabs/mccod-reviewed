const fs = require("fs");
const xml = fs.readFileSync("scratch/proposed-unpacked/word/document.xml", "utf8");

const decode = (s) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");

const paras = [];
const re = /<w:p[\s>][\s\S]*?<\/w:p>/g;
let m;
while ((m = re.exec(xml))) {
  const p = m[0];
  const texts = [];
  const tre = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
  let t;
  while ((t = tre.exec(p))) texts.push(decode(t[1]));
  const line = texts.join("");
  if (line.trim()) paras.push(line);
}
fs.writeFileSync("scratch/proposed-changes.md", paras.join("\n"));
console.log(paras.length, "paragraphs");
console.log(paras.join("\n"));

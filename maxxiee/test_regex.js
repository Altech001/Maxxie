const text = "Directory: /home/altech/Desktop/maxxiie/maxiee/.maxxiee_sandbox 📁 output/ (0 items) 📄 output.png (3.4 KB) 📁 venv/ (5 items) 📁 workspace/ (0 items)";
const dirBlockRegex = /Directory:\s+(\S+)((?:\s*(?:📁|📄)\s+.*?(?:\(\d+\s+items\)|\([\d.]+\s+[A-Z]+\)))+)/g;
const match = dirBlockRegex.exec(text);
console.log(match);

const itemsRegex = /(📁|📄)\s+([^\(]+?)\s+(\([^)]+\))/g;
if (match) {
  let itemMatch;
  while ((itemMatch = itemsRegex.exec(match[2])) !== null) {
    console.log(itemMatch[1], itemMatch[2].trim(), itemMatch[3]);
  }
}

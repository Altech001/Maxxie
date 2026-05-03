const text = `The image has been generated and saved to .maxxiee_sandbox/output.png. Would you like to see a different image or modify this one?

Exit code: 0 [Sandbox files are saved in /home/altech/Desktop/maxxiie/maxiee/.maxxiee_sandbox/workspace]

The image has been successfully generated in the sandbox environment. The file path is /home/altech/Desktop/maxxiie/maxiee/.maxxiee_sandbox/workspace/output.png.

To verify, I can list the files in the sandbox workspace:

Let's check if the image file is there.

Directory: /home/altech/Desktop/maxxiie/maxiee/.maxxiee_sandbox 📁 output/ (0 items) 📄 output.png (3.4 KB) 📁 venv/ (5 items) 📁 workspace/ (0 items)

It seems the image file wasn't saved to the expected location. Let's check the correct path where the image was saved.
`;

function parseMessageContent(content) {
  const parts = [];
  const tokenRegex = /(<(think|thought)>([\s\S]*?)<\/\2>)|(^Directory:\s+(\S+)((?:\s*(?:📁|📄)\s+.*?(?:\(\d+\s+items\)|\([\d.]+\s+[A-Z]+\)))+))|(^Exit code:\s+\d+[\s\S]*?(?=\n\n|$))/gm;

  let lastIndex = 0;
  let match;

  while ((match = tokenRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', content: content.substring(lastIndex, match.index) });
    }

    if (match[1]) {
      parts.push({ type: 'thought', content: match[3], title: 'Thinking Process' });
    } else if (match[4]) {
      parts.push({ type: 'directory', title: match[5], itemsStr: match[6], content: match[0] });
    } else if (match[7]) {
      parts.push({ type: 'execution', content: match[7].trim(), title: 'Generating Process' });
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    parts.push({ type: 'text', content: content.substring(lastIndex) });
  }

  return parts;
}

console.log(JSON.stringify(parseMessageContent(text), null, 2));
